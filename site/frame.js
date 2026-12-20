// Draws one example of one component (?component=confirm&example=add-seats) and talks to the page around it (site.js):
//   to the page    { ready: true } once, then { height } whenever it changes, { called, detail } when a callback is called, and
//                  { screen } with what the component tells the agent, when that changes, { escape: true } for an Escape the
//                  component had no use for (the page may be in full screen), { open: true } from a canvas's small card
//   from the page  { view: { mode, state, color, at } }: draws the example again, from the start, in that view. `at` is
//                  "component" (alone), "agent" (in the chat), "beside" (a canvas, next to the chat) or "phone" (a card)
//                  { open, focus }, to a canvas's small card (&card=1 in the address): whether the canvas is open
const query = new URLSearchParams(location.search);
const id = query.get("component") ?? "";
const root = document.getElementById("root");
const tell = (message) => parent.postMessage(message, location.origin);

const STATES = {
  loading: () => "loading",
  empty: () => ({ kind: "empty", title: "Nothing here yet", text: "It shows up here as soon as there is data." }),
  error: () => ({ kind: "error", text: "The server didn't answer.", retry: () => tell({ called: "onRetry" }) }),
};

const [library, component] = await Promise.all([
  import("./lib/agentic-ui.mjs"),
  fetch(`data/${encodeURIComponent(id)}.json`).then((res) => res.json()),
]);
const { props, returns = {} } = component.examples.find((e) => e.id === query.get("example"));
/** What the app answers, in an example about that. */
const answer = {
  onSubmit: (detail) => {
    if (!returns.fails) return (detail?.retry && returns.retry) || returns.submit;
    const failed = returns.fails.filter((row) => detail.selected.includes(row.id)), total = detail.selected.length;
    return detail.retry || !failed.length ? { status: "done" } : { status: "partial", done: total - failed.length, total, failed };
  },
  onCheck: () => returns.check,
};

/** What the example's code does, with the page in place of the console. Cancelable: the link or the step stays closed here. */
const callbacks = Object.fromEntries(component.events.map(({ callback, cancelable }) => [callback, (detail) => {
  tell({ called: callback, detail: detail === undefined ? undefined : JSON.parse(JSON.stringify(detail)) });
  return cancelable ? false : answer[callback]?.(detail);
}]));

/** The callbacks that give something back. There is no server here: a file counts up for a moment, and nothing leaves the page. */
const answers = {
  onUpload: (file, { progress, signal }) => new Promise((done, stopped) => {
    let part = 0;
    const tick = setInterval(() => {
      progress((part += 0.08));
      if (part < 1) return;
      clearInterval(tick);
      done({ id: `file_${crypto.randomUUID().slice(0, 8)}` });
    }, 90);
    signal.addEventListener("abort", () => { clearInterval(tick); stopped(signal.reason); });
  }),
};
for (const { name } of component.callbacks ?? []) if (answers[name]) callbacks[name] = answers[name];

/** A canvas beside the agent is drawn in full, also where the panel is narrow. */
const FULL = { size: "full" };
/** This frame is the small box for the chat, the canvas's .Card. It is there whatever state the canvas is in. */
const CARD = query.has("card");

let open = true;
let handle;
let drawn = 0;
function draw({ mode = "light", state = "ready", color = "", at = "component" } = {}) {
  if (CARD) state = "ready";
  handle?.destroy();
  const html = document.documentElement;
  html.lang = props.locale ?? "en-US";
  html.style.colorScheme = mode;
  html.dataset.at = at;
  if (at === "phone") html.setAttribute("data-aui-pointer", "coarse"); // a finger: the library's bigger targets
  else html.removeAttribute("data-aui-pointer");
  const el = document.createElement("div");
  root.replaceChildren(el);
  const C = library[component.name];
  handle = (CARD ? C.Card : C).mount(el, {
    ...props, ...callbacks, ...(CARD ? { open, onOpen: () => tell({ open: true }) } : {}), onScreenChange: (screen) => tell({ screen: screen.text }), ...(at === "beside" ? FULL : {}),
    theme: { ...props.theme, mode, ...(color ? { primary: color } : {}) },
    ...(STATES[state] ? { state: STATES[state]() } : {}),
  });
  tell({ screen: handle.screen().text });
  html.dataset.drawn = String(++drawn);
}

// As high as everything in it, a menu that opens over the edge included: it changes the body's scroll height, not its size.
let last = 0;
function measure() {
  const height = Math.ceil(Math.max(root.getBoundingClientRect().height, document.body.scrollHeight));
  if (height !== last) tell({ height: (last = height) });
}
const size = new ResizeObserver(measure);
let again;
// A new width makes the component draw itself again from its own ResizeObserver, and one around it that watches at that moment is
// a "ResizeObserver loop" error in every browser. This runs right after that drawing, before the browser looks at the sizes again:
// stop watching, measure, and watch again later. Not with requestAnimationFrame: Safari pauses it in a frame that is out of sight.
new MutationObserver(() => {
  size.disconnect();
  measure();
  clearTimeout(again);
  again = setTimeout(() => size.observe(root));
}).observe(root, { subtree: true, childList: true, attributes: true, characterData: true });

// The links lead into an app that isn't here.
document.addEventListener("click", (e) => { if (e.target.closest?.("a[href]")) e.preventDefault(); });

document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !e.defaultPrevented && !e.isComposing) tell({ escape: true }); });

addEventListener("message", (e) => { 
  if (e.source !== parent || e.origin !== location.origin) return;
  if (typeof e.data?.open === "boolean") {
    open = e.data.open;
    handle?.update({ open });
    if (e.data.focus) root.querySelector("button")?.focus();
  }
  if (e.data?.view) draw(e.data.view);
});
// Drawn once the page has its styles: a component measures itself, and before that it measures nothing.
const start = () => (parent === window ? draw() : tell({ ready: true }));
if (document.readyState === "complete") start();
else addEventListener("load", start, { once: true });
