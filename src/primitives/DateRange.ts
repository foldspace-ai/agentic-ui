import { createFormat } from "../core/format.ts";
import { h, patch, type Child } from "../core/dom.ts";
import { uid } from "../core/ids.ts";
import type { FieldProps } from "./TextField.ts";
import { words, type Words } from "./words.ts";

export const DATE_RANGE_LABELS = {
  from: "From",
  to: "To",
  /** The last day is before the first. */
  order: "The end is before the start.",
  /** A day before `min`. {date} */
  early: "Choose {date} or later.",
  /** A day after `max`. {date} */
  late: "Choose {date} or earlier.",
};

/** Two days as "2026-12-17", or null. Both are in the range. */
export interface DateRangeValue {
  from: string | null;
  to: string | null;
}

export interface DateRangeProps extends Pick<FieldProps, "label" | "hint" | "error" | "required" | "disabled" | "className"> {
  id?: string;
  /** The first day, "2026-12-01". */
  from?: string | null;
  /** The last day. */
  to?: string | null;
  /** The earliest and the latest day that can be chosen. */
  min?: string;
  max?: string;
  /** ok: both days are possible and in order. The part says itself what is wrong. An empty day is ok: you know if you need it. */
  onChange?(range: DateRangeValue, how: { ok: boolean }): void;
  /** The fields' names in a form: "<name>-from" and "<name>-to". */
  name?: string;
  locale?: string;
  labels?: Words<typeof DATE_RANGE_LABELS>;
}

/** A day as a date field takes it, or "": "2026-02-31" is none. */
function day(value: unknown): string {
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\d$/.test(value)) return "";
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(value) ? value : "";
}

/** A first and a last day, in the browser's own date fields. */
export function DateRange(props: DateRangeProps): HTMLElement {
  const { label, hint, error, required, disabled, onChange, name, locale, className } = props;
  const id = props.id ?? uid("aui-range"), min = day(props.min), max = day(props.max);
  const word = words(DATE_RANGE_LABELS, props.labels);
  // A day has no time zone: in UTC it is the same day for everyone.
  const shown = (d: string) => createFormat(locale!, "UTC").date(d, { year: true });

  /** What is wrong, and at which field. */
  const check = (from: string, to: string): { at: "from" | "to"; text: string } | null => {
    for (const [at, d] of [["from", from], ["to", to]] as const) {
      if (d && min && d < min) return { at, text: word("early", { date: shown(min) }) };
      if (d && max && d > max) return { at, text: word("late", { date: shown(max) }) };
    }
    return from && to && to < from ? { at: "to", text: word("order") } : null;
  };

  const inside = (from: string, to: string): Child[] => {
    const wrong = check(from, to), note = wrong?.text ?? error ?? hint, bad = !!(wrong ?? error);
    const input = (at: "from" | "to", value: string) => {
      const invalid = wrong ? wrong.at === at : !!error;
      return h("div", { class: "aui-range__day" },
        h("label", { class: "aui-range__label", for: `${id}-${at}` }, word(at)),
        h("input", {
          class: "aui-input", type: "date", id: `${id}-${at}`, name: name && `${name}-${at}`, value, min: min || null, max: max || null, required, disabled,
          "aria-invalid": invalid ? "true" : null, "aria-describedby": invalid ? `${id}-note` : null,
          onchange: (e: Event) => {
            const el = e.currentTarget as HTMLInputElement;
            // On the way to a day: half of it is empty, or the year is 2, 20 and 202 before it is 2026.
            if ((el.validity.badInput || /^0/.test(el.value)) && el.matches(":focus-within")) return;
            commit(el);
          },
          onblur: (e: Event) => {
            const el = e.currentTarget as HTMLInputElement;
            // Half a day is none: what was there before comes back.
            if (el.validity.badInput) el.value = el.getAttribute("value") ?? "";
            else if (el.value !== el.getAttribute("value")) commit(el);
          },
        }));
    };
    return [
      h("span", { class: "aui-field__label", id: `${id}-label` }, label, required && h("span", { class: "aui-field__req", "aria-hidden": "true" }, " *")),
      h("div", { class: "aui-range__days" }, input("from", from), input("to", to)),
      // There before it has words, so that a screen reader reads them when they come.
      h("div", { class: "aui-range__note", id: `${id}-note`, "aria-live": "polite" }, note && h("p", { class: bad ? "aui-field__error" : "aui-field__hint" }, note)),
    ];
  };

  function commit(el: HTMLInputElement): void {
    const root = el.closest<HTMLElement>(".aui-range")!;
    const [from, to] = [...root.querySelectorAll("input")].map((i) => i.value) as [string, string];
    patch(root, inside(from, to));
    onChange?.({ from: from || null, to: to || null }, { ok: !check(from, to) });
  }

  return h("div", {
    class: ["aui-field aui-range", className], role: "group", "aria-labelledby": `${id}-label`, "aria-describedby": `${id}-note`,
  }, inside(day(props.from), day(props.to)));
}
