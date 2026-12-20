import { createFormat } from "../core/format.ts";
import { h, patch, type Child } from "../core/dom.ts";
import { uid } from "../core/ids.ts";

export interface TabItem {
  id: string;
  label: string;
  /** How many there are behind it. */
  count?: number;
  disabled?: boolean;
}

export interface TabsProps {
  /** What the tabs choose between, for a screen reader ("Invoices"). */
  label: string;
  tabs: TabItem[];
  /** The id of the tab that is on. Without one, or with one that can't be picked: the first that can. */
  selected?: string | null;
  onSelect?(id: string): void;
  /** Draws what is under the tabs, for the one that is on. Without it, draw that yourself (see controls). */
  panel?(id: string): Child;
  /** The id of your own element that the tabs change, when there is no panel. */
  controls?: string;
  locale?: string;
  className?: string;
}

/** One of a few views. The arrow keys move between the tabs; Tab goes on to what is under them. */
export function Tabs(props: TabsProps): HTMLElement {
  const { label, onSelect, panel, locale, className } = props;
  const id = uid("aui-tabs"), seen = new Set<string>();
  const tabs = (Array.isArray(props.tabs) ? props.tabs : []).filter((t) =>
    t && typeof t.id === "string" && t.id && typeof t.label === "string" && !seen.has(t.id) && !!seen.add(t.id));
  const free = tabs.filter((t) => !t.disabled);
  const controls = panel ? `${id}-panel` : props.controls;

  const inside = (on: string | undefined): Child[] => [
    h("div", { class: "aui-tabs__list", tabindex: "-1", role: "tablist", "aria-label": label, onkeydown: (e: KeyboardEvent) => {
      const tab = (e.target as HTMLElement).closest<HTMLElement>("[role=tab]");
      if (!tab || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const ahead = getComputedStyle(tab).direction === "rtl" ? "ArrowLeft" : "ArrowRight";
      const at = free.findIndex((t) => t.id === tab.dataset.id);
      const to = e.key === "Home" ? 0 : e.key === "End" ? free.length - 1
        : e.key === "ArrowLeft" || e.key === "ArrowRight" ? (at + (e.key === ahead ? 1 : -1) + free.length) % free.length : -1;
      if (to < 0) return;
      e.preventDefault();
      pick(e.currentTarget as HTMLElement, free[to]!.id);
    } }, tabs.map((t, i) => h("button", {
      key: t.id, class: "aui-tabs__tab", type: "button", role: "tab", id: `${id}-${i}`, "data-id": t.id,
      "aria-selected": String(t.id === on), "aria-disabled": t.disabled ? "true" : null, "aria-controls": controls, tabindex: t.id === on ? "0" : "-1",
      onclick: (e: Event) => { if (!t.disabled) pick((e.currentTarget as HTMLElement).parentElement!, t.id); },
    }, t.label, Number.isFinite(t.count) && h("span", { class: "aui-tabs__count aui-num" }, createFormat(locale!).number(t.count!))))),
    panel && on !== undefined && h("div", { class: "aui-tabs__panel", role: "tabpanel", id: controls, "aria-labelledby": `${id}-${tabs.findIndex((t) => t.id === on)}` }, panel(on)),
  ];

  function pick(list: HTMLElement, next: string): void {
    const now = [...list.children].find((t) => t.getAttribute("aria-selected") === "true") as HTMLElement | undefined;
    if (now?.dataset.id !== next) patch(list.parentElement!, inside(next));
    const tab = [...list.children].find((t) => (t as HTMLElement).dataset.id === next) as HTMLElement;
    tab.focus({ preventScroll: true });
    // In the list only: the page stays where it is.
    const a = tab.getBoundingClientRect(), b = list.getBoundingClientRect();
    if (a.left < b.left) list.scrollLeft += a.left - b.left;
    else if (a.right > b.right) list.scrollLeft += a.right - b.right;
    if (now?.dataset.id !== next) onSelect?.(next);
  }

  return h("div", { class: ["aui-tabs", className] }, inside((free.find((t) => t.id === props.selected) ?? free[0])?.id));
}
