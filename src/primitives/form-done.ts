// The one line a form leaves in the chat (internal: Confirm, FormApproval and Wizard), in the look of a Receipt.
import { h, type Child } from "../core/dom.ts";
import type { RenderContext } from "../core/types.ts";
import { Icon } from "./Icon.ts";

/** The answer went through: what is true now, one line on it, and the link to what was made. */
export const doneLine = (title: Child, text: Child, link: Child): Child => h("div", { class: "aui-formdone" },
  h("span", { class: "aui-receipt__icon", "aria-hidden": "true" }, Icon("check", 14)),
  h("div", { class: "aui-receipt__body" }, title, text),
  link);

export const cancelledLine = (text: string): Child => h("div", { class: "aui-formdone", "data-cancelled": "" },
  h("span", { class: "aui-receipt__icon", "aria-hidden": "true" }, Icon("x", 14)),
  h("span", {}, text));

/** The words of ShowMore (showAll, showLess, notShown), from the component's own labels. */
export const moreWords = (ctx: RenderContext<any, any, any>) => {
  const word = (key: string) => (values: Record<string, unknown>) => ctx.label(key, Object.fromEntries(Object.entries(values).map(([k, n]) => [k, typeof n === "number" ? ctx.format.number(n) : n])));
  return { showAll: word("showAll"), showLess: word("showLess"), notShown: word("notShown") };
};
