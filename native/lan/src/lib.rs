//! Patriki LAN v1: explicitly selected local IPv4 interface, ephemeral pinned TLS 1.3,
//! WebSocket text frames. No game logic, online credentials, DNS lookup or persistent state.
#[cfg(target_os = "android")]
mod android;
mod discovery;
mod tls;
use futures_util::{SinkExt, StreamExt};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    collections::{HashMap, VecDeque},
    net::{Ipv4Addr, SocketAddrV4},
    sync::{
        atomic::{AtomicBool, AtomicU64, Ordering},
        Arc, Mutex,
    },
    time::Duration,
};
use tokio::{
    io::{AsyncRead, AsyncWrite},
    net::{TcpListener, TcpSocket},
    sync::{mpsc, watch, Semaphore},
    time::{interval, timeout, Instant},
};
use tokio_rustls::{TlsAcceptor, TlsConnector};
use tokio_tungstenite::{
    accept_hdr_async_with_config, client_async_with_config,
    tungstenite::{
        handshake::server::{ErrorResponse, Request, Response},
        protocol::WebSocketConfig,
        Message,
    },
    WebSocketStream,
};

const PATH: &str = "/patriki-lan/v1";
const INBOUND: usize = 16 * 1024;
const SNAPSHOT: usize = 256 * 1024;
const HANDSHAKE: Duration = Duration::from_secs(5);
const MAX_PEERS: usize = 12;
type Result<T> = std::result::Result<T, &'static str>;

#[derive(Serialize, Clone)]
pub struct Interface {
    pub address: Ipv4Addr,
    pub name: String,
    #[serde(skip)]
    mask: Ipv4Addr,
}
fn local_ip(ip: Ipv4Addr) -> bool {
    ip.is_private() || ip.is_link_local()
}
pub fn interfaces() -> Vec<Interface> {
    let mut result: Vec<_> = if_addrs::get_if_addrs()
        .unwrap_or_default()
        .into_iter()
        .filter_map(|iface| {
            if let if_addrs::IfAddr::V4(a) = iface.addr {
                if local_ip(a.ip) && a.netmask != Ipv4Addr::UNSPECIFIED {
                    return Some(Interface {
                        name: iface.name,
                        address: a.ip,
                        mask: a.netmask,
                    });
                }
            }
            None
        })
        .collect();
    result.sort_by_key(|i| i.address);
    result.dedup_by_key(|i| i.address);
    result
}
fn interface(ip: Ipv4Addr) -> Result<Interface> {
    interfaces()
        .into_iter()
        .find(|i| i.address == ip)
        .ok_or("lan.interface")
}
impl Interface {
    fn accepts(&self, other: Ipv4Addr) -> bool {
        let mask = u32::from(self.mask);
        let ip = u32::from(other);
        local_ip(other)
            && ip & mask == u32::from(self.address) & mask
            && (mask >= 0xfffffffe || (ip & !mask != 0 && ip & !mask != !mask))
    }
}

#[derive(Deserialize)]
#[serde(tag = "op", rename_all = "camelCase", deny_unknown_fields)]
pub enum Command {
    Interfaces,
    Browse {
        address: Ipv4Addr,
    },
    Host {
        owner: String,
        address: Ipv4Addr,
    },
    Connect {
        owner: String,
        address: Ipv4Addr,
        host: Ipv4Addr,
        port: u16,
        pin: String,
    },
    Poll {
        owner: String,
    },
    Send {
        owner: String,
        id: String,
        text: String,
    },
    Drop {
        owner: String,
        id: String,
    },
    Stop {
        owner: String,
    },
}
#[derive(Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
enum Event {
    Open { id: String, address: Ipv4Addr },
    Text { id: String, text: String },
    Close { id: String, ended: bool },
}
impl Event {
    fn cost(&self) -> usize {
        match self {
            Self::Text { text, .. } => text.len(),
            _ => 96,
        }
    }
}
enum Out {
    Text(String),
    Close,
}
struct Room {
    owner: String,
    is_host: bool,
    stop: watch::Sender<bool>,
    peers: Mutex<HashMap<String, mpsc::Sender<Out>>>,
    events: Mutex<(VecDeque<Event>, usize)>,
    slots: Arc<Semaphore>,
    next: AtomicU64,
}
impl Room {
    fn queue(&self, event: Event) -> bool {
        let Ok(mut q) = self.events.lock() else {
            return false;
        };
        let cost = event.cost();
        // Slow or overactive peers lose only their own connection. Reserve room for close
        // notifications for every admitted socket even if the WebView is briefly busy.
        if !matches!(event, Event::Close { .. }) && (q.0.len() >= 96 || q.1 + cost > 1024 * 1024) {
            return false;
        }
        if let Event::Text { id, .. } = &event {
            if q.0
                .iter()
                .filter(|item| matches!(item, Event::Text {id: peer, ..} if peer == id))
                .count()
                >= 16
            {
                return false;
            }
        }
        q.1 += cost;
        q.0.push_back(event);
        true
    }
    fn poll(&self) -> Result<Value> {
        let mut q = self.events.lock().map_err(|_| "lan.closed")?;
        let count = q.0.len().min(32);
        let batch: Vec<_> = q.0.drain(..count).collect();
        q.1 -= batch.iter().map(Event::cost).sum::<usize>();
        Ok(json!({"events":batch, "stopped":*self.stop.borrow()}))
    }
}
#[derive(Default)]
pub struct Hub {
    current: Mutex<Option<Arc<Room>>>,
    browsing: Arc<AtomicBool>,
}
impl Hub {
    pub fn shutdown(&self) {
        if let Ok(mut current) = self.current.lock() {
            if let Some(room) = current.take() {
                room.stop.send_replace(true);
            }
        }
    }
    fn reserve(&self, owner: String, host: bool) -> Result<Arc<Room>> {
        if !(8..=64).contains(&owner.len())
            || !owner
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
        {
            return Err("lan.owner");
        }
        let mut slot = self.current.lock().map_err(|_| "lan.closed")?;
        if slot.is_some() {
            return Err("lan.busy");
        }
        let (stop, _) = watch::channel(false);
        let room = Arc::new(Room {
            owner,
            is_host: host,
            stop,
            peers: Mutex::default(),
            events: Mutex::default(),
            slots: Arc::new(Semaphore::new(MAX_PEERS)),
            next: AtomicU64::new(1),
        });
        *slot = Some(room.clone());
        Ok(room)
    }
    fn get(&self, owner: &str) -> Result<Arc<Room>> {
        self.current
            .lock()
            .map_err(|_| "lan.closed")?
            .as_ref()
            .filter(|r| r.owner == owner)
            .cloned()
            .ok_or("lan.closed")
    }
    fn release(&self, owner: &str) {
        if let Ok(mut slot) = self.current.lock() {
            if slot.as_ref().is_some_and(|r| r.owner == owner) {
                if let Some(room) = slot.take() {
                    room.stop.send_replace(true);
                }
            }
        }
    }
    pub async fn execute(&self, cmd: Command) -> Result<Value> {
        match cmd {
            Command::Interfaces => Ok(json!(interfaces())),
            Command::Browse { address } => {
                discovery::browse(interface(address)?, self.browsing.clone()).await
            }
            Command::Host { owner, address } => {
                let iface = interface(address)?;
                let (config, pin) = tls::host_identity()?;
                let room = self.reserve(owner.clone(), true)?;
                let listener = match TcpListener::bind((address, 0)).await {
                    Ok(l) => l,
                    Err(_) => {
                        self.release(&owner);
                        return Err("lan.bind");
                    }
                };
                let port = listener.local_addr().map_err(|_| "lan.bind")?.port();
                let publication = discovery::advertise(&iface, port, &pin);
                let advertised = publication.is_some();
                tokio::spawn(serve(
                    room,
                    listener,
                    iface,
                    TlsAcceptor::from(config),
                    publication,
                ));
                Ok(json!({"address":address,"port":port,"pin":pin,"advertised":advertised}))
            }
            Command::Connect {
                owner,
                address,
                host,
                port,
                pin,
            } => {
                let iface = interface(address)?;
                if port < 1024 || !iface.accepts(host) {
                    return Err("lan.endpoint");
                }
                let config = tls::guest_identity(&pin)?;
                let room = self.reserve(owner.clone(), false)?;
                let attempt = async {
                    let socket = TcpSocket::new_v4().map_err(|_| "lan.connect")?;
                    socket
                        .bind(SocketAddrV4::new(address, 0).into())
                        .map_err(|_| "lan.interface")?;
                    let tcp = socket
                        .connect(SocketAddrV4::new(host, port).into())
                        .await
                        .map_err(|_| "lan.connect")?;
                    let _ = tcp.set_nodelay(true);
                    let tls = TlsConnector::from(config)
                        .connect(
                            "patriki-lan.invalid"
                                .try_into()
                                .map_err(|_| "lan.identity")?,
                            tcp,
                        )
                        .await
                        .map_err(|_| "lan.pin")?;
                    let (ws, _) = client_async_with_config(
                        format!("wss://{host}:{port}{PATH}"),
                        tls,
                        Some(limits(SNAPSHOT)),
                    )
                    .await
                    .map_err(|_| "lan.connect")?;
                    register(room.clone(), ws, host, None)
                };
                match timeout(HANDSHAKE, attempt).await {
                    Ok(Ok(id)) => Ok(json!({"id":id})),
                    other => {
                        self.release(&owner);
                        Err(other.ok().and_then(|r| r.err()).unwrap_or("lan.timeout"))
                    }
                }
            }
            Command::Poll { owner } => self.get(&owner)?.poll(),
            Command::Send { owner, id, text } => {
                let room = self.get(&owner)?;
                if text.len() > if room.is_host { SNAPSHOT } else { INBOUND } {
                    return Err("lan.frame");
                }
                let peers = room.peers.lock().map_err(|_| "lan.closed")?;
                peers
                    .get(&id)
                    .ok_or("lan.closed")?
                    .try_send(Out::Text(text))
                    .map_err(|_| "lan.backpressure")?;
                Ok(Value::Null)
            }
            Command::Drop { owner, id } => {
                let room = self.get(&owner)?;
                // Drop the sender as well: a full queue drains and then terminates without accepting more frames.
                if let Some(tx) = room.peers.lock().map_err(|_| "lan.closed")?.remove(&id) {
                    let _ = tx.try_send(Out::Close);
                }
                Ok(Value::Null)
            }
            Command::Stop { owner } => {
                self.release(&owner);
                Ok(Value::Null)
            }
        }
    }
}
fn limits(max: usize) -> WebSocketConfig {
    WebSocketConfig::default()
        .max_frame_size(Some(max))
        .max_message_size(Some(max))
        .read_buffer_size(4096)
        .write_buffer_size(4096)
        .max_write_buffer_size(524288)
}
async fn serve(
    room: Arc<Room>,
    listener: TcpListener,
    iface: Interface,
    acceptor: TlsAcceptor,
    _advert: Option<discovery::Advert>,
) {
    let mut closing = room.stop.subscribe();
    loop {
        if *closing.borrow() {
            break;
        }
        let incoming = tokio::select! { _=closing.changed()=>break, s=listener.accept()=>s };
        let Ok((stream, addr)) = incoming else {
            room.stop.send_replace(true);
            break;
        };
        let std::net::IpAddr::V4(ip) = addr.ip() else {
            continue;
        };
        if !iface.accepts(ip) {
            continue;
        }
        let Ok(permit) = room.slots.clone().try_acquire_owned() else {
            continue;
        };
        let _ = stream.set_nodelay(true);
        let ssl = acceptor.clone();
        let r = room.clone();
        tokio::spawn(async move {
            let handshake = async {
                let tls = ssl.accept(stream).await.ok()?;
                let ws = accept_hdr_async_with_config(
                    tls,
                    |req: &Request, resp: Response| {
                        if req
                            .uri()
                            .path_and_query()
                            .is_some_and(|p| p.as_str() == PATH)
                            && !req.headers().contains_key("origin")
                        {
                            Ok(resp)
                        } else {
                            let mut denied = ErrorResponse::new(None);
                            *denied.status_mut() =
                                tokio_tungstenite::tungstenite::http::StatusCode::FORBIDDEN;
                            Err(denied)
                        }
                    },
                    Some(limits(INBOUND)),
                )
                .await
                .ok()?;
                register(r, ws, ip, Some(permit)).ok()
            };
            let _ = timeout(HANDSHAKE, handshake).await;
        });
    }
}
fn register<S>(
    room: Arc<Room>,
    ws: WebSocketStream<S>,
    address: Ipv4Addr,
    permit: Option<tokio::sync::OwnedSemaphorePermit>,
) -> Result<String>
where
    S: AsyncRead + AsyncWrite + Unpin + Send + 'static,
{
    if *room.stop.borrow() {
        return Err("lan.closed");
    }
    let id = format!("peer-{:016x}", room.next.fetch_add(1, Ordering::Relaxed));
    let (tx, mut rx) = mpsc::channel::<Out>(16);
    room.peers
        .lock()
        .map_err(|_| "lan.closed")?
        .insert(id.clone(), tx);
    if !room.queue(Event::Open {
        id: id.clone(),
        address,
    }) {
        room.peers.lock().map_err(|_| "lan.closed")?.remove(&id);
        return Err("lan.backpressure");
    }
    let key = id.clone();
    tokio::spawn(async move {
        let _permit = permit;
        let (mut sink, mut stream) = ws.split();
        let mut closing = room.stop.subscribe();
        let mut beat = interval(Duration::from_secs(5));
        let mut last = Instant::now();
        let mut burst_start = last;
        let mut burst = 0u32;
        let mut ended = false;
        loop {
            if *closing.borrow() {
                break;
            }
            let send = tokio::select! {
                _=closing.changed()=>break,
                _=beat.tick()=>{if last.elapsed()>Duration::from_secs(16){break;} Some(Message::Ping(Vec::new().into()))},
                msg=rx.recv()=>match msg {Some(Out::Text(text))=>Some(Message::Text(text.into())),_=>break},
                frame=stream.next()=>match frame {
                    Some(Ok(Message::Text(text)))=>{last=Instant::now();
                        if last.duration_since(burst_start) >= Duration::from_secs(1) {burst_start=last;burst=0;}
                        burst+=1; if burst>48{break;}
                        if !room.queue(Event::Text{id:key.clone(),text:text.to_string()}){break;}None},
                    Some(Ok(Message::Ping(data)))=>{last=Instant::now();Some(Message::Pong(data))},
                    Some(Ok(Message::Pong(_)))=>{last=Instant::now();None},
                    Some(Ok(Message::Close(Some(frame))))=>{ended=!room.is_host && frame.reason=="lan.hostLeft";break;},
                    _=>break,
                }
            };
            if let Some(frame) = send {
                if !matches!(timeout(HANDSHAKE, sink.send(frame)).await, Ok(Ok(()))) {
                    break;
                }
            }
        }
        let frame = (room.is_host && *room.stop.borrow()).then(|| {
            tokio_tungstenite::tungstenite::protocol::CloseFrame {
                code: tokio_tungstenite::tungstenite::protocol::frame::coding::CloseCode::Normal,
                reason: "lan.hostLeft".into(),
            }
        });
        let _ = timeout(Duration::from_millis(300), sink.send(Message::Close(frame))).await;
        if let Ok(mut peers) = room.peers.lock() {
            peers.remove(&key);
        }
        room.queue(Event::Close { id: key, ended });
    });
    Ok(id)
}
