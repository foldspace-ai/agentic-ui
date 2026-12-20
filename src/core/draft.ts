// What the user is writing in an editor, until the app has it: shared after a pause (and when the field loses focus or the
// editor is removed), and compared with the data the app passes, so an echo of the user's own change is never news.

/** Milliseconds after the user's last change before it is shared. */
const PAUSE = 600;
/** Changes sent and not seen back that are remembered: more than an app is ever behind. */
const KEPT = 20;

export interface Draft<D> {
  /** What the user sees: the app's data with what isn't shared yet. Set it after each change, then call later(). */
  model: D;
  /** What the app has: what news is compared and merged with. */
  readonly base: D;
  /** Data from the app: true when it says something new (merge it, then take). An echo, or data it already had, isn't. */
  news(next: D): boolean;
  /** The app's new data, and what the user sees now: what they have on top of it is shared after the pause. */
  take(next: D, model: D): void;
  /** Shares the model after a pause without another change. */
  later(): void;
  /** Shares it now, if there is something to share. */
  flush(): void;
}

export function createDraft<D>(first: D, same: (a: D, b: D) => boolean, send: (model: D) => void): Draft<D> {
  let base = first;
  /** The app's last data. */
  let seen = first;
  /** Sent, and not seen back yet (oldest first). */
  let sent: D[] = [];
  let last: D | undefined;
  let telling = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = () => { clearTimeout(timer); timer = undefined; };

  const draft: Draft<D> = {
    model: first,
    get base() { return base; },
    news(next) {
      if (same(next, base)) {
        seen = next;
        sent = [];
        return false;
      }
      // Told of a change, the app answers with its data: it may have refused it.
      if (telling) return true;
      const echo = sent.findIndex((s) => same(s, next));
      if (echo >= 0) sent.splice(0, echo + 1);
      return echo < 0 && !same(next, seen);
    },
    take(next, model) {
      base = seen = next;
      sent = [];
      draft.model = model;
      if (same(model, base)) stop();
      // Already told, and the app answered something else: telling it again would go on forever.
      else if (timer === undefined && !(last !== undefined && same(model, last))) draft.later();
    },
    later() {
      stop();
      timer = setTimeout(draft.flush, PAUSE);
    },
    flush() {
      stop();
      if (same(draft.model, base)) return;
      last = base = draft.model;
      sent = [...sent.slice(1 - KEPT), last];
      telling = true;
      try { send(last); } finally { telling = false; }
    },
  };
  return draft;
}
