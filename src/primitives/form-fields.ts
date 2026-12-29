// The fields of a form (internal: FormApproval, Wizard, FormCanvas and TableCanvas): what a field may hold, how it is
// checked, how it is drawn and how a value reads. Built on the fields' own styles (.aui-field, .aui-input, .aui-select).
// What the user types is the component's (its values map): a redraw never writes into a control unless the value changed.
import { control } from "../core/control.ts";
import { h, type Child, type Props } from "../core/dom.ts";
import type { FormatApi, NumberFormat } from "../core/types.ts";
import { sentences, type ToolField, type ToolFieldType, type ToolValue } from "../core/webmcp.ts";
import { Combobox } from "./Combobox.ts";
import { Icon } from "./Icon.ts";
import type { UploadedFile } from "./upload.ts";

export type FieldType = "text" | "email" | "tel" | "url" | "number" | "date" | "select" | "textarea" | "file";
export interface FieldOption { value: string; label: string; description?: string }

/** A field with everything wrong dropped. */
export interface Field {
  id: string;
  label: string;
  type: string;
  required: boolean;
  wide: boolean;
  options: FieldOption[];
  placeholder?: string;
  hint?: string;
  prefix?: string;
  rows: number;
  format?: NumberFormat;
  sensitive: boolean;
  /** The field as the data has it, for what only one component reads. */
  raw: Readonly<Record<string, unknown>>;
}
type Label = (key: string, ...args: unknown[]) => string;
export type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/** The most choices a field shows (every country fits); the rest are cut. */
const MAX_OPTIONS = 300;
/** With more choices than this the user searches in them. */
const PLAIN = 8;
/** Such a choice: its text is the option's name, and data-value its value. */
const isCombo = (c: Element): boolean => c.getAttribute("role") === "combobox";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const WEB = /^(https?:\/\/)?[^\s./]+(\.[^\s./]+)+(\/\S*)?$/i;
const TEL = /^\+?[\d\s().-]{7,}$/;

export const str = (v: unknown): string | undefined => (typeof v === "string" ? v : undefined);
const text = (v: unknown): string => (typeof v === "string" ? v : typeof v === "number" && Number.isFinite(v) ? String(v) : "");

/** The choices of a field: plain texts, or { value, label }. Wrong ones and repeats are dropped. */
export function cleanOptions(raw: unknown): FieldOption[] {
  const seen = new Set<string>();
  return (Array.isArray(raw) ? raw.slice(0, MAX_OPTIONS) : []).flatMap((o: unknown) => {
    const x = (o && typeof o === "object" ? o : { value: o }) as Partial<FieldOption>;
    const value = str(x.value);
    if (!value || seen.has(value)) return [];
    seen.add(value);
    return [{ value, label: str(x.label) || value, description: str(x.description) }];
  });
}

/** One field, or null to skip it (no id or no label). types: the ones the component takes; any other is a text. */
export function cleanField(raw: unknown, types: readonly string[]): Field | null {
  const f = raw as Record<string, unknown> | null;
  if (!f || typeof f !== "object" || !str(f.id) || !str(f.label)) return null;
  const type = types.includes(f.type as string) ? (f.type as string) : "text";
  return {
    id: f.id as string, label: f.label as string, type,
    required: f.required === true, wide: f.wide === true || type === "textarea" || type === "file",
    options: cleanOptions(f.options), placeholder: str(f.placeholder), hint: str(f.hint), prefix: str(f.prefix)?.slice(0, 8),
    rows: Number.isInteger(f.rows) && (f.rows as number) > 0 ? Math.min(f.rows as number, 20) : 3,
    format: f.format && typeof f.format === "object" ? (f.format as NumberFormat) : undefined, sensitive: f.sensitive === true || f.type === "password", raw: f, // no field is a password here, but some data says so
  };
}

/** The fields of a list: wrong ones and repeated ids dropped, the list cut at max. */
export function cleanFields(raw: unknown, types: readonly string[], max: number, seen = new Set<string>()): Field[] {
  return (Array.isArray(raw) ? raw.slice(0, max) : []).map((f) => cleanField(f, types)).filter((f): f is Field => !!f && !seen.has(f.id) && !!seen.add(f.id));
}

/** The files a field holds: references, names and sizes. One without an id is dropped. */
export function filesIn(raw: unknown): UploadedFile[] {
  let list = raw;
  if (typeof raw === "string") try { list = JSON.parse(raw); } catch { return []; }
  return (Array.isArray(list) ? (list as Partial<UploadedFile>[]) : []).flatMap((x) => (!x || !str(x.id) ? []
    : [{ id: x.id!, ...(str(x.url) && { url: x.url }), name: str(x.name) || x.id!, ...(Number.isFinite(x.size) && { size: x.size }) }]));
}
/** The same as a text, so a form keeps and compares it like every other value. No file: "". */
export const encodeFiles = (raw: unknown): string => { const list = filesIn(raw); return list.length ? JSON.stringify(list) : ""; };

/** A value from the data, as the control would hold it. A choice can come as its label; one that isn't offered is none. */
export function cleanValue(f: Field, raw: unknown): string {
  if (f.type === "file") return encodeFiles(raw);
  const v = text(raw);
  if (f.type === "select") {
    const low = v.trim().toLowerCase();
    return (f.options.find((o) => o.value === v) ?? (low ? f.options.find((o) => o.value.toLowerCase() === low || o.label.toLowerCase() === low) : undefined))?.value ?? "";
  }
  if (f.type === "textarea") return v.replace(/\r\n?/g, "\n");
  const s = v.replace(/[\r\n]+/g, " ");
  if (f.type === "number") return s.trim() && Number.isFinite(Number(s)) ? (/^-?(\d+(\.\d+)?|\.\d+)(e[-+]?\d+)?$/i.test(s) ? s : String(Number(s))) : "";
  if (f.type === "date") return /^\d{4}-\d\d-\d\d/.test(s) && !Number.isNaN(Date.parse(s.slice(0, 10))) ? s.slice(0, 10) : "";
  return f.type === "email" || f.type === "url" ? s.trim() : s;
}

/** The browser can't read what is in the control (a number field with "-"): it hands over "". */
export const isBad = (c: Control): boolean => !!c.validity?.badInput;

/** What is wrong with a value, in the component's words, or null. bad: the browser couldn't read it. */
export function problem(f: Field, value: string, label: Label, bad = false): string | null {
  const v = value.trim();
  if (bad) return label(f.type === "date" ? "date" : f.type === "file" ? "fileWait" : "number");
  if (!v) return f.required ? label("required", { field: f.label }) : null;
  if (f.type === "email" && !EMAIL.test(v)) return label("email");
  if (f.type === "url" && !WEB.test(v)) return label("url");
  if (f.type === "tel" && !TEL.test(v)) return label("tel");
  if (f.type === "number" && !Number.isFinite(Number(v))) return label("number");
  if (f.type === "select" && !f.options.some((o) => o.value === v)) return label("option");
  return null;
}

/** What a field holds: a text (also a choice, a number as typed, a date), a switch, several choices. */
export type FieldValue = string | boolean | string[];
/** What the user answered so far, by field id. The component's own: never in the data, never sent anywhere until the submit. */
export interface Answers {
  values: Record<string, FieldValue>;
  /** The app's last value of each field. */
  base: Record<string, FieldValue>;
  /** The text each control was first drawn with. */
  first: Record<string, string>;
  /** Fields whose text the browser can't read ("-" in a number field), or with a file that isn't uploaded. */
  bad: Set<string>;
  /** Fields whose problem shows: from the submit that found it until it is fixed. */
  shown: Set<string>;
}
// No prototype: a field can be called "constructor".
export const answers = (): Answers => ({ values: Object.create(null), base: Object.create(null), first: Object.create(null), bad: new Set(), shown: new Set() });
const same = (a: FieldValue | undefined, b: FieldValue | undefined) => String(a) === String(b) && typeof a === typeof b;
/** The user changed it: its value is no longer the app's. */
export const touched = (a: Answers, id: string): boolean => !same(a.values[id], a.base[id]) || a.bad.has(id);

/** Takes the app's new value of a field, except where the user already changed it. */
export function adopt(a: Answers, id: string, given: FieldValue): void {
  const known = id in a.values;
  if (!known || !touched(a, id)) a.values[id] = given;
  if (!known) a.first[id] = typeof given === "string" ? given : "";
  a.base[id] = given;
}

/** The user typed in a control. */
export function take(a: Answers, id: string, c: Control): void {
  a.values[id] = c.value;
  if (isBad(c)) a.bad.add(id);
  else a.bad.delete(id);
}

/** A value as the app gets it: trimmed, a number as a number, files as a list. */
export const typedValue = (f: Field, value: string): string | number | UploadedFile[] => {
  if (f.type === "file") return filesIn(value);
  const v = value.trim();
  return f.type === "number" && v ? Number(v) : v;
};

const isFiles = (value: unknown): value is UploadedFile[] => Array.isArray(value) && typeof value[0] === "object";
/** A value as a flow event has it: of files only how many. */
export const trackedValue = <T>(value: T): T | number => (isFiles(value) ? value.length : value);
/** Values as the agent is told them (describe): of files the names and sizes, not where they are. */
const toldValue = (value: unknown): unknown => (isFiles(value) ? value.map(({ name, size }) => ({ name, size })) : value);
export const toldValues = (values: unknown): Record<string, unknown> | undefined =>
  (values && typeof values === "object" ? Object.fromEntries(Object.entries(values).map(([id, x]) => [id, toldValue(x)])) : undefined);

/** What the user changed, by field id: for the agent (describe). Never in a sentence: a value can be secret, and only an object's can be told. */
export const editsOf = (a: Answers, fields: readonly Field[], value: (f: Field) => unknown): Record<string, { from: unknown; to: unknown }> =>
  Object.fromEntries(fields.filter((f) => touched(a, f.id)).map((f) => [f.id, toldValues({ from: typeof a.base[f.id] === "string" ? typedValue(f, a.base[f.id] as string) : a.base[f.id], to: value(f) }) as { from: unknown; to: unknown }]));
/** The same in words: which fields, not what is in them. */
export const editWords = (fields: readonly Field[], edited: Record<string, unknown>, missing: readonly Field[]): string[] => {
  const names = (list: readonly Field[]) => list.slice(0, 50).map((f) => f.label).join(", ");
  const changed = fields.filter((f) => f.id in edited);
  return [changed.length ? `They changed: ${names(changed)}.` : "", missing.length ? `Still to fill in or correct: ${names(missing)}.` : ""].filter(Boolean);
};

/** A day, the same in every time zone. */
const DAY: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" };
/** A value as a person reads it (a receipt): the choice's label, a formatted number, a date; `none` when empty. */
export function display(f: Field, value: unknown, format: FormatApi, none: string): string {
  if (f.type === "file") return filesIn(value).map((x) => x.name).join(", ") || none;
  const v = text(value).trim();
  if (!v) return none;
  if (f.type === "select") return f.options.find((o) => o.value === v)?.label ?? v;
  if (f.type === "number" && Number.isFinite(Number(v))) return format.number(Number(v), f.format);
  if (f.type === "date" && cleanValue(f, v)) return format.date(`${cleanValue(f, v)}T00:00Z`, DAY);
  return v;
}

export interface FieldDrawing {
  /** The control's id. */
  id: string;
  /** The value now. */
  value: string;
  /** The value the control was first drawn with: it never changes, so a redraw leaves the control's text alone. */
  first: string;
  part(name: string): string;
  /** The component's words: "choose" (the empty choice), "optionNone", "optionMore", "optionCount" (a choice to search in). */
  label: Label;
  /** The user chose an option in a choice to search in, or emptied it (""). */
  pick(value: string): void;
  error?: string | null;
  /** The error is the app's answer to the submit: the focus goes to it (core/settle.ts). */
  told?: boolean;
  /** Says that a required field is empty, where there is no star: "Needed". */
  needed?: string | null;
  /** A drafted field: what the mark says, and whether the user changed it. */
  mark?: { edited: boolean; text: string; title?: string } | null;
  disabled?: boolean;
  /** Monospace: ids, URLs, event names. */
  mono?: boolean;
  /** Handlers (and attributes) of the control. */
  on?: Props;
}

const idsOf = (id: string) => ({ mark: `${id}-mark`, hint: `${id}-hint`, error: `${id}-error` });

/** One field: its label and mark, the control, the hint and the error. Keyed by its id, so its node survives a redraw. */
export function formField(f: Field, d: FieldDrawing): HTMLElement {
  const { id, part, mark, error } = d;
  const ids = idsOf(id);
  const props: Props = {
    ...control("input", "field", f.id), id, name: f.id, class: `aui-input${d.mono ? " aui-input--mono" : ""} ${part("input")}`, required: f.required, disabled: d.disabled, "data-sensitive": f.sensitive,
    spellcheck: d.mono || f.type === "email" || f.type === "url" ? "false" : null, "aria-invalid": error ? "true" : null, "aria-describedby": [mark && ids.mark, f.hint && ids.hint, error && ids.error].filter(Boolean).join(" ") || null, ...d.on,
  };
  let box: Child;
  if (f.type === "textarea") {
    // The box grows with its text in CSS: the same text, unseen, in the same cell (so the server's first frame is as high).
    box = h("div", { class: "aui-grow", "data-text": d.value }, h("textarea", { ...props, class: `${props.class} aui-input--area`, rows: f.rows, placeholder: f.placeholder }, d.first));
  } else if (f.type === "select" && f.options.length > PLAIN) {
    const { id: _id, name: _name, class: _class, required: _required, disabled: _disabled, ...attrs } = props;
    box = Combobox({
      bare: true, id, name: f.id, label: f.label, options: f.options, value: d.value, placeholder: f.placeholder ?? d.label("choose"), required: f.required, disabled: d.disabled, error: error ?? undefined,
      attrs: { ...attrs, class: part("input"), onfocus: d.on?.onfocus, onblur: d.on?.onblur }, onChange: (value) => d.pick(value ?? ""),
      labels: { none: (p) => d.label("optionNone", p), more: (p) => d.label("optionMore", p), count: (p) => d.label("optionCount", p) },
    });
  } else if (f.type === "select") {
    box = h("div", { class: "aui-select" },
      h("select", { ...props, class: `${props.class} aui-select__control` },
        h("option", { value: "", disabled: f.required, selected: !f.options.some((o) => o.value === d.first) }, f.placeholder ?? d.label("choose")),
        f.options.map((o) => h("option", { key: o.value, value: o.value, selected: o.value === d.first }, o.label))),
      Icon("chevron", 14));
  } else {
    const input = h("input", {
      ...props, type: f.type, value: d.first || null, placeholder: f.placeholder, autocomplete: "off",
      inputmode: f.type === "number" ? "decimal" : null, step: f.type === "number" ? "any" : null,
    });
    box = !f.prefix ? input
      : h("div", { class: "aui-affix", "data-chars": f.prefix.length }, h("span", { class: "aui-affix__text", "aria-hidden": "true" }, f.prefix), input);
  }
  return fieldBox(f, d, box, errorLine(d, ids.error));
}
/** What every field has around its control: the name, the mark, the hint and what is wrong. */
export function fieldBox(f: Field, { id, part, mark, error, needed }: Pick<FieldDrawing, "id" | "part" | "mark" | "error" | "needed">, control: Child, problem: Child): HTMLElement {
  const ids = idsOf(id), files = f.type === "file"; // several controls: their group has the name
  return h("div", {
    key: f.id, "data-field": f.id, "data-sensitive": files && f.sensitive, // its rows say the names of the files
    class: ["aui-field", "aui-formfield", f.wide && "aui-field--wide", mark && !mark.edited && "aui-field--ai", error && "aui-field--invalid", part("field")],
  },
  h("div", { class: "aui-field__top" },
    h(files ? "span" : "label", { class: `aui-field__label ${part("label")}`, for: files ? null : id }, f.label, f.required && needed == null && h("span", { class: "aui-field__req", "aria-hidden": files ? null : "true" }, " *")),
    needed && h("span", { class: "aui-formneeded", "aria-hidden": files ? null : "true" }, needed),
    mark && h("span", { class: `aui-fieldmark ${part("mark")}`, id: ids.mark, "data-edited": mark.edited, title: mark.title }, Icon(mark.edited ? "pencil" : "sparkle", 11), mark.text)),
  control,
  f.hint && h("p", { class: `aui-field__hint ${part("fieldHint")}`, id: ids.hint }, f.hint),
  problem);
}
/** What is wrong with a field, under it. */
export const errorLine = ({ error, told, part }: Pick<FieldDrawing, "error" | "told" | "part">, id: string): Child =>
  error && h("p", { class: `aui-field__error ${part("fieldError")}`, id, tabindex: told && "-1", "data-field-error": told && "" }, Icon("alert", 12), error);

/** The app's messages for fields the form doesn't have: nothing it said is lost. */
export const otherErrors = (said: Record<string, string>, fields: readonly Field[]): Child =>
  Object.entries(said).filter(([id]) => !fields.some((f) => f.id === id)).map(([id, text]) => h("p", { key: `e-${id}`, class: "aui-failed" }, Icon("alert", 16), h("span", {}, text)));

/** After a redraw: a control shows the component's value where it doesn't yet (the app's update, a new control). */
export function syncFields(root: HTMLElement, value: (id: string) => FieldValue | undefined): void {
  root.querySelectorAll<HTMLElement>("[data-field]").forEach((box) => {
    const c = box.querySelector<Control>("input:not([type=file]), select, textarea");
    let v = value(box.dataset.field!);
    if (!c || typeof v !== "string" || /^(checkbox|radio)$/.test(c.type) || isBad(c) || isCombo(c)) return; // the last draws its own value
    if (c.tagName === "SELECT" && ![...(c as HTMLSelectElement).options].some((o) => o.value === v)) v = ""; // no longer offered
    if (c.value === v) return;
    // The app changed the text the user is in: the caret stays where it was.
    const { selectionStart: from, selectionEnd: to } = c as HTMLInputElement;
    const inIt = (root.getRootNode() as Document | ShadowRoot).activeElement === c;
    c.value = v;
    if (inIt && from != null && to != null) (c as HTMLInputElement).setSelectionRange(Math.min(from, v.length), Math.min(to, v.length));
  });
}

const TOOL_TYPES: Record<string, ToolFieldType> = { choice: "select", checks: "many" };
/** The fields an agent outside the page can fill in (core/webmcp.ts). Never a file, which it can't choose, nor a sensitive one. */
export const toolFields = (fields: readonly Field[], now: (f: Field) => FieldValue): ToolField[] =>
  fields.filter((f) => f.type !== "file" && !f.sensitive).map((f) => {
    const value = now(f);
    return {
      name: f.id, type: TOOL_TYPES[f.type] ?? (f.type as ToolFieldType), needed: f.required && typeof value !== "boolean" && !value.length,
      about: f.hint || f.raw.patternMessage ? `${f.prefix ? `${f.label}, in ${f.prefix}` : f.label}. ${sentences([f.hint, str(f.raw.patternMessage)]).replace(/\.$/, "")}` : f.prefix ? `${f.label}, in ${f.prefix}` : f.label,
      ...(f.options.length && { options: f.options.map((o) => ({ value: o.value, text: o.description ? `${o.label}: ${o.description}` : o.label })) }),
    };
  });
/** What is wrong, for such an agent. Of a field it can't fill in, only that there is one. */
export const toolProblems = (fields: readonly Field[], wrong: (f: Field) => string | null): string[] => {
  const bad = fields.flatMap((f) => { const why = wrong(f); return why ? [{ f, why }] : []; }), theirs = bad.filter(({ f }) => f.type === "file" || f.sensitive);
  return [...bad.filter((x) => !theirs.includes(x)).map(({ f, why }) => (why.includes(f.label) ? why : `${f.label}: ${why}`)), ...(theirs.length ? ["Something that only the user can fill in is missing"] : [])];
};
/** Such an agent filled a field in: the same as the user doing it. */
export function put(root: HTMLElement, a: Answers, f: Field, value: ToolValue): void {
  a.values[f.id] = typeof value === "string" ? cleanValue(f.type === "choice" ? { ...f, type: "select" } : f, value) : value;
  a.bad.delete(f.id);
  const c = controlOf(root, f.id);
  if (c && isBad(c)) c.value = ""; // what the browser couldn't read is gone
}

/** The control of a field; of files, the drop area, or the first file's button where no more fit. */
export const controlOf = (root: HTMLElement, id: string): Control | null =>
  [...root.querySelectorAll<HTMLElement>("[data-field]")].find((x) => x.dataset.field === id)?.querySelector<Control>(".aui-drop button, input:not([type=file]), select, textarea") ?? null;

/** Enter in a one-line field submits, as in a form: never while an input method composes, nor while the key is held down. */
export const onEnter = (f: Field, submit: () => void) => (f.type === "select" || f.type === "textarea" ? undefined : (e: KeyboardEvent) => {
  if (e.key !== "Enter" || e.isComposing) return;
  e.preventDefault();
  if (!e.repeat) submit();
});
