// What the pages do: the live components in their frames, the toolbar, the code tabs, copy, search, light and dark.
const root = document.documentElement;
const all = (selector, from = document) => [...from.querySelectorAll(selector)];

// ---------------------------------------------------------------- the live components

/** The views this page has: a canvas has no "phone". A page without the bar takes any, for its links. */
const VIEWS = all("[data-set=at]").map((b) => b.dataset.value);
if (!VIEWS.length) VIEWS.push("agent", "phone", "component");
const asked = new URLSearchParams(location.search).get("view");
const themes = all("[data-theme]");
const saved = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const save = (key, value) => { try { localStorage.setItem(key, value); } catch { /* no storage: for this page only */ } };
/**
 * How the examples look. Where they are (`at`) and their state are the bar's, on a component's page, and `at` is in the address
 * too. Light or dark and the theme are the header's: for every page, and remembered.
 */
const view = {
  at: VIEWS.includes(asked) ? asked : "agent", state: "ready", mode: root.dataset.mode,
  color: themes.find((b) => b.dataset.theme === saved("theme"))?.dataset.theme ?? "",
};
/** The frames that can draw. */
const frames = new Set();
/** The visitor's own screen is a phone: a canvas has no room there. It is drawn alone, and says that it needs a computer. */
const small = matchMedia("(max-width: 640px)");

const noRoom = (stage) => small.matches && !!stage.querySelector(".panel");

const atOf = (stage) => {
  const at = stage ? view.at : "component";
  return at === "agent" && noRoom(stage) ? "component" : at;
};

function show(frame) {
  const at = atOf(frame.closest(".stage")), card = frame.closest(".small");
  frame.contentWindow.postMessage({
    view: { ...view, at: at === "agent" && frame.closest(".panel") ? "beside" : at }, ...(card ? { open: isOpen(frame) } : {}),
  }, location.origin);
  if (!card) called(frame);
}

/** Puts an example where its view has it: a canvas is in the panel beside the chat, everything else in the chat. */
function place(stage) {
  const at = (stage.dataset.at = atOf(stage)), panel = stage.querySelector(".panel"), live = stage.querySelector(".live");
  if (at !== "agent") full(stage, false);
  const slot = stage.querySelector(panel && at === "agent" ? ".panel .slot" : ".agent .slot");
  if (live.parentElement === slot) return;
  const frame = live.querySelector("iframe");
  if (frame) {
    frames.delete(frame); // in another place it loads again
    frame.style.height = "";
  }
  slot.append(live);
}

const isOpen = (el) => el.closest(".duo").classList.contains("open");

/** A canvas: "open" (from its card), "close" (from its own header) or "whole". Closed it is only out of sight, so what the user changed is kept. */
function canvas(duo, what) {
  const whole = duo.querySelector("[data-canvas=whole]"), frame = duo.querySelector(".small iframe"), button = duo.querySelector(".mini button");
  if (what === "whole") return void whole.setAttribute("aria-pressed", String(duo.classList.toggle("whole")));
  const open = what === "open";
  if (open === isOpen(duo)) return;
  duo.classList.toggle("open", open);
  duo.classList.remove("whole");
  whole.setAttribute("aria-pressed", "false");
  // The focus goes back to the card, and stays on it unless the canvas is over the chat.
  if (!open) (frame ?? button).focus();
  else if (!(frame ?? button).getClientRects().length) duo.querySelector("[data-canvas=close]").focus();
  if (frame) frame.contentWindow.postMessage({ open, focus: !open }, location.origin);
  else {
    button.textContent = open ? "Opened" : "Open";
    button.setAttribute("aria-label", `${button.textContent} ${button.dataset.title}`);
    button.setAttribute("aria-disabled", String(open));
    duo.querySelector(".mini small").textContent = open ? "Open beside the chat" : "Closed. Your changes are kept.";
  }
  knows(duo);
}

// ---------------------------------------------------------------- the agent's width, and full screen

const NARROW = 360, USUAL = 460;

/** The widest an agent can be: a canvas beside it keeps 360 and the 12 px between them; alone, its edge stays on the stage. */
function widest(stage) {
  const room = stage.clientWidth, side = parseFloat(getComputedStyle(stage).paddingLeft);
  return beside(stage) ? room - 2 * side - (stage.classList.contains("full") ? 0 : 12) - NARROW : room - 2 * Math.max(side, 24);
}
const beside = (stage) => !!stage.querySelector(".open .panel")?.getClientRects().length;

/** Sets an agent's width, or only says it when there is none to set. */
function widen(grip, to) {
  const stage = grip.closest(".stage"), agent = grip.parentElement;
  const most = Math.max(NARROW, Math.floor(widest(stage)));
  if (to !== undefined) stage.style.setProperty("--a", `${Math.round(Math.min(Math.max(to, NARROW), most))}px`);
  const now = Math.round(agent.getBoundingClientRect().width), text = `${now} px`;
  for (const [k, v] of [["valuemax", Math.max(most, now)], ["valuenow", now], ["valuetext", text]]) grip.setAttribute(`aria-${k}`, v);
  grip.firstElementChild.textContent = text;
}

for (const grip of all(".grip")) {
  const stage = grip.closest(".stage"), said = grip.firstElementChild;
  /** Where the drag began: the pointer, the width, and how much wider a pixel to the right makes it. */
  let from;
  // With a canvas its edge is the left one. In the middle of the stage both sides move, so the edge stays under the pointer.
  const turn = () => (stage.querySelector(".panel") ? -1 : 1);
  const stop = () => {
    from = undefined;
    said.hidden = true;
    root.classList.remove("dragging");
  };
  grip.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    grip.setPointerCapture(e.pointerId);
    from = { x: e.clientX, width: grip.parentElement.getBoundingClientRect().width, by: turn() * (beside(stage) ? 1 : 2) };
    root.classList.add("dragging"); // the frames leave the pointer alone, and no text is selected
    widen(grip);
    said.hidden = false;
  });
  grip.addEventListener("pointermove", (e) => { if (from) widen(grip, from.width + (e.clientX - from.x) * from.by); });
  grip.addEventListener("lostpointercapture", stop);
  grip.addEventListener("dblclick", () => widen(grip, USUAL));
  grip.addEventListener("focus", () => {
    widen(grip);
    if (!from) said.hidden = !grip.matches(":focus-visible");
  });
  grip.addEventListener("blur", () => { said.hidden = true; });
  grip.addEventListener("keydown", (e) => {
    const now = grip.parentElement.getBoundingClientRect().width;
    const to = { ArrowRight: now + 10 * turn(), ArrowLeft: now - 10 * turn(), Home: NARROW, End: Infinity }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    said.hidden = false;
    widen(grip, to);
  });
}

/**
 * The agent over the whole window, or back on the page. The stage itself grows, so nothing in it moves and the component keeps
 * what the user typed. Everything else on the page is out of reach, and keeps its place.
 */
function full(stage, on) {
  if (stage.classList.contains("full") === on) return;
  const demo = stage.parentElement, button = stage.querySelector("[data-full]");
  if (on) demo.style.paddingTop = `${stage.offsetHeight}px`;
  else demo.style.paddingTop = "";
  stage.classList.toggle("full", on);
  root.classList.toggle("covered", on);
  button.setAttribute("aria-pressed", String(on));
  for (let el = stage; el !== document.body; el = el.parentElement) {
    for (const other of el.parentElement.children) if (other !== el) other.inert = on;
  }
  // With the canvas over the chat, the button is out of sight: the canvas has one that is there.
  [button, ...all(".panel button", stage)].find((b) => b.getClientRects().length)?.focus();
}
const leave = () => { for (const stage of all(".stage.full")) full(stage, false); };
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !e.defaultPrevented) leave(); });

// ---------------------------------------------------------------- what the examples say

/** Frame → the sentence its component last gave the agent. */
const sentences = new WeakMap();

/** Under an example in the agent: that sentence, as it changes. Of a closed canvas it is its card's: that is what the user sees. */
function knows(el) {
  const demo = el.closest(".demo"), line = demo?.querySelector(".knows span");
  if (!line) return;
  const closed = demo.querySelector(".duo:not(.open)") && atOf(demo.querySelector(".stage")) === "agent";
  const text = sentences.get(demo.querySelector(`${closed ? ".small" : ".live"} iframe`));
  if (text !== undefined) line.textContent = text;
}

/** Under an example: what the app's callback got, or what to press to see it. */
function called(frame, name, detail) {
  const box = frame.closest(".demo")?.querySelector(".got");
  if (!box) return;
  const [line, code] = box.children, ask = noRoom(frame.closest(".stage")) ? "" : line.dataset.try; // no room: nothing to press
  box.hidden = !name && !ask;
  line.textContent = !name ? ask : detail === undefined ? `Your app gets ${name}, with nothing in it.` : `Your app gets ${name} with:`;
  code.hidden = detail === undefined;
  code.textContent = detail === undefined ? "" : JSON.stringify(detail, null, 2);
}

addEventListener("message", (e) => {
  if (e.origin !== location.origin) return;
  const frame = all("iframe").find((f) => f.contentWindow === e.source);
  if (!frame) return;
  if (e.data.ready) {
    frames.add(frame);
    show(frame);
  } else if (e.data.height) {
    if (!frame.closest(".panel")) frame.style.height = `${e.data.height}px`; // a panel has its own height
    const room = frame.closest(".room"); // a tab stop only where there is something to scroll
    if (room && room.scrollHeight > room.clientHeight) room.tabIndex = 0;
    else room?.removeAttribute("tabindex");
  }
  else if (e.data.escape) leave();
  else if (e.data.open) canvas(frame.closest(".duo"), "open");
  else if (e.data.screen) {
    sentences.set(frame, e.data.screen);
    knows(frame);
  }
  else if (e.data.called) called(frame, e.data.called, e.data.detail);
});

function look() {
  for (const stage of all(".stage")) {
    place(stage);
    stage.dataset.mode = view.mode;
    stage.style.setProperty("--brand", view.color || null);
  }
  for (const line of all(".knows")) line.hidden = view.at !== "agent";
  const width = document.querySelector(".width");
  if (width) width.hidden = view.at !== "component";
  root.style.setProperty("--theme", view.color || null);
  for (const b of themes) b.setAttribute("aria-pressed", String(b.dataset.theme === view.color));
  for (const b of all("[data-set]")) b.setAttribute("aria-pressed", String(view[b.dataset.set] === b.dataset.value));
  for (const frame of frames) show(frame);
}

/** The chosen view in the address, and in every link to another page of the site. */
function keepView() {
  const here = new URL(location.href);
  here.searchParams.set("view", view.at);
  history.replaceState(null, "", here);
  addressLinks();
}
function addressLinks() {
  for (const a of all("a[href]")) {
    const to = new URL(a.href);
    if (to.origin !== location.origin || a.getAttribute("href").startsWith("#")) continue;
    to.searchParams.set("view", view.at);
    a.href = to.href;
  }
}

for (const stage of all(".stage")) place(stage); // before the frames load

for (const place of all(".live, .small[data-component]")) {
  const { component, example, title } = place.dataset;
  const address = new URL("frame.html", import.meta.url);
  address.search = new URLSearchParams({ component, example, ...(place.classList.contains("small") ? { card: 1 } : {}) });
  place.append(Object.assign(document.createElement("iframe"), { title, loading: "lazy", src: address.href }));
}

// ---------------------------------------------------------------- the code

/** Copy button → the timer that takes "Copied" away again. */
const said = new WeakMap();

/** The code a Copy button is for: the tab that is open, or its block's only one. */
async function copy(button) {
  const code = button.closest("[data-code]").querySelector(":scope > pre:not([hidden])");
  let done = "Copied";
  try { await navigator.clipboard.writeText(code.textContent); } catch {
    getSelection().selectAllChildren(code); // no access to the clipboard: one key away
    done = "Selected";
  }
  button.textContent = done;
  clearTimeout(said.get(button));
  said.set(button, setTimeout(() => { button.textContent = "Copy"; }, 1500));
}

function open(tab) {
  for (const t of all("[role=tab]", tab.parentElement)) {
    const on = t === tab;
    t.setAttribute("aria-selected", String(on));
    t.tabIndex = on ? 0 : -1;
    document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
  }
  tab.focus();
}

document.addEventListener("keydown", (e) => {
  const tab = e.target.closest?.("[role=tab]");
  if (!tab) return;
  const tabs = all("[role=tab]", tab.parentElement), at = tabs.indexOf(tab);
  const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: -1 }[e.key];
  if (to === undefined) return;
  e.preventDefault();
  open(tabs.at(to % tabs.length));
});

// ---------------------------------------------------------------- clicks, search, light and dark

const mode = document.getElementById("site-mode");
function drawMode() {
  const other = root.dataset.mode === "dark" ? "Light" : "Dark";
  mode.textContent = other;
  mode.setAttribute("aria-label", `${other} mode`);
}

document.addEventListener("click", (e) => {
  const button = e.target.closest?.("button");
  if (!button) return;
  if (button.dataset.set) {
    view[button.dataset.set] = button.dataset.value;
    if (button.dataset.set === "at") keepView();
    look();
  } else if (button.dataset.theme !== undefined) {
    view.color = button.dataset.theme;
    save("theme", view.color);
    button.parentElement.hidePopover();
    look();
  } else if (button.dataset.full !== undefined) {
    const stage = button.closest(".stage");
    full(stage, !stage.classList.contains("full"));
  } else if (button.dataset.canvas) {
    canvas(button.closest(".duo"), button.dataset.canvas);
  } else if (button.role === "tab" || button.getAttribute("role") === "tab") open(button);
  else if (button.classList.contains("copy")) copy(button);
  else if (button === mode) {
    root.dataset.mode = view.mode = root.dataset.mode === "dark" ? "light" : "dark";
    save("mode", view.mode);
    drawMode();
    look();
  }
});

document.querySelector(".width input")?.addEventListener("input", ({ target: t }) => {
  const full = t.value === t.max;
  t.nextElementSibling.textContent = full ? "Full" : `${t.value} px`;
  t.setAttribute("aria-valuetext", t.nextElementSibling.textContent);
  for (const stage of all(".stage")) stage.style.setProperty("--w", full ? "100%" : `${t.value}px`);
});
small.addEventListener("change", look);

document.getElementById("site-search").addEventListener("input", (e) => {
  const words = e.target.value.trim().toLowerCase();
  for (const group of all("nav [data-group]")) {
    for (const item of all("li", group)) item.hidden = !item.textContent.toLowerCase().includes(words);
    group.hidden = !group.querySelector("li:not([hidden])");
  }
});

const menu = document.getElementById("site-theme");
menu.addEventListener("beforetoggle", () => { // under its button
  const at = document.querySelector(".theme").getBoundingClientRect();
  menu.style.top = `${at.bottom + 6}px`;
  menu.style.right = `${root.clientWidth - at.right}px`;
});

drawMode();
if (asked === view.at) addressLinks();
look();
