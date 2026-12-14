export type Score =
  'pavilion' | 'table' | 'strategy' | 'cards' | 'arcade' | 'puzzle' | 'party' | 'gravity' | 'dice';
export type Sound =
  | 'tap'
  | 'open'
  | 'join'
  | 'notice'
  | 'sticker'
  | 'move'
  | 'drop'
  | 'capture'
  | 'check'
  | 'flip'
  | 'roll'
  | 'deal'
  | 'card'
  | 'score'
  | 'impact'
  | 'puzzle'
  | 'reject'
  | 'begin'
  | 'win'
  | 'lose'
  | 'draw';

/** Original eight-bar arrangements. The answer, bridge and return share the opening pulse. */
interface Arrangement {
  tempo: number;
  root: number;
  lead: readonly number[];
  answer: readonly number[];
  bridge: readonly [number, number, number, number];
  bass: readonly number[];
  steps: readonly number[];
  color: OscillatorType;
}
const arrangements: Record<Score, Arrangement> = {
  pavilion: {
    tempo: 88,
    root: 62,
    lead: [0, 3, 7, 10, 7, 5, 3, 0, 2, 5, 7, 3],
    answer: [7, 10, 14, 12, 7, 5, 2, 5, 9, 7, 5, 2],
    bridge: [-4, -7, -2, -5],
    steps: [0, 0.75, 1.5, 2, 2.75, 3.5, 4, 4.75, 5.5, 6, 6.75, 7.5],
    bass: [0, -5, -2, -7],
    color: 'triangle',
  },
  table: {
    tempo: 76,
    root: 57,
    lead: [0, 7, 4, 2, 0, 5, 9, 7],
    answer: [4, 9, 7, 4, 5, 2, 0, 2],
    bridge: [-3, -8, -7, -5],
    steps: [0, 1.25, 2, 3.25, 4, 5, 6.25, 7.25],
    bass: [0, -5, -7, -5],
    color: 'sine',
  },
  strategy: {
    tempo: 68,
    root: 58,
    lead: [0, 2, 7, 5, 10, 7, 3],
    answer: [7, 5, 3, 0, 5, 3, 2],
    bridge: [-4, -2, -7, -5],
    steps: [0, 1.5, 2.25, 3.5, 4, 5.75, 7],
    bass: [0, -7, -5, -2],
    color: 'sine',
  },
  cards: {
    tempo: 103,
    root: 60,
    lead: [3, 7, 10, 7, 5, 2, 5, 9, 5, 3],
    answer: [7, 9, 12, 9, 7, 5, 9, 12, 10, 7],
    bridge: [-3, -7, -2, -5],
    steps: [0.5, 1, 1.65, 2.7, 3.5, 4.5, 5, 5.65, 6.7, 7.5],
    bass: [0, -5, -2, -7],
    color: 'triangle',
  },
  arcade: {
    tempo: 116,
    root: 57,
    lead: [0, 7, 12, 10, 7, 3, 5, 7, 10, 12, 7, 5, 3, 2],
    answer: [7, 10, 15, 12, 10, 7, 5, 3, 5, 10, 7, 3, 2, 0],
    bridge: [-4, -2, -7, -5],
    steps: [0, 0.5, 1, 1.5, 2, 2.75, 3.5, 4, 4.5, 5, 5.5, 6.25, 7, 7.5],
    bass: [0, 0, -5, -2],
    color: 'triangle',
  },
  puzzle: {
    tempo: 72,
    root: 64,
    lead: [0, 5, 9, 7, 2, 5, 0],
    answer: [4, 9, 7, 4, 2, 0, 2],
    bridge: [-3, -8, -7, -5],
    steps: [0, 1, 2.5, 3.5, 4.5, 5.75, 7],
    bass: [0, -3, -5, -7],
    color: 'sine',
  },
  party: {
    tempo: 98,
    root: 60,
    lead: [7, 4, 0, 2, 5, 9, 7, 4, 2, 0],
    answer: [9, 7, 4, 5, 9, 12, 9, 7, 4, 2],
    bridge: [-3, -5, -8, -5],
    steps: [0, 0.75, 1.5, 2.5, 3.25, 4, 4.75, 5.5, 6.5, 7.5],
    bass: [0, -7, -5, -7],
    color: 'triangle',
  },
  gravity: {
    tempo: 84,
    root: 62,
    lead: [12, 7, 3, 0, 7, 5, 2, 0],
    answer: [15, 12, 7, 3, 10, 7, 5, 2],
    bridge: [-4, -2, -7, -5],
    steps: [0, 0.75, 1.5, 2.75, 4, 4.75, 5.5, 7],
    bass: [0, -5, -2, -7],
    color: 'triangle',
  },
  dice: {
    tempo: 100,
    root: 59,
    lead: [0, 4, 7, 9, 7, 2, 5, 9, 7, 4, 0],
    answer: [4, 7, 9, 12, 9, 7, 4, 7, 5, 2, 0],
    bridge: [-3, -8, -7, -5],
    steps: [0, 0.5, 1.25, 2.5, 3.25, 4, 4.75, 5.5, 6.25, 7, 7.5],
    bass: [0, -7, -5, -7],
    color: 'triangle',
  },
};
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
function tone(
  ctx: BaseAudioContext,
  out: AudioNode,
  at: number,
  length: number,
  frequency: number,
  end: number,
  amplitude: number,
  shape: OscillatorType,
  done?: () => void,
) {
  const osc = ctx.createOscillator(),
    env = ctx.createGain();
  osc.type = shape;
  osc.frequency.setValueAtTime(frequency, at);
  osc.frequency.exponentialRampToValueAtTime(Math.max(24, end), at + length);
  env.gain.setValueAtTime(0, at);
  env.gain.linearRampToValueAtTime(amplitude, at + Math.min(0.016, length * 0.2));
  env.gain.exponentialRampToValueAtTime(0.0001, at + length * 0.93);
  env.gain.linearRampToValueAtTime(0, at + length);
  osc.connect(env);
  env.connect(out);
  osc.onended = () => {
    osc.disconnect();
    env.disconnect();
    done?.();
  };
  osc.start(at);
  osc.stop(at + length);
}
export async function renderScore(id: Score): Promise<AudioBuffer> {
  const track = arrangements[id],
    beat = 60 / track.tempo,
    duration = 32 * beat,
    rate = 22050;
  const ctx = new OfflineAudioContext(1, Math.ceil(rate * duration), rate);
  const bus = ctx.createBiquadFilter();
  bus.type = 'lowpass';
  bus.frequency.value = id === 'arcade' ? 2900 : 2300;
  bus.Q.value = 0.5;
  bus.connect(ctx.destination);
  for (const section of [0, 1, 2, 3]) {
    const start = section * 8 * beat;
    const bridge = section === 2;
    const bass = bridge ? track.bridge : track.bass;
    const lead = section === 1 ? track.answer : track.lead;
    lead.forEach((note, index) => {
      const step = track.steps[index];
      if (step === undefined || (bridge && index % 2 === 1)) return;
      const at = start + step * beat + 0.015;
      const returning = section === 3 && step >= 4;
      // A quieter middle eight lets the lower, open fifths answer between phrases.
      const root = bass[Math.floor(step / 2)] ?? 0;
      const pitch = bridge
        ? root + (index % 4 === 0 ? 12 : 7)
        : returning
          ? step >= 7
            ? 0
            : (track.answer[index] ?? note)
          : note;
      const span = Math.min(beat * (bridge ? 1.25 : 0.83), duration - at - 0.025);
      const f = hz(track.root + 12 + pitch);
      tone(ctx, bus, at, span, f, f, bridge ? 0.13 : 0.2, bridge ? 'sine' : track.color);
      // A quiet sympathetic octave gives the plucked voice its wooden resonance.
      tone(ctx, bus, at + 0.004, span * 0.45, f * 2.002, f * 2, 0.039, 'sine');
      if (!bridge && index % 3 === 1 && at + beat * 0.65 < duration - 0.1)
        tone(ctx, bus, at + beat * 0.45, beat * 0.19, f, f, 0.035, 'sine');
    });
    bass.forEach((note, index) => {
      const at = start + 2 * index * beat + 0.012,
        f = hz(track.root - 12 + note);
      tone(ctx, bus, at, beat * 1.65, f, f, 0.16, 'sine');
      tone(ctx, bus, at + beat * 0.5, beat * 0.75, f * 1.5, f * 1.5, 0.06, 'triangle');
      if (bridge || section === 1) {
        tone(ctx, bus, at + beat, beat * 0.83, f * 3, f * 3, 0.052, 'sine');
      }
    });
    for (let i = 0; i < 8; i++) {
      if (bridge && i % 2) continue;
      const at = start + (i + (id === 'cards' ? 0.32 : 0)) * beat + 0.01;
      tone(ctx, bus, at, 0.065, i % 2 ? 780 : 150, i % 2 ? 390 : 63, i % 2 ? 0.024 : 0.09, 'sine');
    }
  }
  // All envelopes reach zero before the boundary. The renderer runs off the live gameplay clock.
  return ctx.startRendering();
}
type Note = readonly [number, number, number, number, OscillatorType?]; // offset, duration, start Hz, end Hz, voice
const effects: Record<Sound, readonly Note[]> = {
  tap: [[0, 0.045, 660, 510]],
  open: [
    [0, 0.065, 390, 480],
    [0.045, 0.11, 660, 690],
  ],
  join: [
    [0, 0.12, 392, 392],
    [0.09, 0.18, 587, 587],
  ],
  notice: [
    [0, 0.16, 784, 784],
    [0.105, 0.21, 988, 990],
  ],
  sticker: [
    [0, 0.08, 410, 630],
    [0.06, 0.14, 740, 890],
  ],
  move: [
    [0, 0.058, 340, 235, 'triangle'],
    [0.014, 0.08, 160, 111],
  ],
  drop: [
    [0, 0.14, 680, 190],
    [0.11, 0.095, 138, 73, 'triangle'],
    [0.14, 0.055, 308, 260],
  ],
  capture: [
    [0, 0.09, 238, 93, 'triangle'],
    [0.035, 0.12, 480, 180],
  ],
  check: [
    [0, 0.12, 440, 465],
    [0.085, 0.16, 622, 622],
  ],
  flip: [
    [0, 0.075, 255, 640, 'triangle'],
    [0.055, 0.065, 470, 315],
  ],
  roll: [
    [0, 0.038, 550, 165],
    [0.05, 0.045, 450, 140],
    [0.105, 0.05, 350, 118],
    [0.172, 0.085, 298, 160],
  ],
  deal: [
    [0, 0.045, 790, 300, 'triangle'],
    [0.045, 0.045, 880, 350, 'triangle'],
    [0.098, 0.065, 690, 250, 'triangle'],
  ],
  card: [
    [0, 0.065, 620, 190, 'triangle'],
    [0.04, 0.09, 205, 142],
  ],
  score: [
    [0, 0.13, 523, 523],
    [0.08, 0.19, 784, 784],
  ],
  impact: [
    [0, 0.1, 155, 65, 'triangle'],
    [0.025, 0.065, 285, 86],
  ],
  puzzle: [
    [0, 0.09, 587, 587],
    [0.064, 0.15, 740, 740],
  ],
  reject: [
    [0, 0.07, 232, 221],
    [0.095, 0.09, 196, 186],
  ],
  begin: [
    [0, 0.11, 294, 294],
    [0.1, 0.12, 392, 392],
    [0.19, 0.2, 587, 587],
  ],
  win: [
    [0, 0.18, 392, 392],
    [0.14, 0.18, 494, 494],
    [0.27, 0.2, 587, 587],
    [0.42, 0.38, 784, 784],
    [0.42, 0.32, 494, 494],
  ],
  lose: [
    [0, 0.2, 440, 440],
    [0.17, 0.24, 392, 392],
    [0.38, 0.34, 330, 330],
  ],
  draw: [
    [0, 0.14, 392, 392],
    [0.12, 0.18, 440, 440],
    [0.29, 0.27, 392, 392],
  ],
};
export function synthEffect(ctx: BaseAudioContext, out: AudioNode, sound: Sound, done: () => void) {
  let remaining = effects[sound].length;
  for (const [offset, span, start, end, type = 'sine'] of effects[sound])
    tone(ctx, out, ctx.currentTime + 0.006 + offset, span, start, end, 0.17, type, () => {
      if (--remaining === 0) done();
    });
}
