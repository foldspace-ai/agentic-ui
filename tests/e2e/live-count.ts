// An init script that counts what is live in the page: timeouts and intervals not yet run or cleared,
// animation frames requested and not yet run, and observers observing. Read it as window.__live().
export function countLive(): void {
  const w = window as any;
  const timeouts = new Set<number>(), intervals = new Set<number>(), frames = new Set<number>();
  const observers = new Set<object>();
  /** Every call that schedules work, live or not: idle means this stops growing. */
  let calls = 0;
  const { setTimeout: st, clearTimeout: ct, setInterval: si, clearInterval: ci, requestAnimationFrame: raf, cancelAnimationFrame: caf } = window;
  w.setTimeout = (fn: TimerHandler, ms?: number, ...a: unknown[]) => {
    calls++;
    const id: number = st((...x: unknown[]) => { timeouts.delete(id); if (typeof fn === "function") fn(...x); }, ms, ...a);
    timeouts.add(id);
    return id;
  };
  w.clearTimeout = (id: number) => { timeouts.delete(id); ct(id); };
  w.setInterval = (fn: TimerHandler, ms?: number, ...a: unknown[]) => { calls++; const id = si(fn, ms, ...a); intervals.add(id); return id; };
  w.clearInterval = (id: number) => { intervals.delete(id); ci(id); };
  w.requestAnimationFrame = (fn: FrameRequestCallback) => {
    calls++;
    const id: number = raf((t) => { frames.delete(id); fn(t); });
    frames.add(id);
    return id;
  };
  w.cancelAnimationFrame = (id: number) => { frames.delete(id); caf(id); };
  for (const name of ["ResizeObserver", "MutationObserver", "IntersectionObserver"] as const) {
    const Base = w[name];
    if (!Base) continue;
    w[name] = class extends Base {
      observe(...a: unknown[]) { observers.add(this); return super.observe(...a); }
      disconnect() { observers.delete(this); return super.disconnect(); }
    };
  }
  w.__live = () => ({ timeouts: timeouts.size, intervals: intervals.size, frames: frames.size, observers: observers.size });
  w.__calls = () => calls;
}
