import { shelfFor } from '@patriki/ui';
import type { Score, Sound } from './instruments';

export type { Score, Sound } from './instruments';
export interface AudioPrefs {
  readonly master: number;
  readonly music: number;
  readonly sfx: number;
  readonly muted: boolean;
  readonly musicEnabled: boolean;
  readonly sfxEnabled: boolean;
  readonly gameMusic: 'arranged' | 'theme' | 'quiet';
  readonly quietGames: readonly string[];
}
export const defaultAudio: AudioPrefs = {
  master: 0.65,
  music: 0.36,
  sfx: 0.55,
  muted: false,
  musicEnabled: false,
  sfxEnabled: true,
  gameMusic: 'arranged',
  quietGames: [],
};
const record = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
function volume(value: unknown, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : fallback;
}
export function readAudio(raw: unknown): AudioPrefs {
  if (!record(raw)) return defaultAudio;
  const bool = (key: 'muted' | 'musicEnabled' | 'sfxEnabled') =>
    typeof raw[key] === 'boolean' ? raw[key] : defaultAudio[key];
  return {
    master: volume(raw['master'], defaultAudio.master),
    music: volume(raw['music'], defaultAudio.music),
    sfx: volume(raw['sfx'], defaultAudio.sfx),
    muted: bool('muted'),
    musicEnabled: bool('musicEnabled'),
    sfxEnabled: bool('sfxEnabled'),
    gameMusic: raw['gameMusic'] === 'theme' || raw['gameMusic'] === 'quiet' ? raw['gameMusic'] : 'arranged',
    quietGames: Array.isArray(raw['quietGames'])
      ? [
          ...new Set(
            raw['quietGames'].filter(
              (id: unknown): id is string => typeof id === 'string' && /^[a-z0-9-]{1,48}$/.test(id),
            ),
          ),
        ].slice(0, 30)
      : [],
  };
}
export interface SoundDevice {
  running(): boolean;
  resume(): Promise<boolean>;
  suspend(): void;
  levels(master: number, music: number, sfx: number): void;
  track(score: Score | null): void;
  effect(sound: Sound): void;
  dispose(): void;
}
export function scoreFor(id: string): Score {
  if (id === 'connect-four') return 'gravity';
  if (id === 'ludo' || id === 'backgammon') return 'dice';
  const shelf = shelfFor(id);
  return shelf === 'board' ? 'table' : shelf;
}
/** Policy/state machine is platform independent. No context is allocated until a real interaction. */
export class AudioDirector {
  #prefs: AudioPrefs = defaultAudio;
  #device: SoundDevice | null = null;
  #awake = false;
  #hidden = false;
  #opening: Promise<boolean> | null = null;
  #generation = 0;
  #scene: { kind: 'home' | 'match' | 'end'; game?: string; owner?: string } = { kind: 'home' };
  #current: Score | null = null;
  #seen = new Map<string, { seq: number; ended: boolean }>();
  #recentFx = new Map<Sound, number>();
  constructor(
    private readonly create: () => SoundDevice | null,
    private readonly clock: () => number = () => performance.now(),
  ) {}
  configure(prefs: AudioPrefs) {
    this.#prefs = prefs;
    this.#device?.levels(
      prefs.muted ? 0 : prefs.master,
      prefs.musicEnabled ? prefs.music : 0,
      prefs.sfxEnabled ? prefs.sfx : 0,
    );
    this.#sync();
  }
  async unlock(): Promise<boolean> {
    if (this.#hidden || this.#prefs.muted || (!this.#prefs.musicEnabled && !this.#prefs.sfxEnabled))
      return false;
    if (this.#awake) {
      if (this.#device?.running()) return true;
      // The system can independently suspend audio without hiding the WebView.
      this.#awake = false;
      this.#sync();
    }
    if (this.#opening) return this.#opening;
    try {
      this.#device ??= this.create();
      const device = this.#device;
      if (!device) return false;
      const generation = this.#generation;
      const opening = device
        .resume()
        .then((ok) => {
          if (generation !== this.#generation || this.#hidden || this.#device !== device) {
            // A newer foreground resume might already own this very same context.
            if (this.#hidden && this.#device === device) device.suspend();
            return false;
          }
          this.#awake = ok;
          this.configure(this.#prefs);
          return ok;
        })
        .catch(() => false);
      this.#opening = opening;
      try {
        return await opening;
      } finally {
        if (this.#opening === opening) this.#opening = null;
      }
    } catch {
      return false;
    }
  }
  background(hidden: boolean) {
    if (this.#hidden === hidden) return;
    this.#hidden = hidden;
    if (hidden) {
      this.#generation++;
      this.#opening = null;
      this.#awake = false;
      this.#sync();
      this.#device?.suspend();
    } else if (this.#device) void this.unlock();
  }
  home() {
    this.#scene = { kind: 'home' };
    this.#sync();
  }
  match(game: string, owner: string, ended: boolean) {
    this.#scene = { kind: ended ? 'end' : 'match', game, owner };
    this.#sync();
  }
  leave(owner: string) {
    if (this.#scene.owner === owner) this.home();
  }
  #sync() {
    let score: Score | null = null;
    const p = this.#prefs,
      scene = this.#scene;
    if (
      this.#awake &&
      !this.#hidden &&
      !p.muted &&
      p.master > 0 &&
      p.musicEnabled &&
      p.music > 0 &&
      scene.kind !== 'end'
    ) {
      if (scene.kind === 'home') score = 'pavilion';
      else if (scene.game && !p.quietGames.includes(scene.game) && p.gameMusic !== 'quiet')
        score = p.gameMusic === 'theme' ? 'pavilion' : scoreFor(scene.game);
    }
    if (score !== this.#current) {
      this.#current = score;
      this.#device?.track(score);
    }
  }
  play(sound: Sound) {
    if (
      !this.#awake ||
      this.#hidden ||
      this.#prefs.muted ||
      !this.#prefs.sfxEnabled ||
      !this.#prefs.sfx ||
      !this.#prefs.master
    )
      return;
    const now = this.clock();
    if (now - (this.#recentFx.get(sound) ?? -Infinity) < (sound === 'impact' ? 150 : 60)) return;
    this.#recentFx.set(sound, now);
    this.#device?.effect(sound);
  }
  committed(owner: string, seq: number, sound: Sound | null, ending: Sound | null, hasFreshBatch: boolean) {
    const previous = this.#seen.get(owner);
    if (!previous) {
      if (this.#seen.size >= 32) {
        const oldest = this.#seen.keys().next().value;
        if (oldest) this.#seen.delete(oldest);
      }
      this.#seen.set(owner, { seq, ended: ending !== null });
      if (seq === 0 && !ending) this.play('begin');
      return;
    }
    if (ending && !previous.ended) {
      previous.ended = true;
      if (hasFreshBatch) this.play(ending);
    } else if (!ending && seq === previous.seq + 1 && hasFreshBatch && sound) this.play(sound);
    previous.seq = Math.max(previous.seq, seq);
  }
  dispose() {
    this.#generation++;
    this.#awake = false;
    this.#current = null;
    this.#device?.dispose();
    this.#device = null;
    this.#opening = null;
    this.#seen.clear();
    this.#recentFx.clear();
  }
}

/** Browser/WebView factory. Buffers, scores and synthesis code are loaded only on the audio path. */
class BrowserSound implements SoundDevice {
  readonly context = new AudioContext();
  private readonly master = this.context.createGain();
  private readonly music = this.context.createGain();
  private readonly fx = this.context.createGain();
  private source: AudioBufferSourceNode | null = null;
  private fade: GainNode | null = null;
  private revision = 0;
  private notBefore = 0;
  private fxVoices = 0;
  private cache = new Map<Score, Promise<AudioBuffer>>();
  constructor() {
    this.music.connect(this.master);
    this.fx.connect(this.master);
    this.master.connect(this.context.destination);
    this.master.gain.value = 0;
  }
  running() {
    return this.context.state === 'running';
  }
  async resume() {
    await this.context.resume();
    return this.context.state === 'running';
  }
  suspend() {
    if (this.context.state === 'running') void this.context.suspend().catch(() => undefined);
  }
  levels(master: number, music: number, sfx: number) {
    const now = this.context.currentTime;
    for (const [node, value] of [
      [this.master, master],
      [this.music, music],
      [this.fx, sfx],
    ] as const)
      node.gain.setTargetAtTime(value, now, 0.015);
  }
  track(score: Score | null) {
    const revision = ++this.revision;
    const old = this.source,
      fade = this.fade,
      now = this.context.currentTime;
    if (old && fade) {
      fade.gain.cancelScheduledValues(now);
      fade.gain.setTargetAtTime(0, now, 0.022);
      this.notBefore = Math.max(now + 0.095, this.notBefore);
      old.stop(this.notBefore);
      this.source = null;
      this.fade = null;
    }
    if (!score) return;
    let buffer = this.cache.get(score);
    if (!buffer) {
      if (this.cache.size >= 2) {
        const oldest = this.cache.keys().next().value;
        if (oldest) this.cache.delete(oldest);
      }
      buffer = import('./instruments').then((module) => module.renderScore(score));
      this.cache.set(score, buffer);
    }
    void buffer
      .then((data) => {
        if (this.revision !== revision || this.context.state !== 'running') return;
        const source = this.context.createBufferSource(),
          gain = this.context.createGain();
        source.buffer = data;
        source.loop = true;
        source.connect(gain);
        gain.connect(this.music);
        const at = Math.max(this.context.currentTime + 0.012, this.notBefore);
        gain.gain.setValueAtTime(0, at);
        gain.gain.linearRampToValueAtTime(1, at + 0.16);
        source.onended = () => {
          source.disconnect();
          gain.disconnect();
        };
        source.start(at);
        this.source = source;
        this.fade = gain;
      })
      .catch(() => {
        this.cache.delete(score);
      });
  }
  effect(sound: Sound) {
    if (this.fxVoices >= 5) return;
    this.fxVoices++;
    void import('./instruments')
      .then((module) => {
        if (this.context.state !== 'running') {
          this.fxVoices--;
          return;
        }
        module.synthEffect(this.context, this.fx, sound, () => {
          this.fxVoices--;
        });
      })
      .catch(() => {
        this.fxVoices--;
      });
  }
  dispose() {
    this.track(null);
    this.cache.clear();
    void this.context.close().catch(() => undefined);
  }
}
export const audio = new AudioDirector(() =>
  typeof AudioContext === 'undefined' ? null : new BrowserSound(),
);
