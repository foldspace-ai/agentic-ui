import { h, patch, type Child } from "../core/dom.ts";
import { uid } from "../core/ids.ts";
import { Icon } from "./Icon.ts";
import { field, type FieldProps } from "./TextField.ts";
import { words, type Words } from "./words.ts";

export const COMBOBOX_LABELS = {
  /** No option matches. {query} */
  none: "Nothing matches “{query}”.",
  /** With `other`: the row that takes the user's own text. {query} */
  other: "Use “{query}”",
  /** Under a list that is cut. {count} */
  more: "{count} more. Type to find them.",
  /** Read out as the list changes. {count} */
  count: ({ count }: { count: number }) => (count === 1 ? "1 option" : `${count} options`),
};

export interface ComboboxOption {
  value: string;
  label: string;
  /** A second, quieter text. The search looks in it too. */
  hint?: string;
  disabled?: boolean;
}

export interface ComboboxProps extends Pick<FieldProps, "label" | "placeholder" | "hint" | "error" | "required" | "disabled" | "name" | "className"> {
  /** Its id, the same at every redraw: an open list stays open by it. Without one, a redraw closes the list. */
  id?: string;
  options: ComboboxOption[];
  /** The chosen option's value (with `other`, any text). */
  value?: string | null;
  /** A choice, or null when the user emptied the field. other: it is the user's own text. */
  onChange?(value: string | null, how: { other: boolean }): void;
  /** The user may also give a text that isn't in the list. */
  other?: boolean;
  /** Only the control, named by `label`: for a form that draws its own label, hint and error. */
  bare?: boolean;
  labels?: Words<typeof COMBOBOX_LABELS>;
  /** More attributes of the input. Its onkeydown runs for the keys the list doesn't need. */
  attrs?: Record<string, unknown>;
}

/** The most options drawn at once: the search brings the others. */
const MAX = 50;
/** The row that takes the user's own text. */
const OTHER = -2;
const NONE = -1;

/** The one open list of the page. Outside the DOM, so that a redraw of the component around it draws it as it is. */
interface Live {
  id: string;
  input: HTMLInputElement;
  /** What the user typed since it opened; null: nothing, so everything shows. */
  typed: string | null;
  /** The option the arrows are on: its place in `options`, OTHER or NONE. */
  at: number;
  /** Where the list is, as styles. */
  place: Record<string, string>;
  stop(): void;
}
let live: Live | null = null;

const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").trim();
const popOf = (input: HTMLElement) => input.parentElement!.querySelector<HTMLElement>(".aui-combo__pop")!;
const listOf = (input: HTMLElement) => popOf(input).querySelector<HTMLElement>(".aui-combo__list")!;
const HEIGHT = 264, LEAST = 130, GAP = 4;

/** Puts the list under its field, or over it where there is more room, above everything on the page. With room for neither, in the page. */
function place(v: Live): void {
  const pop = popOf(v.input);
  const field = v.input.getBoundingClientRect(), view = window.visualViewport;
  const top = view?.offsetTop ?? 0, bottom = top + (view?.height ?? window.innerHeight);
  const under = bottom - field.bottom - 2 * GAP, over = field.top - top - 2 * GAP;
  const list = listOf(v.input), full = pop.offsetHeight + list.scrollHeight - list.clientHeight;
  const below = under >= Math.min(HEIGHT, full) || under >= over, room = below ? under : over;
  const can = typeof pop.showPopover === "function", floats = can && room >= LEAST, shown = can && pop.matches(":popover-open");
  if (floats && !shown) pop.showPopover();
  else if (shown && !floats) pop.hidePopover();
  const px = (n: number) => `${Math.round(n)}px`;
  v.place = !floats ? {} : {
    left: px(field.left), width: px(field.width), "max-height": px(Math.min(HEIGHT, room)),
    ...(below ? { top: px(field.bottom + GAP) } : { bottom: px(document.documentElement.clientHeight - field.top + GAP) }),
  };
  pop.style.cssText = "";
  for (const [name, value] of Object.entries(v.place)) pop.style.setProperty(name, value);
}

/** A dropdown the user can search: a name, some of its letters, or a text of their own. */
export function Combobox(props: ComboboxProps): HTMLElement {
  const { label, placeholder, onChange, other, bare, error, hint, required, disabled, name, attrs } = props;
  const id = props.id ?? uid("aui-combo"), listId = `${id}-list`;
  const word = words(COMBOBOX_LABELS, props.labels);
  const seen = new Set<string>();
  const options = (Array.isArray(props.options) ? props.options : []).filter((o) =>
    o && typeof o.value === "string" && o.value && typeof o.label === "string" && !seen.has(o.value) && !!seen.add(o.value));
  const nameOf = (value: unknown): string => options.find((o) => o.value === value)?.label ?? (other && typeof value === "string" ? value : "");
  const mine = () => (live?.id === id && live.input.isConnected ? live : null);

  /** The options that show, as places in `options`: what starts with the search first. */
  const matches = (typed: string | null): number[] => {
    const all = options.map((_, i) => i), q = plain(typed ?? "");
    if (!q) return all;
    const parts = q.split(/\s+/), found = all.filter((i) => { const text = plain(`${options[i]!.label} ${options[i]!.hint ?? ""}`); return parts.every((p) => text.includes(p)); });
    const first = (i: number) => plain(options[i]!.label).startsWith(q);
    return [...found.filter(first), ...found.filter((i) => !first(i))];
  };
  const exact = (text: string) => options.find((o) => !o.disabled && plain(o.label) === plain(text));
  const own = (v: Live) => !!other && !!v.typed?.trim() && !exact(v.typed);
  /** What the arrows go over. */
  const stops = (v: Live): number[] => [...matches(v.typed).filter((i) => !options[i]!.disabled), ...(own(v) ? [OTHER] : [])];
  const rowId = (at: number) => `${id}-${at === OTHER ? "other" : at}`;

  const row = (v: Live, at: number, text: Child, more?: Child, o?: ComboboxOption) => h("li", {
    key: rowId(at), id: rowId(at), class: "aui-combo__option", role: "option", "aria-selected": String(!!o && o.value === v.input.dataset.value),
    "aria-disabled": o?.disabled ? "true" : null, "data-active": v.at === at,
    onclick: () => {
      if (!o) pick(v.input, v.typed!.trim(), true);
      else if (!o.disabled) pick(v.input, o.value, false);
    },
  }, h("span", { class: "aui-combo__text" }, h("span", { class: "aui-combo__label" }, text), more && h("small", {}, more)),
  !!o && o.value === v.input.dataset.value && Icon("check", 14));

  const inside = (v: Live | null): Child[] => {
    const found = v ? matches(v.typed) : [], mineToo = !!v && own(v);
    // Cut, the part with the one the arrows are on shows.
    const at = v ? found.indexOf(v.at) : 0, from = at >= MAX ? Math.min(at - MAX / 2, found.length - MAX) : 0, shown = found.slice(from, from + MAX);
    return [
      h("ul", { class: "aui-combo__list", id: listId, role: "listbox", "aria-label": label, tabindex: "-1", hidden: !!v && !shown.length && !mineToo },
        v && shown.map((i) => row(v, i, options[i]!.label, options[i]!.hint, options[i])),
        v && mineToo && row(v, OTHER, word("other", { query: v.typed!.trim() }))),
      v && !shown.length && !mineToo && h("p", { class: "aui-combo__none" }, word("none", { query: v.typed ?? "" })),
      v && found.length > shown.length && h("p", { class: "aui-combo__more" }, word("more", { count: found.length - shown.length })),
    ];
  };
  const said = (v: Live | null) => (v?.typed ? (matches(v.typed).length || !own(v) ? word("count", { count: matches(v.typed).length }) : "") : "");
  const state = (v: Live | null) => ({ "aria-expanded": String(!!v), "aria-activedescendant": v && v.at !== NONE ? rowId(v.at) : null });

  /** Draws the list again, and only it: the component around it needn't. */
  const paint = (input: HTMLInputElement) => {
    const v = mine(), pop = popOf(input);
    for (const [key, value] of Object.entries(state(v))) if (value == null) input.removeAttribute(key); else input.setAttribute(key, value);
    patch(pop, inside(v));
    patch(input.parentElement!.querySelector("[role=status]")!, said(v));
    pop.toggleAttribute("data-open", !!v);
    if (!v) return;
    place(v);
    // In the list only: the page stays where it is.
    const list = listOf(input), on = list.querySelector<HTMLElement>("[data-active]");
    if (!on) return;
    const a = on.getBoundingClientRect(), b = list.getBoundingClientRect();
    if (a.top < b.top) list.scrollTop -= b.top - a.top;
    else if (a.bottom > b.bottom) list.scrollTop += a.bottom - b.bottom;
  };

  const open = (input: HTMLInputElement, typed: string | null, at: number) => {
    live?.stop();
    const root = input.getRootNode(), view = window.visualViewport;
    const move = (e: Event) => {
      if (!input.isConnected) return live?.input === input ? live.stop() : undefined;
      if (live?.input === input && e.target !== listOf(input)) place(live);
    };
    // Scrolling in a shadow root doesn't reach the window.
    const places: [EventTarget | null | undefined, string][] = [[window, "scroll"], [root, "scroll"], [window, "resize"], [view, "resize"], [view, "scroll"]];
    for (const [target, type] of places) target?.addEventListener(type, move, true);
    live = { id, input, typed, at, place: {}, stop: () => {
      for (const [target, type] of places) target?.removeEventListener(type, move, true);
      const pop = input.parentElement && popOf(input);
      if (pop?.isConnected && typeof pop.hidePopover === "function" && pop.matches(":popover-open")) pop.hidePopover();
      pop?.removeAttribute("data-open");
      live = null;
    } };
    paint(input);
  };
  const close = (input: HTMLInputElement) => {
    if (live?.input === input) live.stop();
    paint(input);
  };
  function pick(input: HTMLInputElement, value: string | null, own: boolean): void {
    const before = input.dataset.value ?? null;
    input.value = value == null ? "" : own ? value : nameOf(value);
    if (value == null) delete input.dataset.value; else input.dataset.value = value;
    close(input);
    if (value !== before) onChange?.(value, { other: own });
  }
  const back = (input: HTMLInputElement) => { input.value = nameOf(input.dataset.value); close(input); };
  /** Leaving the field: a whole name counts, also a text of their own; half a name doesn't, it would be a guess. */
  const leave = (input: HTMLInputElement, script?: boolean) => {
    const typed = mine()?.typed;
    if (typed == null) return close(input);
    const whole = (script && options.find((o) => !o.disabled && o.value === typed)) || exact(typed);
    if (whole) pick(input, whole.value, false);
    else if (!typed.trim()) pick(input, null, false);
    else if (other) pick(input, typed.trim(), true);
    else back(input);
  };
  const start = (input: HTMLInputElement) => { const at = options.findIndex((o) => o.value === input.dataset.value); return at < 0 ? NONE : at; };

  const onkeydown = (e: KeyboardEvent) => {
    if (e.isComposing) return;
    const input = e.currentTarget as HTMLInputElement, v = mine();
    const used = () => { e.preventDefault(); e.stopPropagation(); };
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      used();
      if (!v) open(input, null, start(input));
      const now = live!, all = stops(now), at = all.indexOf(now.at), step = e.key === "ArrowDown" ? 1 : -1;
      // Opened by the arrow: at the chosen one, else at the first or the last.
      if (all.length && (v || at < 0)) now.at = all[at < 0 ? (step > 0 ? 0 : all.length - 1) : (at + step + all.length) % all.length]!;
      paint(input);
    } else if (v && e.key === "Enter") {
      used();
      if (e.repeat) return;
      if (v.at === OTHER) pick(input, v.typed!.trim(), true);
      else if (v.at !== NONE) pick(input, options[v.at]!.value, false);
      else if (v.typed === "") pick(input, null, false);
    } else if (v && e.key === "Escape") {
      used();
      back(input);
    } else (attrs?.onkeydown as ((e: KeyboardEvent) => void) | undefined)?.(e);
  };

  const v = mine();
  // The options are other ones than when it opened.
  if (v && v.at !== OTHER && !options[v.at]) v.at = v.typed?.trim() ? stops(v)[0] ?? NONE : NONE;
  const value = typeof props.value === "string" && nameOf(props.value) ? props.value : null;
  const control = h("div", { class: "aui-combo__box" },
    h("input", {
      // Open, the text is the user's: the app's new value shows once the list is closed.
      type: "text", id, name, value: v ? v.input.getAttribute("value") : nameOf(value), placeholder, required, disabled, autocomplete: "off", spellcheck: "false", "data-value": value,
      role: "combobox", "aria-autocomplete": "list", "aria-controls": listId, ...state(v), "aria-label": bare ? label : null,
      "aria-invalid": error ? "true" : null, "aria-describedby": !bare && (error ?? hint) ? `${id}-note` : null, ...attrs,
      class: ["aui-input aui-combo__input", attrs?.class].filter(Boolean).join(" "), onkeydown,
      onclick: (e: Event) => {
        const input = e.currentTarget as HTMLInputElement;
        if (mine()) return;
        open(input, null, start(input));
        input.select(); // typing starts a new search
      },
      oninput: (e: Event) => {
        const input = e.currentTarget as HTMLInputElement, typed = input.value;
        if (mine()) live!.typed = typed; else open(input, typed, NONE);
        live!.at = typed.trim() ? stops(live!)[0] ?? NONE : NONE;
        paint(input);
      },
      // A script (startTesting) gives it a whole value, or the option's name, and doesn't leave the field.
      onchange: (e: Event) => { if (!e.isTrusted) leave(e.currentTarget as HTMLInputElement, true); },
      onblur: (e: Event) => {
        const input = e.currentTarget as HTMLInputElement;
        // The window lost the focus, not the field: the user comes back to it.
        if ((input.getRootNode() as Document | ShadowRoot).activeElement !== input && mine()) leave(input);
        (attrs?.onblur as ((e: Event) => void) | undefined)?.(e);
      },
    }),
    Icon("chevron", 14),
    h("div", {
      class: "aui-combo__pop", popover: "manual", "data-open": !!v, style: v?.place,
      onmousedown: (e: Event) => e.preventDefault(), // the focus stays in the field
    }, inside(v)),
    h("span", { class: "aui-sr", role: "status" }, said(v)));
  if (bare) return h("div", { class: ["aui-combo", error && "aui-field--invalid", props.className] }, control);
  return field(id, { label, hint, error, required, className: ["aui-combo", props.className].filter(Boolean).join(" ") }, control, "combo");
}
