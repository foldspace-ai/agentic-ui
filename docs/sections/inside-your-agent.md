Your agent calls a tool; your app shows a component with the tool call's data and gives the agent back what the user did. Any agent framework works: the library only needs the data and your callbacks.

```js
import { Confirm } from "@foldspace_npm/agentic-ui";

/** Shows the card for one tool call. Resolves with the tool's result, for your agent. */
function askUser(el, input) {
  return new Promise((resolve) => {
    Confirm.mount(el, {
      data: input, // the tool call's input
      onSubmit: (result) => resolve(result), // { confirmed: true }
      onCancel: () => resolve({ confirmed: false }),
    });
  });
}

const el = document.body.appendChild(document.createElement("div"));
askUser(el, { title: "Add 5 seats", summary: "Your plan goes from 20 to 25 seats today." })
  .then((result) => console.log("tool result:", result));
```

1. **Pass `data` from the tool call.** Give your model the component's JSON Schema (`components.json`, `data`) as the tool's input, and `validate(name, data)` to check what it sent. While the input is still streaming, pass `state: "loading"`.
2. **Return what the user did.** Each component lists its callbacks, what they mean and what to pass on under "Inside your agent" (as data: `def.reports`). An input card (`def.kind` is `"input"`) has an answer to wait for; a read-only card doesn't, so let the agent go on. A Promise from `onSubmit` keeps the card busy until your own work is done.
3. **In a saved chat, show the answer, not live buttons.** Save what the user answered, and pass it back to Confirm as `answer`. The card shows the line it showed then: no buttons, no callback, no event.

```js
import { Confirm } from "@foldspace_npm/agentic-ui";

const saved = localStorage.getItem("add-5-seats"); // your own storage, one entry per tool call
const save = (answer) => localStorage.setItem("add-5-seats", JSON.stringify(answer));

Confirm.mount(document.body.appendChild(document.createElement("div")), {
  data: { title: "Add 5 seats", summary: "Your plan goes from 20 to 25 seats today.", done: { title: "5 seats added" } },
  answer: saved ? JSON.parse(saved) : undefined, // after a reload: { confirmed: true }
  onSubmit: (result) => save(result), // { confirmed: true }
  onCancel: () => save({ confirmed: false }),
});
```

4. **On a canvas, pass edits both ways.** Send the new data from `onDataChange` to the agent; call `update({ data })` with the agent's edit, after putting back the paths it doesn't own (`def.owners`):

```js
import { OnboardingCanvas } from "@foldspace_npm/agentic-ui";

/** Shows the guide. Returns the function to call with your agent's edit: its version of the whole data. */
function openGuide(el, data, tellAgent) {
  const guide = OnboardingCanvas.mount(el, {
    data,
    onDataChange: (change) => {
      data = change.data; // the user marked a step done
      guide.update({ data });
      tellAgent(data); // e.g. with the user's next message, or as your framework's shared state
    },
  });
  return (edit) => {
    // steps[].done is the user's (def.owners): each step keeps the one it had.
    const done = new Map(data.steps.map((step) => [step.id, step.done]));
    data = { ...edit, steps: edit.steps.map((step) => ({ ...step, done: done.get(step.id) ?? false })) };
    guide.update({ data });
  };
}

const panel = document.body.appendChild(document.createElement("div"));
const steps = [
  { id: "invite", title: "Invite your team", detail: "Add teammates by email.", done: false },
  { id: "project", title: "Create a project", detail: "Pick a template or start blank.", done: false },
];
const applyEdit = openGuide(panel, { title: "Set up your workspace", steps, current: "invite" }, (data) => console.log("tell the agent:", data));
applyEdit({ title: "Set up your workspace", steps: [...steps].reverse(), current: "project" }); // your agent's edit tool
```

5. **Tell the agent what is on the screen.** `onScreenChange` (the DOM event `aui-screen-change`) fires when the user picks, types, filters, opens or answers; `handle.screen()` gives the same at any time. `text` is a plain sentence your agent can use as it is. A password or a field marked `sensitive: true` is never in it.

```js
import { Picker } from "@foldspace_npm/agentic-ui";

const picker = Picker.mount(document.body.appendChild(document.createElement("div")), {
  data: { title: "Pick a time", options: [{ id: "tue-10", label: "Tuesday, 10:00" }, { id: "wed-9", label: "Wednesday, 9:00" }] },
  onScreenChange: (screen) => console.log("tell the agent:", screen.text), // with the user's next message, for example
});
console.log(picker.screen()); // { component: "Picker", phase: "ready", text: "…" }
```

6. **Say what really happened.** What `onSubmit` returns is what the card says. Nothing, or `{ url }`: done. `{ status: "partial", done, total, failed }`: some of it, with the rows that failed and a button to try only those again. `{ status: "failed", fields }`: a message on each field. `{ status: "unknown" }`, or an error named `TimeoutError`: it was sent and no answer came, so the card offers no second try, only "Check for me" when you pass `onCheck`.

```js
import { Confirm } from "@foldspace_npm/agentic-ui";

Confirm.mount(document.body.appendChild(document.createElement("div")), {
  data: { title: "Charge the card", summary: "$90 for 5 more seats." },
  onSubmit: () => fetch("/api/charge", { method: "POST", signal: AbortSignal.timeout(10000) }) // takes longer: a TimeoutError
    .then((answer) => (answer.ok ? { status: "done" } : { status: "failed", message: "The bank declined the card." })),
  onCheck: () => fetch("/api/charge/last").then((answer) => ({ status: answer.ok ? "done" : "failed" })),
});
```

**With an agent framework**, start from its page: both directions, with code that runs. The pages are in this package, next to this file (and on GitHub: https://github.com/foldspace-ai/agentic-ui/tree/main/docs/agents):

{{agents}}

**Where a stylesheet can't load** (a sandboxed iframe, a single-file app), import from `@foldspace_npm/agentic-ui/inline` instead, or, without a bundler, the one file `agentic-ui-inline.mjs` (its path and hash are under Import rules): the same exports, and a component adds the library's stylesheet to its document or shadow root when it mounts, once. Under a CSP that needs a nonce, pass it to `mount`: `Confirm.mount(el, { data, nonce })`. Mount into an element that is already in its shadow root, or the styles go to the document. Everywhere else, use the CSS file: the browser caches it, and the styles are there before the script.
