// A button that copies a text (internal: CodeCanvas, EntityCard): the icon turns into a check for a moment, and the words
// are read out. A browser that refuses the clipboard to a frame gets the old way; when that fails too, the button says so.
import { control } from "../core/control.ts";
import { h, patch, type Child } from "../core/dom.ts";
import { Icon } from "./Icon.ts";

interface CopyButtonProps {
  /** What is copied, asked for at the press. */
  text(): string;
  /** The button's name, and what it says afterwards. */
  label: string;
  copied: string;
  failed: string;
  /** The names of the control (src/core/control.ts). */
  control: unknown[];
  className?: string;
  onCopy?(): void;
}
/** How long the check stays. */
const SHOWN = 2000;

/** The old way: a frame without the clipboard permission can still do this. The focus goes back to the button. */
function copyOld(text: string, at: HTMLElement): boolean {
  const field = h<HTMLTextAreaElement>("textarea", { class: "aui-sr", readonly: true, tabindex: "-1", "aria-hidden": "true" });
  field.value = text;
  at.after(field);
  field.select();
  let done = false;
  try { done = document.execCommand("copy"); } catch { /* not there */ }
  field.remove();
  at.focus({ preventScroll: true });
  return done;
}

export function copyButton({ text, label, copied, failed, control: name, className, onCopy }: CopyButtonProps): HTMLElement {
  const inside = (state?: "copied" | "failed"): Child[] => [
    h("button", { ...control("input", ...name), class: "aui-iconbtn aui-copy__button", type: "button", "aria-label": label, title: label, "data-state": state, onclick: (e: Event) => void press(e) },
      Icon(state === "copied" ? "check" : state ? "alert" : "copy", 14)),
    h("span", { class: state === "failed" ? "aui-copy__error" : "aui-sr", role: "status" }, state && (state === "copied" ? copied : failed)),
  ];
  async function press(e: Event): Promise<void> {
    const button = e.currentTarget as HTMLElement, root = button.closest<HTMLElement>(".aui-copy")!, words = text();
    let done = true;
    try { await navigator.clipboard.writeText(words); } catch { done = copyOld(words, button); }
    patch(root, inside(done ? "copied" : "failed"));
    if (done) onCopy?.();
    setTimeout(() => patch(root, inside()), SHOWN);
  }
  return h("span", { class: ["aui-copy", className] }, inside());
}
