import { control } from "../core/control.ts";
import { h } from "../core/dom.ts";
import { Icon } from "./Icon.ts";
import { Spinner } from "./Spinner.ts";

export interface ErrorStateLabels {
  errorTitle: string; errorPrefix: string; retry: string; retrying: string; retryFailed: string; details: string;
}
export const ERROR_LABELS: ErrorStateLabels = {
  errorTitle: "Couldn't load this", errorPrefix: "Error: ", retry: "Try again", retrying: "Trying again…",
  retryFailed: "Still not working. Wait a moment and try again.", details: "Details",
};

export interface ErrorStateProps {
  title?: string;
  /** What failed, in the user's words, and whether anything changed. */
  text?: string;
  /** Technical details for support (status, request id), folded away. */
  details?: string;
  /** Shows "Try again": busy until it settles, runs once per press. Throw to keep the error and show the message. */
  retry?: () => void | Promise<void>;
  labels?: Partial<ErrorStateLabels>;
}

/** Something failed: what, whether anything changed, "Try again", folded details. */
export function ErrorState({ title, text, details, retry, labels = {} }: ErrorStateProps): HTMLElement {
  const L = { ...ERROR_LABELS, ...labels };
  const idle = () => [Icon("refresh", 14), L.retry];
  // The button keeps its busy state on itself (aria-busy) and reads itself from the event, so a redraw that keeps
  // the node (patch) keeps working, and a second press while busy does nothing. Not `disabled`: that drops the focus, and
  // putting it back later could take it from where the user is by then.
  const onclick = async (e: Event) => {
    const btn = e.currentTarget as HTMLButtonElement;
    if (!retry || btn.getAttribute("aria-busy") === "true") return;
    const note = btn.parentElement?.querySelector<HTMLElement>(".aui-error__note");
    btn.setAttribute("aria-busy", "true");
    btn.setAttribute("aria-disabled", "true");
    btn.replaceChildren(Spinner(), L.retrying);
    if (note) note.hidden = true;
    let failed: unknown = null;
    try { await retry(); } catch (err) { failed = err ?? new Error(); }
    // A successful retry usually replaces this block. If it's still here, reset the button.
    if (!btn.isConnected) return;
    btn.replaceChildren(...idle());
    btn.removeAttribute("aria-busy");
    btn.removeAttribute("aria-disabled");
    if (failed && note) {
      note.textContent = (failed instanceof Error && failed.message) || L.retryFailed;
      note.hidden = false;
    }
  };
  const btn = h("button", { ...control("input", "retry"), class: "aui-btn aui-btn--ghost aui-error__retry", type: "button", onclick }, idle());
  const note = h("p", { class: "aui-error__note", role: "status", hidden: true });
  return h("div", { class: "aui-error", role: "alert" },
    h("div", { class: "aui-error__main" },
      h("span", { class: "aui-error__chip", "aria-hidden": "true" }, Icon("alert", 18)),
      h("div", {},
        h("p", { class: "aui-error__title" }, h("span", { class: "aui-sr" }, L.errorPrefix), title ?? L.errorTitle),
        text && h("p", { class: "aui-error__text" }, text))),
    retry && h("div", { class: "aui-error__actions" }, btn, note),
    details && h("details", { class: "aui-error__details" }, h("summary", control("input", "error-details"), Icon("chevron", 12), L.details), h("pre", {}, details)));
}
