// Real TLS/WebSockets, native transport subprocesses, and the actual TypeScript game authority.
// Never scan a network or print invites/seat credentials. Run only on an explicitly chosen interface.
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { createInterface } from 'node:readline';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { randomUUID } from 'node:crypto';
import { createNativeLan, invitationText, manualPairing, parseInvitation } from '../../packages/platform/dist/lan.js';
import { LanHostAuthority, SessionClient, joinLanSession } from '../../packages/net/dist/index.js';
import { definition as four } from '../../games/connect-four/dist/index.js';
import { definition as hearts } from '../../games/hearts/dist/index.js';

const hostIp=process.env.PATRIKI_LAN_HOST_IP;
if (!hostIp) throw new Error('Choose a local private IPv4 test interface with PATRIKI_LAN_HOST_IP.');
const isolated=process.env.PATRIKI_LAN_NAMESPACES==='1';
if (isolated && (process.env.RUNNER_ENVIRONMENT!=='github-hosted' || process.env.RUNNER_OS!=='Linux')) throw new Error('Namespaces belong to the disposable CI runner only');
const exe=resolve('native/lan/target/debug/examples',process.platform==='win32'?'bridge.exe':'bridge');
const processes=[];
function bridge(index){
  const child=spawn(isolated?'sudo':exe, isolated?['-n','ip','netns','exec',`patriki-ci-${index}`,exe]:[],{stdio:['pipe','pipe','inherit']});
  processes.push(child);
  const queue=[];
  const fail=()=>{for(const {reject} of queue.splice(0)) reject(new Error('Native QA bridge stopped'));};
  child.on('error',fail);child.on('exit',fail);
  const reader=createInterface({input:child.stdout});
  reader.on('line',line=>{
    const response=JSON.parse(line), waiter=queue.shift();
    if(!waiter)throw new Error('Unexpected QA bridge response');
    if(response.error)waiter.reject(new Error(response.error));else waiter.resolve(response.value);
  });
  return createNativeLan(command=>new Promise((resolveRequest,reject)=>{
    if(child.exitCode!==null || child.stdin.destroyed){reject(new Error('Bridge unavailable'));return;}
    queue.push({resolve:resolveRequest,reject});child.stdin.write(JSON.stringify(command)+'\n');
  }));
}
async function wait(label, condition, ms=6500){
  const end=Date.now()+ms;
  while(Date.now()<end){if(condition())return;await sleep(15);}
  throw new Error(`Timed out: ${label}`);
}
const devices=Array.from({length:4},(_,i)=>({native:bridge(i),address:isolated?`192.168.83.${10+i}`:hostIp}));
const players=count=>Array.from({length:count},(_,seat)=>({seat,ref:`qa-${seat}`,displayName:`Peer ${seat}`,kind:'human'}));
async function admit(device,bound,credential,onLobby=()=>{}) {
  const pin=credential.roomCode ? bound.pin.slice(0,16) : bound.pin;
  let socket;
  // A prior close may still be draining its local IPC queue. No auth retry/downgrade.
  for(let i=0;i<20;i++) {
    try {socket=await device.native.connect(device.address,bound,pin);break;}
    catch(e){if(e.message!=='lan.busy' || i===19) throw e;await sleep(30);}
  }
  try {
    const join=await joinLanSession({socket,profile:{localId:randomUUID(),displayName:'Local peer'},platform:'test',appVersion:'0.6.0',onLobby,...credential});
    return {socket,join};
  } catch(e) {socket.close();throw e;}
}
let bound, authority;
try {
  for(const device of devices) assert.ok((await device.native.interfaces()).some(i=>i.address===device.address),'Selected test interface must exist');
  authority=new LanHostAuthority({definition:four,players:players(2),hostName:'Host',lobby:true});
  bound=await devices[0].native.host(hostIp,p=>authority.attach(p),()=>authority.close());
  let found=[];
  try {found=await devices[1].native.discover(devices[1].address);} catch {if(isolated)throw new Error('DNS-SD unavailable in the qualification network');}
  const discovered=found.some(r=>r.address===hostIp && r.port===bound.port);
  if(isolated) assert.ok(discovered,'DNS-SD must find the listening private host in the offline test network');
  console.log(discovered?'PASS service-specific DNS-SD discovery':'Discovery did not return this room on this interface; testing manual fallback.');
  if(isolated){
    execFileSync('sudo',['-n','ip','netns','exec','patriki-ci-1','iptables','-A','INPUT','-p','udp','--sport','5353','-j','DROP']);
    assert.equal((await devices[1].native.discover(devices[1].address)).length,0);
    console.log('PASS manual fallback fixture: DNS-SD is blocked on the isolated guest');
  }
  await assert.rejects(devices[1].native.connect(devices[1].address,bound,'0'.repeat(64)),/lan.pin/);
  await assert.rejects(admit(devices[1],bound,{joinToken:'wrong_token_value_123456'}),/join.rejected/);
  const typed=manualPairing(`${bound.pin.slice(0,16)}-${authority.roomCode}`); assert.ok(typed);
  const connected=await admit(devices[1],bound,{roomCode:typed.code});const lease=connected.join.welcome.resumeToken;
  await assert.rejects(admit(devices[2],bound,{resumeToken:lease}),/join.rejected/);
  connected.join.ready(true);await wait('peer ready',()=>authority.lobbyState.members[1]?.ready);
  authority.startMatch();
  const host=new SessionClient(authority.connectLocal(),authority.sessionId);
  let guest=new SessionClient(connected.join.transport,authority.sessionId);host.join();guest.join();
  await wait('both initial boards',()=>host.state.phase==='joined' && guest.state.phase==='joined');
  guest.dispatch({type:'drop',column:0});await wait('out of turn rejected',()=>guest.state.lastRejection!==null);
  host.dispatch({type:'drop',column:7});await wait('invalid column rejected',()=>host.state.lastRejection!==null);
  assert.equal(authority.host.session.seq,0);
  const retry=[];
  for(const [turn,column] of [3,4,3,4,3,4,3].entries()) {
    const actor=turn%2?guest:host;
    const actionId=actor.dispatch({type:'drop',column});assert.ok(actionId);
    await wait('both views at committed sequence',()=>host.state.seq===turn+1 && guest.state.seq===turn+1);
    assert.deepEqual(host.state.view,guest.state.view);
    if(turn===1) {
      connected.join.transport.onMessage(msg=>{if(msg.t==='session.ack' && msg.d.actionId===actionId) retry.push(msg.d.seq);});
      connected.join.transport.send({t:'session.action',d:{sessionId:authority.sessionId,actionId,baseSeq:turn,action:{type:'drop',column}}});
      await wait('idempotent acknowledgement',()=>retry.length>0);assert.equal(authority.host.session.seq,turn+1);
      if(isolated){
        execFileSync('sudo',['-n','ip','-n','patriki-ci-1','link','set','dev','lan1','down']);
        await wait('native heartbeat detected interface loss',()=>!authority.lobbyState.members[1]?.connected,35000);
        execFileSync('sudo',['-n','ip','-n','patriki-ci-1','link','set','dev','lan1','up']);
      } else {connected.socket.close();}
      await wait('reserved seat while disconnected',()=>!authority.lobbyState.members[1]?.connected);
      const restored=await admit(devices[1],bound,{resumeToken:lease});
      guest=new SessionClient(restored.join.transport,authority.sessionId);guest.join();
      await wait('recovered board',()=>guest.state.seq===turn+1 && guest.state.yourSeat===1);
      assert.deepEqual(host.state.view,guest.state.view);
    }
  }
  await wait('both terminal results',()=>guest.state.status==='finished' && host.state.status==='finished');
  assert.deepEqual(host.state.result,guest.state.result);assert.equal(guest.state.verified,false);
  assert.equal(authority.host.session.actionLog.length,7);
  console.log('PASS native private-interface TLS/WebSockets: pin, token, manual admission, turn validation, retry, recovered seat, seven moves and identical unranked result.');
  authority.close();await bound.stop();host.close();guest.close();
  authority=new LanHostAuthority({definition:hearts,players:players(4),hostName:'Host',lobby:true});
  bound=await devices[0].native.host(hostIp,p=>authority.attach(p),()=>authority.close());
  const invite=parseInvitation(invitationText({...bound,token:authority.joinToken}));assert.ok(invite);
  const guests=[];
  let sawHostExit=false;
  for(const device of devices.slice(1)) {
    const participant=await admit(device,invite,{joinToken:invite.token},room=>{if(room.phase==='closed')sawHostExit=true;});
    participant.join.transport.onClose(reason=>{if(reason==='lan.ended')sawHostExit=true;});
    guests.push(participant.join);participant.join.ready(true);
  }
  await wait('four seats ready',()=>authority.lobbyState.members.length===4 && authority.lobbyState.members.every(m=>m.ready));
  authority.startMatch();
  const clients=[new SessionClient(authority.connectLocal(),authority.sessionId),...guests.map(g=>new SessionClient(g.transport,authority.sessionId))];
  for(const c of clients)c.join();
  await wait('four private native views',()=>clients.every(c=>c.state.phase==='joined'));
  for(const [seat,c] of clients.entries()) assert.deepEqual(c.state.view,authority.host.session.viewFor({kind:'seat',seat}));
  assert.notDeepEqual(clients[1].state.view,clients[2].state.view);
  authority.close();await bound.stop();await wait('controlled host exit',()=>sawHostExit);
  for(const c of clients)c.close();
  console.log('PASS four independent native bridges: four-player Hearts, separate seat projections and controlled host shutdown.');
} finally {
  authority?.close();await bound?.stop();
  for(const child of processes)child.stdin.end();
}
