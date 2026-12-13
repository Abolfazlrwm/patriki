import { useEffect, useEffectEvent, useLayoutEffect, useRef } from 'react';

export type MotionKind = 'settle' | 'flip' | 'deal' | 'roll' | 'score' | 'shake' | 'lift';
export type OrnamentKind = 'gentle' | 'impact' | 'prize';
/** Paint for a travelling stand-in. Colors come from the game that owns the piece. */
export interface GhostLook {
  readonly background: string;
  readonly border?: string;
  /** CSS border radius; a disc when omitted. */
  readonly radius?: string;
  /** Largest edge in CSS pixels; the destination box is used when omitted. */
  readonly size?: number;
}
interface Batch<E> {
  readonly seq: number;
  readonly events: readonly E[];
}
export function gridKey(prefix: string, cell: number, width: number, flip = false): string {
  const index = flip ? width * width - 1 - cell : cell;
  return `${prefix}-${Math.floor(index / width)}-${index % width}`;
}
const frames: Record<MotionKind, Keyframe[]> = {
  settle: [
    { transform: 'translateY(-6px) scale(.80)', opacity: 0.55 },
    { transform: 'translateY(1px) scale(1.05)', offset: 0.7 },
    { transform: 'none', opacity: 1 },
  ],
  flip: [
    { transform: 'perspective(140px) rotateY(82deg) scale(.88)', opacity: 0.65 },
    { transform: 'perspective(140px) rotateY(-8deg)', offset: 0.72 },
    { transform: 'none', opacity: 1 },
  ],
  deal: [
    { transform: 'translate(-9px,-8px) rotate(-8deg)', opacity: 0.55 },
    { transform: 'none', opacity: 1 },
  ],
  roll: [
    { transform: 'rotate(-23deg) translateY(-4px)' },
    { transform: 'rotate(14deg)', offset: 0.38 },
    { transform: 'rotate(-6deg)', offset: 0.7 },
    { transform: 'none' },
  ],
  score: [{ transform: 'scale(.94)' }, { transform: 'scale(1.09)', offset: 0.5 }, { transform: 'none' }],
  shake: [
    { transform: 'translateX(-3px)' },
    { transform: 'translateX(3px)', offset: 0.48 },
    { transform: 'none' },
  ],
  lift: [
    { transform: 'translateY(5px)', opacity: 0.6 },
    { transform: 'translateY(-2px)', offset: 0.7 },
    { transform: 'none', opacity: 1 },
  ],
};
const EASE = 'cubic-bezier(.20,.76,.25,1)';
/** Piece animations started by one committed batch. */
const MAX_PIECES = 24;
/** Overlay nodes alive on one board at any moment. */
const MAX_ORNAMENTS = 12;
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

/**
 * Visual-only paint for one mounted board. Two kinds of effect exist:
 *  - piece animations run on printed ink that is already in its authoritative place. The next
 *    committed batch snaps them to rest first, so a piece is never measured or shown mid-flight
 *    against a newer position;
 *  - ornaments are pointer-transparent overlay nodes (rings, bursts, travelling stand-ins). They
 *    finish on their own clock, which keeps tick-driven games from cutting them short.
 * Nothing here animates a button's geometry, a previous private view or an authority timer, and
 * no game action waits for any of it.
 */
export class BoardPaint {
  private pieces: Animation[] = [];
  private readonly ornaments = new Map<HTMLElement, Animation | null>();
  private readonly rects = new Map<Element, DOMRect>();
  constructor(readonly root: HTMLElement) {}

  /** Start painting a new committed batch. */
  begin(): void {
    for (const animation of this.pieces) animation.cancel();
    this.pieces = [];
    this.rects.clear();
  }
  /** Stop everything at once: unmount, reduced motion, a hidden page or a replayed sequence. */
  clear(): void {
    this.begin();
    for (const [marker, animation] of this.ornaments) {
      if (animation) {
        animation.onfinish = null;
        animation.cancel();
      }
      marker.remove();
    }
    this.ornaments.clear();
  }
  /** Live effect counts, for tests and diagnostics. */
  get load(): { readonly pieces: number; readonly ornaments: number } {
    return { pieces: this.pieces.length, ornaments: this.ornaments.size };
  }

  /** Looks up a test id or a presentation-only `data-motion` anchor inside this board. */
  private element(id: string): Element | null {
    const key = CSS.escape(id);
    return this.root.querySelector(`[data-testid="${key}"],[data-motion="${key}"]`);
  }
  /** The at-rest box: measured once per batch, before this batch moves the element. */
  private box(target: Element): DOMRect {
    let rect = this.rects.get(target);
    if (!rect) {
      rect = target.getBoundingClientRect();
      this.rects.set(target, rect);
    }
    return rect;
  }
  /**
   * The printed part that may move. A control or a grid lends its marked ink, never itself. A
   * playing card marks its whole face: it already lifts on hover and selection.
   */
  private ink(target: Element): Element | null {
    if (target.matches('canvas')) return null;
    const printed = target.querySelector(':scope > [data-motion-ink]');
    if (printed) return printed;
    if (target.matches('button,[role=grid],[role=group]') || target.querySelector('button'))
      return (
        target.querySelector('[data-motion-ink]') ??
        target.querySelector('svg[aria-hidden],span[aria-hidden],g[data-piece]')
      );
    return target;
  }
  private animate(
    target: Element | null,
    keys: Keyframe[],
    duration = 260,
    delay = 0,
    easing = EASE,
  ): Animation | null {
    if (!target || typeof target.animate !== 'function' || this.pieces.length >= MAX_PIECES) return null;
    this.box(target);
    // A delayed entrance holds its first frame; without it the settled piece would flash first.
    const animation = target.animate(keys, {
      duration,
      delay,
      easing,
      fill: delay > 0 ? 'backwards' : 'none',
    });
    this.pieces.push(animation);
    animation.onfinish = () => {
      const index = this.pieces.indexOf(animation);
      if (index >= 0) this.pieces.splice(index, 1);
    };
    return animation;
  }
  /** Adds an overlay node centred on a point given in viewport coordinates. */
  private ornament(className: string, centreX: number, centreY: number, size: number): HTMLElement | null {
    if (this.ornaments.size >= MAX_ORNAMENTS) return null;
    const base = this.box(this.root);
    const marker = document.createElement('span');
    marker.className = `board-ornament ${className}`;
    marker.setAttribute('aria-hidden', 'true');
    Object.assign(marker.style, {
      left: `${centreX - base.x - size / 2}px`,
      top: `${centreY - base.y - size / 2}px`,
      width: `${size}px`,
      height: `${size}px`,
    });
    this.root.append(marker);
    this.ornaments.set(marker, null);
    return marker;
  }
  private play(marker: HTMLElement, keys: Keyframe[], duration: number, delay: number, easing = 'ease-out') {
    if (typeof marker.animate !== 'function') {
      marker.remove();
      this.ornaments.delete(marker);
      return;
    }
    const animation = marker.animate(keys, { duration, delay, fill: 'both', easing });
    animation.onfinish = () => {
      marker.remove();
      this.ornaments.delete(marker);
    };
    this.ornaments.set(marker, animation);
  }

  effect(id: string, kind: MotionKind, delay = 0): void {
    const node = this.element(id);
    if (!node) return;
    const ink = this.ink(node);
    if (ink) this.animate(ink, frames[kind], kind === 'roll' ? 350 : 250, delay);
    else this.ring(id, kind === 'shake' ? 'impact' : 'gentle', delay);
  }
  /** Opacity only, so it is safe on a control: the hit target never moves or shrinks. */
  fade(id: string, delay = 0): void {
    this.animate(this.element(id), [{ opacity: 0.25 }, { opacity: 1 }], 220, delay, 'ease-out');
  }
  ring(id: string, kind: OrnamentKind = 'gentle', delay = 0): void {
    const target = this.element(id);
    if (!target) return;
    const box = this.box(target);
    const diameter = Math.min(box.width, box.height, kind === 'prize' ? 74 : 54);
    const marker = this.ornament(`ornament-${kind}`, box.x + box.width / 2, box.y + box.height / 2, diameter);
    if (!marker) return;
    this.play(
      marker,
      [
        { transform: 'scale(.60)', opacity: 0.85 },
        { transform: 'scale(1.18)', opacity: 0 },
      ],
      360,
      delay,
    );
  }
  /** A small spray of dots for captures, hits and matched pairs. */
  burst(id: string, delay = 0): void {
    const target = this.element(id);
    if (!target) return;
    const box = this.box(target);
    this.spray(box.x + box.width / 2, box.y + box.height / 2, delay);
  }
  private spray(centreX: number, centreY: number, delay: number): void {
    const marker = this.ornament('ornament-burst', centreX, centreY, 6);
    if (!marker) return;
    this.play(
      marker,
      [
        { transform: 'scale(.25) rotate(0deg)', opacity: 0.95 },
        { transform: 'scale(1.05) rotate(24deg)', opacity: 0.9, offset: 0.55 },
        { transform: 'scale(1.35) rotate(34deg)', opacity: 0 },
      ],
      420,
      delay,
    );
  }
  /**
   * An effect at a fractional point of an element, for canvas games whose pieces are pixels.
   * `fx` and `fy` run from 0 to 1 across the element's box.
   */
  spot(id: string, fx: number, fy: number, kind: OrnamentKind | 'burst' = 'gentle', delay = 0): void {
    const target = this.element(id);
    if (!target || !Number.isFinite(fx) || !Number.isFinite(fy)) return;
    const box = this.box(target);
    const x = box.x + clamp(fx, 0, 1) * box.width;
    const y = box.y + clamp(fy, 0, 1) * box.height;
    if (kind === 'burst') {
      this.spray(x, y, delay);
      return;
    }
    const marker = this.ornament(`ornament-${kind}`, x, y, kind === 'prize' ? 46 : 30);
    if (!marker) return;
    this.play(
      marker,
      [
        { transform: 'scale(.45)', opacity: 0.9 },
        { transform: 'scale(1.25)', opacity: 0 },
      ],
      340,
      delay,
    );
  }
  /** One widening ring from a source; `spans` is its reach in multiples of the source's own box. */
  ripple(id: string, spans: number, delay = 0): void {
    const target = this.element(id);
    if (!target || !(spans > 0)) return;
    const box = this.box(target);
    const reach = clamp(spans * Math.max(box.width, box.height), 18, 260);
    const marker = this.ornament('ornament-ripple', box.x + box.width / 2, box.y + box.height / 2, reach * 2);
    if (!marker) return;
    this.play(
      marker,
      [
        { transform: 'scale(.08)', opacity: 0.7 },
        { transform: 'scale(1)', opacity: 0 },
      ],
      clamp(260 + reach * 1.1, 300, 520),
      delay,
    );
  }
  /** Moves the piece now standing on `destination` in from the boxes it passed, oldest first. */
  travel(path: readonly string[], destination: string, jump = false): void {
    const to = this.element(destination);
    if (!to || !path.length) return;
    const ink = this.ink(to);
    if (!ink) {
      this.ring(destination);
      return;
    }
    const end = this.box(to);
    const nodes = path.slice(-8).map((key) => this.element(key));
    const keys: Keyframe[] = [];
    for (const [index, node] of nodes.entries()) {
      if (!node) continue;
      const r = this.box(node);
      const dx = r.x - end.x,
        dy = r.y - end.y;
      keys.push({ transform: `translate(${dx}px,${dy}px)` });
      if (jump) {
        const following = nodes[index + 1];
        const next = following ? this.box(following) : end;
        keys.push({
          transform: `translate(${(dx + next.x - end.x) / 2}px,${(dy + next.y - end.y) / 2 - 7}px) scale(1.08)`,
        });
      }
    }
    if (!keys.length) return;
    keys.push({ transform: 'none' });
    this.animate(ink, keys, Math.min(460, 210 + 45 * nodes.length), 0, nodes.length > 1 ? 'linear' : EASE);
  }
  /**
   * Walks an element into place along earlier positions. Each point is an offset from the final
   * position, as a fraction of the `frame` element's width and height, oldest first.
   */
  trail(id: string, frame: string, points: readonly (readonly [number, number])[], hop = true): void {
    const node = this.element(id),
      board = this.element(frame);
    if (!node || !board || !points.length) return;
    const ink = this.ink(node);
    if (!ink) {
      this.ring(id);
      return;
    }
    const size = this.box(board);
    const steps = points.slice(-10);
    const keys: Keyframe[] = [];
    steps.forEach(([fx, fy], index) => {
      const x = fx * size.width,
        y = fy * size.height;
      keys.push({ transform: `translate(${x}px,${y}px)` });
      if (hop) {
        const [nx, ny] = steps[index + 1] ?? [0, 0];
        keys.push({
          transform: `translate(${(x + nx * size.width) / 2}px,${(y + ny * size.height) / 2 - 5}px) scale(1.12)`,
        });
      }
    });
    keys.push({ transform: 'none' });
    this.animate(ink, keys, clamp(170 + 75 * steps.length, 240, 640), 0, 'linear');
  }
  /**
   * Flies a stand-in from one place to another for pieces that are drawn as part of a stack or a
   * count. `hide` names the real arriving piece, which stays invisible until the stand-in lands.
   */
  flight(from: string, to: string, look: GhostLook, hide?: string, delay = 0): void {
    const source = this.element(from),
      target = this.element(to);
    if (!source || !target) return;
    const start = this.box(source),
      end = this.box(target);
    const size = clamp(look.size ?? Math.min(end.width, end.height), 8, 48);
    const endX = end.x + end.width / 2,
      endY = end.y + end.height / 2;
    const marker = this.ornament('ornament-ghost', endX, endY, size);
    if (!marker) return;
    marker.style.background = look.background;
    if (look.border) marker.style.border = look.border;
    if (look.radius) marker.style.borderRadius = look.radius;
    const dx = start.x + start.width / 2 - endX,
      dy = start.y + start.height / 2 - endY;
    const duration = clamp(190 + Math.hypot(dx, dy) * 0.5, 240, 440);
    this.play(
      marker,
      [
        { transform: `translate(${dx}px,${dy}px) scale(.96)`, opacity: 1 },
        { transform: `translate(${dx / 2}px,${dy / 2 - 9}px) scale(1.14)`, opacity: 1, offset: 0.5 },
        { transform: 'none', opacity: 1, offset: 0.9 },
        { transform: 'none', opacity: 0 },
      ],
      duration,
      delay,
      EASE,
    );
    const arriving = hide ? this.element(hide) : null;
    if (arriving && this.ornaments.has(marker))
      this.animate(
        arriving,
        [{ opacity: 0 }, { opacity: 0, offset: 0.86 }, { opacity: 1 }],
        duration + delay,
        0,
        'linear',
      );
  }
  draw(id: string): void {
    const el = this.element(id);
    if (!el) return;
    const paths = el.matches('path,line,circle,rect,polyline')
      ? [el]
      : Array.from(el.querySelectorAll('path,line,circle,rect,polyline')).slice(0, 4);
    for (const node of paths) {
      if (!(node instanceof SVGGeometryElement)) continue;
      const length = node.getTotalLength();
      this.animate(
        node,
        [
          { strokeDasharray: `${length} ${length}`, strokeDashoffset: length },
          { strokeDasharray: `${length} ${length}`, strokeDashoffset: 0 },
        ],
        270,
      );
    }
  }
  /** A fall from `height` (in the element's own units) with one bounce and a landing mark. */
  gravity(id: string, height: number): void {
    const target = this.element(id);
    if (!target) return;
    // The landing mark is placed from the at-rest box, taken before the fall displaces the piece.
    this.box(target);
    this.animate(
      target,
      [
        { transform: `translateY(-${height}px)` },
        { transform: 'translateY(0)', offset: 0.7 },
        { transform: 'translateY(-10px)', offset: 0.84 },
        { transform: 'none' },
      ],
      375,
    );
    this.ring(id, 'impact', 260);
  }
}

/**
 * Runs a game's motion plan once for each newly committed batch. A replayed, skipped or resent
 * sequence is never animated, and effects stop on reduced motion, a hidden page and unmount.
 */
export function useBoardMotion<E>(
  recent: readonly Batch<E>[],
  reduced: boolean,
  plan: (event: E, paint: BoardPaint) => void,
) {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useRef(recent.at(-1)?.seq ?? 0);
  const painter = useRef<BoardPaint | null>(null);
  const paintEvent = useEffectEvent(plan);
  useLayoutEffect(() => {
    const batch = recent.at(-1),
      last = seen.current,
      root = ref.current;
    seen.current = batch?.seq ?? 0;
    if (reduced || !root || document.hidden) {
      painter.current?.clear();
      return;
    }
    // The same batch again (an unrelated re-render) leaves running effects alone.
    if (batch?.seq === last) return;
    if (batch?.seq !== last + 1) {
      painter.current?.clear();
      return;
    }
    if (!batch.events.length) return;
    if (painter.current?.root !== root) {
      painter.current?.clear();
      painter.current = new BoardPaint(root);
    }
    const paint = painter.current;
    paint.begin();
    for (const event of batch.events.slice(-12)) paintEvent(event, paint);
  }, [recent, reduced]);
  useEffect(() => {
    const visibility = () => {
      if (document.hidden) painter.current?.clear();
    };
    document.addEventListener('visibilitychange', visibility);
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      painter.current?.clear();
      painter.current = null;
    };
  }, []);
  return ref;
}
