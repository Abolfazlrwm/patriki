import { describe, expect, it } from 'vitest';
import { randomId } from '@patriki/game-sdk';
import { LanHostAuthority, MemoryLanNetwork, SessionClient, joinLanSession } from '@patriki/net';
import { invitationText, manualPairing, parseInvitation, privateAddress } from '@patriki/platform';
import { networkGames } from './room';
import qr from 'qrcode-generator';
import jsQR from 'jsqr';

const next = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
async function until(condition: () => boolean) {
  for (let i = 0; i < 100; i++) {
    if (condition()) return;
    await next();
  }
  throw new Error('LAN check did not converge');
}
async function setup(id: string, grace = 90000, lifetime = 600000) {
  const module = networkGames.find((g) => g.metadata.id === id);
  if (!module) throw new Error('Unexpected catalog');
  const definition = await module.loadEngine();
  const members = Array.from({ length: definition.metadata.players.max }, (_, seat) => ({
    seat,
    kind: 'human' as const,
    ref: `local-${seat}`,
    displayName: `Seat ${seat}`,
  }));
  const host = new LanHostAuthority({
    definition,
    players: members,
    hostName: 'Host',
    lobby: true,
    reconnectGraceMs: grace,
    invitationLifetimeMs: lifetime,
  });
  const network = new MemoryLanNetwork();
  await host.listen(network.driver);
  const guest = (
    seat: number,
    credential: { joinToken: string } | { resumeToken: string } | { roomCode: string } = {
      joinToken: host.joinToken,
    },
  ) =>
    joinLanSession({
      socket: network.connect(`192.168.5.${seat + 10}`),
      platform: 'test',
      appVersion: '0.6.0',
      profile: { localId: randomId(), displayName: `Peer ${seat}` },
      ...credential,
    });
  return { host, guest, members };
}
describe('LAN seat, lobby and invitation boundaries', () => {
  it('authenticates typed and QR invitations and will not navigate to a public, loopback or arbitrary URL', () => {
    const example = { address: '192.168.7.1', port: 46201, pin: 'e4'.repeat(32), token: 'B'.repeat(22) };
    const text = invitationText(example);
    const code = qr(0, 'M');
    code.addData(text);
    code.make();
    const cells = code.getModuleCount(),
      scale = 4,
      size = (cells + 8) * scale;
    const image = new Uint8ClampedArray(size * size * 4).fill(255);
    for (let y = 0; y < cells; y++)
      for (let x = 0; x < cells; x++)
        if (code.isDark(y, x)) {
          for (let dy = 0; dy < scale; dy++)
            for (let dx = 0; dx < scale; dx++) {
              const pixel = (((y + 4) * scale + dy) * size + (x + 4) * scale + dx) * 4;
              image.fill(0, pixel, pixel + 3);
            }
        }
    const decoded = jsQR(image, size, size);
    expect(parseInvitation(decoded?.data ?? '')).toEqual(example);
    for (const address of [
      '8.8.8.8',
      '0.0.0.0',
      '127.0.0.1',
      '192.168.001.1',
      '224.0.0.251',
      'test.example',
    ]) {
      expect(privateAddress(address)).toBe(false);
      expect(parseInvitation(invitationText({ ...example, address }))).toBeNull();
    }
    expect(parseInvitation(text + '?extra=1')).toBeNull();
    expect(manualPairing('AAAAAA')).toBeNull();
    expect(manualPairing('FF00FF00FF00FF00-ABC234')).toEqual({ pin: 'ff00ff00ff00ff00', code: 'ABC234' });
  });
  it('enforces capacity and readiness, denies active or expired resume tokens, never reassigns a playing seat', async () => {
    const { host, guest } = await setup('connect-four', 35);
    try {
      await expect(guest(1, { joinToken: 'wrong_token_value_12345' })).rejects.toThrow('join.rejected');
      const first = await guest(1);
      const token = first.welcome.resumeToken;
      await expect(guest(2, { resumeToken: token })).rejects.toThrow('join.rejected');
      await expect(guest(2)).rejects.toThrow('join.rejected');
      expect(() => host.startMatch()).toThrow('lan.notReady');
      first.ready(true);
      await next();
      host.startMatch();
      first.transport.close();
      await next();
      await expect(guest(2)).rejects.toThrow('join.rejected');
      const restored = await guest(1, { resumeToken: token });
      expect(restored.welcome.seat).toBe(1);
      restored.transport.close();
      await until(() => host.lobbyState.phase === 'closed');
      await expect(guest(1, { resumeToken: token })).rejects.toThrow();
    } finally {
      host.close();
    }
  });
  it('expires invitations and invalidates both the typed code and token when replaced', async () => {
    const { host, guest } = await setup('connect-four', 90000, 15);
    try {
      const old = host.roomCode,
        token = host.joinToken;
      await new Promise((r) => setTimeout(r, 22));
      await expect(guest(1, { roomCode: old })).rejects.toThrow('join.rejected');
      host.rotateJoinToken();
      await expect(guest(1, { joinToken: token })).rejects.toThrow('join.rejected');
      const good = await guest(1);
      expect(good.welcome.seat).toBe(1);
      good.transport.close();
    } finally {
      host.close();
    }
  });
});
// Actually start each engine with its admissible number of human seats. Compare each player's
// view with the authority's projected view, not with the other hand in hidden-information games.
describe('LAN catalog gameplay', () => {
  for (const module of networkGames)
    it(`${module.metadata.id}: real roster, legal transition and per-seat snapshots`, async () => {
      const { host, guest, members } = await setup(module.metadata.id);
      const peers: Awaited<ReturnType<typeof guest>>[] = [];
      const clients: SessionClient<unknown>[] = [];
      try {
        for (let i = 1; i < members.length; i++) {
          const p = await guest(i);
          peers.push(p);
          p.ready(true);
        }
        await next();
        host.startMatch();
        clients.push(new SessionClient(host.connectLocal(), host.sessionId));
        for (const peer of peers) clients.push(new SessionClient(peer.transport, host.sessionId));
        for (const c of clients) c.join();
        await until(() => clients.every((c) => c.state.phase === 'joined'));
        const seat = host.host.session.activeSeats()[0] ?? 0;
        if (['snake', 'tron'].includes(module.metadata.id)) {
          const seq = host.host.session.seq;
          clients[1]?.dispatch({ type: 'tick', turns: [] });
          await next();
          expect(clients[1]?.state.lastRejection?.code).toBe('lan.unavailableMove');
          expect(host.host.session.seq).toBe(seq);
          peers[0]?.steer('down');
          await new Promise((r) => setTimeout(r, 715));
        } else {
          const move = host.host.session.legalActions(seat)[0];
          expect(move).toBeDefined();
          clients[seat]?.dispatch(move);
        }
        await until(() => clients.every((c) => c.state.seq === host.host.session.seq && c.state.seq > 0));
        for (const [index, c] of clients.entries()) {
          expect(c.state.yourSeat).toBe(index);
          expect(c.state.view).toEqual(host.host.session.viewFor({ kind: 'seat', seat: index }));
          expect(c.state.verified).toBe(false);
        }
      } finally {
        host.close();
        for (const c of clients) c.close();
      }
    });
});
