Every component defines its flow events (its `tracks`, listed per component under "Flow events"). Each fires at most once per flow (Confirm's `confirmed` and `failed`: once per attempt), in order, as the DOM event `aui-track` (bubbles, crosses shadow roots, not cancelable) and as `onTrack(detail)`, with the same detail object:

```tsx
import type { TrackDetail } from "@foldspace_npm/agentic-ui";

// step?: string, stepIndex?: number, outcome?: string and values?: Record<string, unknown> are there when they apply.
const detail: TrackDetail = { component: "Confirm", flowId: "3f2a…", event: "confirmed", at: 1765000000000, msSinceShown: 4200, surface: "card", outcome: "confirmed" };
console.log(detail);
```

- `flowId`: one per mounted component; the same across `update()` and changes of size.
- `msSinceShown`: milliseconds since `shown` (the component's first "ready" draw; a canvas with no room, which only says "Open on a computer", isn't shown yet: it counts once it has room). On `confirmed` / `cancelled` it is the time the user took to decide.
- `surface`: `"canvas" | "card"`, where it happened. A canvas is `"canvas"`; every card, a canvas's `.Card`, and a canvas that has no room (under 520 px), is `"card"`. `.Card` reports under the canvas's name (`component: "OnboardingCanvas"`), so both are one funnel.
- `step`: the step's id, on step events; `stepIndex`: its position, from 0. Step events fire once per step.
- `outcome`: on the event that ends the flow (`confirmed`, `cancelled`, `finished`, `left`). `left` fires when a component is removed before its flow ended; when its element is already detached, the event goes to its document.
- **A change that fails:** when Confirm's `onSubmit` throws or is rejected, `failed` follows its `confirmed` and the card stays open. Each new attempt is another `confirmed`, and another `failed` if it fails too. So a `confirmed` with no `failed` after it went through, or was still running when the card was removed or given its `answer`. `failed` never says why: the reason can hold personal data. (A rejected `onCancel` sends no `failed`.)
- `values`: field values the user entered, on submit and step events, filtered at every depth. Never sent: a `type="password"` field (also after a "show password" toggle made it text), a field with `autocomplete` `current-password`, `new-password`, `one-time-code` or `cc-*`, a field with `data-sensitive`, and a field the data marks `sensitive: true` (matched by its `id`, `name`, `key` or `field`; one marked without any of these sends no values at all). Confirm's type-to-confirm word is never sent.

**The library sends nothing by itself.** With nobody listening, nothing leaves the page. Listen with `onTrack` or `addEventListener("aui-track", …)` and send the events where you want. `redact(detail)` changes an event before it fires, or drops it (return `null`):

```js
import { Confirm } from "@foldspace_npm/agentic-ui";

const el = document.body.appendChild(document.createElement("div"));
/** @type {unknown[]} */
const seen = [];
Confirm.mount(el, {
  data: { title: "Add 5 seats", summary: "Your plan goes from 20 to 25 seats today." },
  onTrack: (detail) => seen.push(detail), // send them where you want
  redact: (detail) => (detail.event === "shown" ? null : detail), // null: drop it
});
```

When redact returns null the event goes nowhere: not to your listeners, not to `createReporter`.

**To send them, opt in:** `createReporter` (its own entry, `@foldspace_npm/agentic-ui/reporter`, never in the main bundle) listens for `aui-track` on the document (or `root`) and sends the events in batches to your `endpoint`, one POST each with the JSON body `{ apiKey, events }`. The endpoint must be an https URL (plain http only for `localhost` and `127.0.0.1`; anything else throws when the reporter is created).

```js
import { createReporter } from "@foldspace_npm/agentic-ui/reporter";

const reporter = createReporter({ endpoint: "https://collect.example.com/flow-events", apiKey: "YOUR_PUBLIC_KEY" });
// reporter.flush() sends what is waiting now; reporter.stop() sends it and stops listening.
reporter.stop();
```

Two ways to say who is sending, both optional:

- **`apiKey`** (prefer it) goes in the body, never in the URL. Batches go with `sendBeacon` (or `fetch` with `keepalive` when the browser has none or refuses) as `text/plain`, so there is no CORS preflight and the last batch still goes when the page closes.
- **`headers`** go on the request. A beacon can't carry headers, so with any, every batch goes with `fetch` and `keepalive`. On another origin the browser then sends a CORS preflight that your endpoint must answer, and a batch sent while the page is closing can be lost.

Either one is readable by anyone who opens the page: use a key that can only write events, never a secret.
