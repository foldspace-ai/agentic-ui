// For the browser tests of the cards that show records: one component on the page, and what each of them must hold.
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/** Safari moves the focus to links and buttons with Option+Tab. */
export const tabKey = (browserName: string) => (browserName === "webkit" ? "Alt+Tab" : "Tab");
export const PHONE = { viewport: { width: 375, height: 812 }, hasTouch: true, deviceScaleFactor: 2 };

interface Options {
  /** The example of ./testing. Default: default. */
  example?: string;
  /** Callbacks to note in window.calls. */
  on?: string[];
  /** What those callbacks return. */
  returns?: unknown;
}

/** Mounts a component with its example data (or `props.data`). */
export async function open(page: Page, name: string, props: object = {}, { example = "default", on = [], returns }: Options = {}) {
  await page.goto("/tests/fixtures/static/blank.html");
  await page.evaluate(async ({ name, props, example, on, returns }) => {
    const w = window as any;
    const lib = await import("/dist/cdn/agentic-ui-inline.mjs" as string);
    const { fixtures } = await import("/dist/testing.js" as string);
    const box = document.body.appendChild(document.createElement("div"));
    box.id = "box";
    document.head.insertAdjacentHTML("beforeend", '<meta name="viewport" content="width=device-width">');
    if ((props as any).dir) document.documentElement.dir = (props as any).dir;
    w.calls = [];
    const callbacks = Object.fromEntries(on.map((k) => [k, (d: unknown) => { w.calls.push([k, d]); return returns; }]));
    w.handle = lib[name].mount(box, { ...fixtures[name][example], locale: "en-US", theme: { motion: "none" }, ...props, ...callbacks });
  }, { name, props, example, on, returns });
  await expect(page.locator("#box .aui-card, #box .aui-receipt").first()).toBeVisible();
}
export const calls = (page: Page) => page.evaluate(() => (window as any).calls as [string, any][]);

/** axe: nothing serious or critical. */
export async function axe(page: Page) {
  const r = await new AxeBuilder({ page }).include("#box").analyze();
  return r.violations.filter((v) => v.impact === "serious" || v.impact === "critical").flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")}`));
}

/** On a phone: what is smaller than a finger, and a page that scrolls sideways. */
export const tooSmall = (page: Page) => page.evaluate(() => {
  const root = document.querySelector("#box .aui")!;
  const out = [...root.querySelectorAll<HTMLElement>("a[href], button, input")].filter((el) => el.offsetParent !== null)
    .map((el) => [el.className || el.tagName, el.getBoundingClientRect()] as const).filter(([, r]) => r.height < 43.9 || r.width < 43.9).map(([c, r]) => `${c} ${r.width}x${r.height}`);
  return document.documentElement.scrollWidth > document.documentElement.clientWidth ? [...out, "the page scrolls sideways"] : out;
});

/** The card in a column of this width: what is cut off, or sticks out of it. Text cut with "…" has its full text in `title`. */
export const cutOff = (page: Page, width: number) => page.evaluate(async (width) => {
  document.getElementById("box")!.style.width = `${width}px`;
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const card = document.querySelector("#box .aui-card")!.getBoundingClientRect();
  return [...document.querySelectorAll<HTMLElement>("#box .aui-card *")].filter((el) => !el.closest("svg, .aui-sr") && el.getClientRects().length).flatMap((el) => {
    const r = el.getBoundingClientRect(), name = String(el.className || el.tagName);
    if (r.left < card.left - 1 || r.right > card.right + 1) return [`${name} sticks out`];
    return el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== "visible" && !el.title && !el.closest("[aria-hidden=true]") ? [`${name} is cut`] : [];
  });
}, width);

/** The focus is visible. */
export const ring = (page: Page) => page.evaluate(() => {
  const el = document.activeElement!, s = getComputedStyle(el);
  return el !== document.body && el.matches(":focus-visible") && ((s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== "none");
});

/** In a chat the chat is the only thing that scrolls up and down: the parts of a card that have a scroll bar of their own. */
export const innerScroll = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>("#box .aui *")]
  .filter((el) => /auto|scroll/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 1 && !el.matches("textarea, select, [role=listbox]"))
  .map((el) => `${el.tagName.toLowerCase()}.${el.className}`));

