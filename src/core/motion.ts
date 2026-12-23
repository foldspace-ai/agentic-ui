import { motionOff } from "./theme.ts";

const running = new WeakMap<Element, number>();

/** Animates a number into place, ending on exactly `final`. Skipped when motion is off (theme or OS). */
export function countUp(el: HTMLElement, value: number, format: (v: number) => string, final: string, ms = 700): void {
  const win = el.ownerDocument.defaultView;
  if (!win?.requestAnimationFrame || motionOff(el)) {
    el.textContent = final;
    return;
  }
  const id = (running.get(el) ?? 0) + 1;
  running.set(el, id);
  const step = Number.isInteger(value) ? Math.round : (v: number) => v; // a whole amount has no cents on its way
  const start = win.performance.now();
  const tick = (now: number) => {
    if (running.get(el) !== id) return; // a newer count took over
    if (!el.isConnected) {
      // Unmounted (or not in the page): stop asking for frames, and leave the final value.
      el.textContent = final;
      return;
    }
    // A busy page can hand over a frame time from before the start: that is zero, never a negative number.
    const t = Math.min(1, Math.max(0, now - start) / ms);
    el.textContent = t === 1 ? final : format(step(value * (1 - Math.pow(1 - t, 3))));
    if (t < 1) win.requestAnimationFrame(tick);
  };
  el.textContent = format(0);
  win.requestAnimationFrame(tick);
}
