// startTesting(): an AI agent (or a script) tests the components of a page by what they are, not by selectors. snapshot() says
// which components show, their state and the names of their controls; act() presses or fills in one, on the real element and
// only when a person could: not when it is hidden, disabled or covered. Nothing is on the page before startTesting() runs.
import { CONTROL, KIND, type ControlKind } from "../core/control.ts";
import { mountedAt, type Mounted } from "../core/mounted.ts";
import type { ScreenState } from "../core/types.ts";

export interface TestingOptions {
  /**
   * What sends or changes something (kind "commit": Submit, Confirm, Save) is refused, so a test can't change real data by
   * accident. "always": act() presses it. Use it where the page's onSubmit is a stub or a test account.
   */
  allowSubmit?: "always";
}

/** One button, link or field. */
export interface TestControl {
  /** Its `data-fs-control`: what act() takes. */
  name: string;
  /** input: changes only what is on the screen. commit: sends or changes something. leave: goes to another page. */
  kind: ControlKind;
  /** Its words on the screen. */
  label: string;
  /** What it holds: a text, or true and false for a checkbox, an option and a switch. "(hidden)" for a password or a sensitive field. */
  value?: string | boolean;
  /** Of a select: the values it takes. At most 50. */
  options?: string[];
  /** Why it can't be used now. */
  blocked?: "hidden" | "disabled";
  /** What the component says is wrong with it. */
  problem?: string;
}

/** One component on the page: what `screen()` says, and its controls. */
export interface TestCard extends ScreenState {
  /** What act() takes: its testId, else its title in lower case ("new-deal"), else the component's name. A second one gets "-2". */
  ref: string;
  /** At most 200. */
  controls: TestControl[];
  /** How many more there are. act() takes those too. */
  moreControls?: number;
}

export interface TestSnapshot {
  /** The whole page in a few lines, to read. */
  text: string;
  cards: TestCard[];
}

export interface TestResult {
  /** false: it was refused, or the component says that something is wrong. */
  ok: boolean;
  /** What happened, or why not. */
  text: string;
  /** The component after it. Not there when it left the page. */
  card?: TestCard;
}

export interface TestingApi {
  /** Every component on the page, in open shadow roots too. Not in frames: call startTesting() in the frame. */
  snapshot(): TestSnapshot;
  /**
   * Presses a control, or gives it a value: a text or a number for a field, one of the options for a select, true or false for a
   * checkbox or a switch. It waits until the component is done with it (at most 10 seconds).
   */
  act(ref: string, control: string, value?: string | number | boolean): Promise<TestResult>;
}

declare global {
  interface Window {
    /** After startTesting(). */
    agenticUiTesting?: TestingApi;
  }
}

const MAX_CONTROLS = 200, MAX_OPTIONS = 50, MAX_TEXT = 200, BUSY_MS = 10_000;
/** A press on a receipt's link this soon after the answer counts as the end of a double-click (core/settle.ts). */
const DOUBLE_CLICK_MS = 500;
/** What just came may still be fading in. */
const FADE_MS = 400;
const HIDDEN = "(hidden)";

type Control = HTMLElement & Partial<Pick<HTMLInputElement, "checked" | "readOnly" | "type" | "value" | "labels">>;
interface Found { root: HTMLElement; is: Mounted; ref: string }

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms)); // not a frame: a tab in the background has none
const short = (s: string | null | undefined): string => {
  const text = (s ?? "").replace(/\s+/g, " ").trim();
  return text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}\u2026` : text;
};
const nameOf = (el: Element) => el.getAttribute(CONTROL)!;
const list = (names: string[], max = 30) => `${names.slice(0, max).join(", ")}${names.length > max ? `, and ${names.length - max} more` : ""}`;

/** The components in `node`, also inside open shadow roots, in the order of the page. */
function* roots(node: ParentNode): Generator<HTMLElement> {
  for (const el of node.querySelectorAll<HTMLElement>("*")) {
    if (mountedAt(el)) yield el;
    if (el.shadowRoot) yield* roots(el.shadowRoot);
  }
}

const refs = new WeakMap<Element, { from: string; ref: string }>();
/** A name for each, the same as long as it is on the page. */
function cards(): Found[] {
  const all = [...roots(document)].map((root) => {
    const is = mountedAt(root)!, id = is.testId(), title = is.title();
    const from = id || (typeof title === "string" && title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 40).replace(/-$/, "")) || is.screen().component.toLowerCase();
    const known = refs.get(root);
    // A title can change (the user edits an article): the name an agent has keeps working. Not when the app gives it an id.
    return { root, is, from, ref: known && (!id || known.from === id) ? known.ref : undefined };
  });
  // The app's own ids first: a title that reads the same makes way.
  const ids = new Set(all.map((c) => c.is.testId()).filter(Boolean));
  for (const c of all) if (c.ref && !c.is.testId() && ids.has(c.ref)) c.ref = undefined;
  const used = new Set([...all.map((c) => c.ref), ...ids].filter(Boolean));
  for (const c of all) {
    const id = c.is.testId();
    if (id && !c.ref && ids.delete(id) && !all.some((o) => o.ref === id)) refs.set(c.root, { from: id, ref: c.ref = id });
  }
  return all.map(({ root, is, from, ref }) => {
    if (!ref) {
      ref = from;
      for (let n = 2; used.has(ref); n++) ref = `${from}-${n}`;
      used.add(ref);
      refs.set(root, { from, ref });
    }
    return { root, is, ref };
  });
}

const controlsOf = (root: Element) => [...root.querySelectorAll<Control>(`[${CONTROL}]`)];
const isTick = (el: Control) => el.type === "checkbox" || el.type === "radio";
const isSwitch = (el: Element) => el.getAttribute("role") === "switch" || el.hasAttribute("aria-pressed");
const isText = (el: Control) => el.isContentEditable || (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && !isTick(el) && el.type !== "file");
/** What the user sees of it: a checkbox can be drawn by its label. */
const seenOf = (el: Control): HTMLElement => (isTick(el) && el.labels?.[0]) || el;

function shows(el: HTMLElement): boolean {
  if (!el.getClientRects().length) return false;
  for (let at: Element | null = el; at; at = at.parentElement ?? (at.getRootNode() as Partial<ShadowRoot>).host ?? null) if (at.getAttribute("aria-hidden") === "true" || getComputedStyle(at).opacity === "0") return false;
  return getComputedStyle(el).visibility === "visible";
}
const isOff = (el: Element) => el.matches(":disabled, [aria-disabled=true], [aria-busy=true]") || !!el.closest("[inert]");
const blockedBy = (el: Control): TestControl["blocked"] => (!shows(seenOf(el)) ? "hidden" : isOff(el) ? "disabled" : undefined);

const byIds = (el: Element, attr: string) => (el.getAttribute(attr) ?? "").split(/\s+/).filter(Boolean).map((id) => (el.getRootNode() as Document | ShadowRoot).getElementById(id)).filter((x) => !!x);
/** Its words. Never its value: that may be secret. */
function labelOf(el: Control): string {
  if (el.matches(".aui-formfield[data-sensitive] .aui-drop__file button")) return HIDDEN; // it has the file's name
  const row = el.querySelector(".aui-formrow__name"); // a field of a form in a chat, folded to one line
  return short(byIds(el, "aria-labelledby").map((x) => x.textContent).join(" ") || el.getAttribute("aria-label") || row?.textContent || el.labels?.[0]?.textContent
    || (isText(el) ? el.getAttribute("placeholder") : el.getAttribute("role") === "gridcell" ? "" : el.textContent));
}
function valueOf(el: Control): string | boolean | undefined {
  if (el.type === "file") return undefined;
  if (isTick(el)) return !!el.checked;
  if (isSwitch(el)) return (el.getAttribute("aria-checked") ?? el.getAttribute("aria-pressed")) === "true";
  if (el.isContentEditable) return short(el.innerText);
  if (isText(el)) return short(el.value);
  const shown = el.querySelector(".aui-formrow__value") ?? (el.getAttribute("role") === "gridcell" ? el.querySelector(".aui-table-canvas__value") : null);
  return shown ? short(shown.textContent) : undefined;
}
const problemOf = (el: Element): string | undefined => (el.getAttribute("aria-invalid") !== "true" ? undefined
  : short(byIds(el, "aria-describedby").filter((x) => x.matches(".aui-field__error, [role=alert], .aui-table-canvas__tip, .aui-code__problem")).map((x) => x.textContent).join(" ") || el.getAttribute("title")) || "not valid");

/** acted: the control that act() used is in the list, also when it comes after the first 200. */
function describe({ root, is, ref }: Found, acted?: string): TestCard {
  const secret = is.secrets(), all = controlsOf(root), listed = all.filter((el, i) => i < MAX_CONTROLS || nameOf(el) === acted);
  const controls = listed.map((el): TestControl => {
    const value = valueOf(el), blocked = blockedBy(el), hide = secret(el), problem = problemOf(el);
    return {
      name: nameOf(el), kind: el.getAttribute(KIND) as ControlKind, label: labelOf(el),
      ...(value !== undefined && { value: hide && value !== "" ? HIDDEN : value }),
      ...(el instanceof HTMLSelectElement && { options: [...el.options].filter((o) => o.value).slice(0, MAX_OPTIONS).map((o) => o.value) }),
      ...(blocked && { blocked }), ...(problem && { problem: hide ? "not valid" : problem }),
    };
  });
  return { ref, ...is.screen(), controls, ...(all.length > listed.length && { moreControls: all.length - listed.length }) };
}

const line = (c: TestCard): string => {
  const usable = c.controls.filter((x) => x.blocked !== "hidden").map((x) => x.name + (x.blocked ? " (disabled)" : ""));
  return `${c.ref} (${c.component}, ${c.phase}): ${c.text}${usable.length ? ` Controls: ${list(usable)}.` : ""}`;
};

/** The element drawn on top at a point, also inside open shadow roots. */
function topAt(x: number, y: number): Element | null {
  let hit = document.elementFromPoint(x, y);
  for (let inner = hit?.shadowRoot?.elementFromPoint(x, y); hit && inner && inner !== hit; inner = hit.shadowRoot?.elementFromPoint(x, y)) hit = inner;
  return hit;
}

/** Why a person couldn't press it, or null. */
function refusal(el: Control): string | null {
  const blocked = blockedBy(el);
  if (blocked) return `is ${blocked}`;
  const seen = seenOf(el);
  let hit: Element | null = null;
  // In a table that scrolls sideways, "nearest" can leave it under the column that stays.
  for (const inline of ["nearest", "center", "end"] as const) {
    seen.scrollIntoView({ block: "center", inline, behavior: "instant" });
    const box = seen.getClientRects()[0]!;
    hit = topAt(box.left + box.width / 2, box.top + box.height / 2);
    if (hit && (hit === el || seen.contains(hit) || (hit.closest("label") as HTMLLabelElement | null)?.control === el)) return null;
  }
  if (!hit) return "is outside the screen";
  return `is covered by <${hit.tagName.toLowerCase()}${hit.id ? ` id="${hit.id}"` : hit.className && typeof hit.className === "string" ? ` class="${hit.className}"` : ""}>`;
}

function press(el: HTMLElement, times = 1): void {
  const at = { bubbles: true, cancelable: true, composed: true, view: window };
  for (let i = 0; i < times; i++) {
    el.dispatchEvent(new PointerEvent("pointerdown", at));
    // The page can keep the focus where it is (a toolbar over a text).
    if (el.dispatchEvent(new MouseEvent("mousedown", at))) el.focus({ preventScroll: true });
    el.dispatchEvent(new PointerEvent("pointerup", at));
    el.dispatchEvent(new MouseEvent("mouseup", at));
    el.click();
  }
  if (times > 1) el.dispatchEvent(new MouseEvent("dblclick", at));
}

/** Gives a field its value as if it was typed. Returns why it can't, or null. */
function fill(el: Control, value: string): string | null {
  if (el.readOnly) return "can't be changed now";
  el.focus({ preventScroll: true });
  if (el.isContentEditable) {
    getSelection()!.selectAllChildren(el);
    document.execCommand(value ? "insertText" : "delete", false, value);
    return null;
  }
  if (el instanceof HTMLSelectElement) {
    const options = [...el.options].filter((o) => !o.disabled), to = options.find((o) => o.value === value) ?? options.find((o) => o.label === value);
    if (!to) return `takes one of: ${list(options.filter((o) => o.value).map((o) => o.value))}`;
    value = to.value;
  }
  const before = el.value;
  el.value = value;
  if (el.value !== value && el.tagName === "INPUT") { // the browser drops what the type doesn't take: "soon" in a date
    el.value = before;
    return `doesn't take that value (${el.type})`;
  }
  el.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true, inputType: "insertText" }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
  return null;
}

/** The messages on the card that say what went wrong, as they are now. */
const complaints = (root: Element): string[] => [...root.querySelectorAll<HTMLElement>("[role=alert], .aui-failed, .aui-error__note, .aui-drop__file[data-status=failed] .aui-drop__note, .aui-code__problem[data-state=bad]")]
  .filter((el) => el.getClientRects().length && !el.matches(".aui-error")).map((el) => short(el.textContent)).filter(Boolean);

/** Until the component is done with it. file: and with the upload of this file. false: it is still at it. */
async function settled(root: HTMLElement, file?: string): Promise<boolean> {
  const end = Date.now() + BUSY_MS;
  await wait(30);
  while (root.isConnected && (root.querySelector("button[aria-busy=true]")
    || (file && [...root.querySelectorAll<HTMLElement>("[data-status=waiting], [data-status=uploading]")].some((x) => x.dataset.file === file)))) {
    if (Date.now() > end) return false;
    await wait(50);
  }
  return true;
}

/** Starts the testing API, on this page and until it is closed: `window.agenticUiTesting`, and what this returns. */
export function startTesting(options: TestingOptions = {}): TestingApi {
  const always = options.allowSubmit === "always";

  async function act(ref: string, name: string, value?: string | number | boolean): Promise<TestResult> {
    const all = cards(), card = all.find((c) => c.ref === ref);
    if (!card) return { ok: false, text: `Refused: there is no "${ref}" on the page. There is: ${list(all.map((c) => c.ref)) || "nothing"}.` };
    const { root } = card;
    const no = (why: string): TestResult => ({ ok: false, text: `Refused: ${why}.`, card: describe(card) });
    const named = (n: string) => controlsOf(root).filter((el) => nameOf(el) === n);

    const [el, second] = named(name);
    if (!el) return no(`"${ref}" has no "${name}". It has: ${list(controlsOf(root).map(nameOf)) || "no controls"}`);
    if (second) return no(`"${ref}" has two controls called "${name}". Give their records ids that differ in more than capitals, spaces and punctuation`);
    const files = `"${name}" takes files, and a page can't choose them. Set them with your browser driver on [${CONTROL}="${name}"]`;
    if (el.type === "file") return no(files);
    if (blockedBy(el) === "hidden") await wait(FADE_MS);
    const why = refusal(el);
    if (why) return no(`"${name}" ${why}`);
    const kind = el.getAttribute(KIND);
    if (kind === "commit" && !always) return no(`"${name}" sends or changes something, and this page does not allow a test to do that. Allow it with startTesting({ allowSubmit: "always" })`);

    const { phase } = card.is.screen(), before = complaints(root);
    const file = name.endsWith(":retry") ? el.closest<HTMLElement>("[data-file]")?.dataset.file : undefined;
    let did = "Pressed", bad: string | null = null;
    if (value === undefined) {
      if (isText(el)) return no(`"${name}" is a field: give it a value`);
      press(el, el.getAttribute("role") === "gridcell" ? 2 : 1);
    } else if (isText(el)) bad = fill(el, String(value));
    else if (isTick(el) || isSwitch(el)) {
      if (typeof value !== "boolean") return no(`"${name}" takes true or false`);
      if (el.type === "radio" && !value) return no(`"${name}" is one of several: choose another one instead`);
      if (valueOf(el) !== value) press(el);
    } else {
      // A field that is a line, or a cell, until it is pressed.
      const cell = el.getAttribute("role") === "gridcell";
      if (!cell && !el.matches("[data-row]")) return no(`"${name}" is a button: it takes no value`);
      press(el, cell ? 2 : 1);
      await wait(30);
      const field = named(cell ? `${name}:edit` : name)[0];
      if (field?.type === "file") return no(files);
      if (!field || !isText(field)) return no(`"${name}" can't be changed now`);
      bad = fill(field, String(value));
      if (cell && !bad && field.isConnected) field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, composed: true }));
    }
    if (bad) return no(`"${name}" ${bad}`);
    if (value !== undefined) did = "Set";

    const done = await settled(root, file);
    if (done && (kind === "commit" || card.is.screen().phase !== phase)) await wait(DOUBLE_CLICK_MS);
    if (!root.isConnected) return { ok: true, text: `${did} "${name}". "${ref}" is no longer on the page.` };
    const now = describe(card, name);
    if (!done) return { ok: false, text: `${did} "${name}". It is still busy after ${BUSY_MS / 1000} seconds: call snapshot() later.`, card: now };
    // A button that asks something of the whole card fails with any field that is wrong; another control only with its own.
    const asks = kind === "commit" || name === "next" || name === "check", secret = card.is.secrets();
    const over = now.phase === "done" || now.phase === "cancelled";
    const wrong = over ? [] : controlsOf(root).filter((x) => asks || nameOf(x) === name || nameOf(x) === `${name}:edit`).flatMap((x) => {
      const problem = problemOf(x);
      return problem ? [`${labelOf(x) || nameOf(x)}: ${secret(x) ? "not valid" : problem}`] : [];
    });
    // These start again, so a message that stands is about this press. After another control only a new one is.
    const again = asks || name === "cancel" || name === "retry";
    const said = over ? [] : complaints(root).filter((x) => again || !before.includes(x));
    const failed = /^(failed|partial|unknown)$/.test(now.phase) && (again || now.phase !== phase);
    if (wrong.length || said.length || failed) return { ok: false, text: `${did} "${name}". Failed: ${(wrong.length ? wrong.slice(0, 10) : said).join("; ") || now.text}`, card: now };
    return { ok: true, text: `${did} "${name}". ${now.text}`, card: now };
  }

  const api: TestingApi = {
    snapshot() {
      const all = cards().map((c) => describe(c));
      return { text: all.map(line).join("\n") || "No component of @foldspace_npm/agentic-ui is on the page.", cards: all };
    },
    act,
  };
  window.agenticUiTesting = api;
  return api;
}
