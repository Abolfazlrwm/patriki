/** Timer abstraction so networking code is testable and free of DOM or Node typings. */
export interface Scheduler {
  now(): number;
  setTimeout(callback: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

interface TimerGlobals {
  setTimeout(callback: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

/** Uses the platform timers (browsers, WebViews and Node.js all provide them). */
export const systemScheduler: Scheduler = {
  now: () => Date.now(),
  setTimeout: (callback, ms) => (globalThis as unknown as TimerGlobals).setTimeout(callback, ms),
  clearTimeout: (handle) => {
    (globalThis as unknown as TimerGlobals).clearTimeout(handle);
  },
};

/** Runs a callback after the current call stack, preserving order (like a network hop). */
export function deliverLater(callback: () => void): void {
  void Promise.resolve().then(callback);
}
