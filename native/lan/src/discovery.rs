//! DNS-SD is an address hint, not an invitation. Never advertise room or resume credentials.
use super::{Interface, Result};
use mdns_sd::{IfKind, ServiceDaemon, ServiceEvent, ServiceInfo};
use serde_json::{json, Value};
use std::{
    collections::BTreeMap,
    net::IpAddr,
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc,
    },
    time::{Duration, Instant},
};
const SERVICE: &str = "_patriki._tcp.local.";
fn scoped(iface: &Interface) -> Result<ServiceDaemon> {
    let daemon = ServiceDaemon::new().map_err(|_| "lan.discovery")?;
    if daemon.disable_interface(IfKind::All).is_err()
        || daemon.enable_interface(IpAddr::V4(iface.address)).is_err()
    {
        let _ = daemon.shutdown();
        return Err("lan.discovery");
    }
    Ok(daemon)
}
pub(crate) struct Advert(ServiceDaemon, String);
impl Drop for Advert {
    fn drop(&mut self) {
        let _ = self.0.unregister(&self.1);
        let _ = self.0.shutdown();
    }
}
pub(crate) fn advertise(iface: &Interface, port: u16, pin: &str) -> Option<Advert> {
    let name = format!("Patriki-{}", &pin[..8]);
    let service = ServiceInfo::new(
        SERVICE,
        &name,
        &format!("{}.local.", name.to_lowercase()),
        iface.address.to_string(),
        port,
        &[("version", "1")][..],
    )
    .ok()?;
    let daemon = scoped(iface).ok()?;
    let advert = Advert(daemon, service.get_fullname().to_owned());
    advert.0.register(service).ok()?;
    Some(advert)
}
pub(crate) async fn browse(iface: Interface, busy: Arc<AtomicBool>) -> Result<Value> {
    if busy.swap(true, Ordering::AcqRel) {
        return Err("lan.busy");
    }
    tokio::task::spawn_blocking(move || {
        struct Reset(Arc<AtomicBool>);
        impl Drop for Reset {
            fn drop(&mut self) {
                self.0.store(false, Ordering::Release);
            }
        }
        let _reset = Reset(busy);
        let daemon = scoped(&iface)?;
        let result = (|| {
            let receiver = daemon.browse(SERVICE).map_err(|_| "lan.discovery")?;
            let end = Instant::now() + Duration::from_secs(3);
            let mut rooms = BTreeMap::new();
            while let Some(left) = end.checked_duration_since(Instant::now()) {
                let Ok(event) = receiver.recv_timeout(left) else {
                    break;
                };
                match event {
                    ServiceEvent::ServiceResolved(info)
                        if info.get_property_val_str("version") == Some("1")
                            && info.get_port() >= 1024 =>
                    {
                        let name = info.get_fullname();
                        if rooms.len() >= 24
                            || !name.starts_with("Patriki-")
                            || !name.ends_with(SERVICE)
                        {
                            continue;
                        }
                        for ip in info.get_addresses_v4() {
                            if iface.accepts(ip) {
                                rooms.insert(
                                    name.to_owned(),
                                    json!({"address":ip,"port":info.get_port()}),
                                );
                                break;
                            }
                        }
                    }
                    ServiceEvent::ServiceRemoved(_, name) => {
                        rooms.remove(&name);
                    }
                    _ => {}
                }
            }
            Ok(json!(rooms.into_values().collect::<Vec<_>>()))
        })();
        let _ = daemon.stop_browse(SERVICE);
        let _ = daemon.shutdown();
        result
    })
    .await
    .map_err(|_| "lan.discovery")?
}
