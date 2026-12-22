import { control } from "../core/control.ts";
import { h } from "../core/dom.ts";
import { uid } from "../core/ids.ts";
import { Icon } from "./Icon.ts";
import { valueOf } from "./TextField.ts";
import { words, type Words } from "./words.ts";

export const SEARCH_FIELD_LABELS = {
  /** The button that empties it. */
  clear: "Clear the search",
  /** Read out as the list gets shorter. {found}, {total} */
  found: "{found} of {total}",
};

export interface SearchFieldProps {
  /** Its name: "Search 9 items". Shown in the empty field too, unless there is a placeholder. */
  label: string;
  /** What it holds. Pass what onInput gave, so that setting it to "" empties the field. */
  value?: string;
  placeholder?: string;
  /** Every change, also when the user clears it. */
  onInput?(value: string): void;
  /** How many the search left, while there is something in it. Read out, not shown: the list shows it. */
  found?: number;
  total?: number;
  /** Shown under the field in the error color; sets aria-invalid. */
  error?: string;
  disabled?: boolean;
  labels?: Words<typeof SEARCH_FIELD_LABELS>;
  className?: string;
  /** More attributes and on<event> handlers of the input ("aria-controls", onkeydown). */
  attrs?: Record<string, unknown>;
}

/** The box over a list that filters it as the user types. */
export function SearchField({ label, value, placeholder, onInput, found, total, error, disabled, labels, className, attrs }: SearchFieldProps): HTMLElement {
  const word = words(SEARCH_FIELD_LABELS, labels);
  const note = error ? uid("aui-search") : null;
  const empty = (input: HTMLInputElement) => {
    input.value = "";
    onInput?.("");
  };
  return h("div", { class: ["aui-search", error && "aui-field--invalid", className] },
    h("div", { class: "aui-search__box" },
      Icon("search", 15),
      h("input", {
        // The placeholder is never empty: while it shows, the button to clear hides (in the stylesheet).
        ...control("input", "search"), type: "search", value: value ?? null, placeholder: placeholder || label, "aria-label": label, disabled,
        autocomplete: "off", spellcheck: "false", enterkeyhint: "search", "aria-invalid": error ? "true" : null, "aria-describedby": note, ...attrs,
        class: ["aui-input aui-search__input", attrs?.class].filter(Boolean).join(" "),
        oninput: (e: Event) => onInput?.(valueOf(e)),
        onkeydown: (e: KeyboardEvent) => {
          (attrs?.onkeydown as ((e: KeyboardEvent) => void) | undefined)?.(e);
          const input = e.currentTarget as HTMLInputElement;
          if (e.key !== "Escape" || e.isComposing || !input.value) return;
          // Only the search: the dialog or the panel around it stays open.
          e.preventDefault();
          e.stopPropagation();
          empty(input);
        },
      }),
      !disabled && h("button", {
        ...control("input", "search", "clear"),
        class: "aui-search__clear", type: "button", "aria-label": word("clear"), title: word("clear"),
        onclick: (e: Event) => {
          const input = (e.currentTarget as HTMLElement).parentElement!.querySelector("input")!;
          empty(input);
          input.focus();
        },
      }, Icon("x", 13))),
    error && h("p", { class: "aui-field__error", id: note }, error),
    h("span", { class: "aui-sr", role: "status" }, found != null && word("found", { found, total: total ?? "" })));
}
