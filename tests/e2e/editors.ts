// For the browser tests of the canvases the user writes in: one on the page, and what each of them must hold.
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/** Safari moves the focus to links and buttons with Option+Tab. */
export const tabKey = (browserName: string) => (browserName === "webkit" ? "Alt+Tab" : "Tab");
export const PHONE = { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };

interface Options {
  /** The example of ./testing. Default: default. */
  example?: string;
  /** Callbacks to note in window.calls (the app keeps nothing: the canvas holds its own data). */
  on?: string[];
  /** What a callback answers with, after it is noted: a value, or { error } to throw it. */
  answers?: Record<string, unknown>;
  /** The app passes `data` and keeps what it passed: it doesn't echo the user's changes. Default: defaultData. */
  controlled?: boolean;
  /** The canvas's height in px, as its panel gives it. */
  height?: number;
}

/** Mounts a canvas with its example data and what else it gets. */
export async function open(page: Page, name: string, props: object = {}, { example = "default", on = [], answers = {}, height = 800, controlled = false }: Options = {}) {
  await page.goto("/tests/fixtures/forms/?react=19");
  await page.waitForFunction(() => (window as any).ready);
  await page.evaluate(async ({ name, props, example, on, answers, height, controlled }) => {
    const w = window as any;
    const lib = await import("/dist/cdn/agentic-ui-inline.mjs" as string);
    const { fixtures } = await import("/dist/testing.js" as string);
    if ((props as any).dir) document.documentElement.dir = (props as any).dir;
    document.body.style.visibility = "visible"; // the page is laid out but not painted for its own tests
    const box = document.getElementById("box")!;
    if (!name.endsWith(".Card")) box.style.height = `${height}px`;
    const C = name.split(".").reduce((x: any, key) => x[key], lib);
    const { data, ...state } = fixtures[name.split(".")[0]!][example];
    w.calls = [];
    w.answers = answers;
    const callbacks = Object.fromEntries([...on, ...Object.keys(answers)].map((k) => [k, (d: unknown) => {
      w.calls.push([k, d]);
      const answer = w.answers[k];
      if (answer?.error) throw new Error(answer.error);
      return answer;
    }]));
    w.data = data;
    w.handle = C.mount(box, { [controlled ? "data" : "defaultData"]: data, ...state, locale: "en-US", theme: { motion: "none" }, ...props, ...callbacks });
  }, { name, props, example, on, answers, height, controlled });
  await expect(page.locator("#box .aui > *").first()).toBeVisible();
}
export const calls = (page: Page) => page.evaluate(() => (window as any).calls as [string, any][]);

/** axe: nothing serious or critical, on the canvas or only in a part of it. */
export async function axe(page: Page, part = "#box") {
  const r = await new AxeBuilder({ page }).include(part).analyze();
  return r.violations.filter((v) => v.impact === "serious" || v.impact === "critical").flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")}`));
}

/** What is smaller than a finger, a field whose text a phone zooms in on, and a page that scrolls sideways. A row's label is its checkbox's target. */
export const tooSmall = (page: Page) => page.evaluate(() => {
  const root = document.querySelector("#box .aui")!;
  const out = [...root.querySelectorAll<HTMLElement>("a[href], button, input, textarea, select, [contenteditable=true], summary")]
    // A link in a sentence is as high as its line.
    .filter((el) => el.offsetParent !== null && !el.matches("[contenteditable] a")).flatMap((el) => {
    const name = String(el.className || el.tagName), box = (el.matches("[type=checkbox]") ? el.closest("label")! : el).getBoundingClientRect();
    const field = el.matches("input:not([type=checkbox]), textarea, select, [contenteditable=true]");
    return [
      ...(box.height < 43.9 || box.width < 43.9 ? [`${name} ${box.width}x${box.height}`] : []),
      ...(field && parseFloat(getComputedStyle(el).fontSize) < 16 ? [`${name} has text under 16px`] : []),
    ];
  });
  return document.documentElement.scrollWidth > document.documentElement.clientWidth ? [...out, "the page scrolls sideways"] : out;
});

/** The canvas in a column of this width: what is cut off, or sticks out of it. Text cut with "…" has its full text in `title`. */
export const cutOff = (page: Page, width: number) => page.evaluate(async (width) => {
  document.getElementById("box")!.style.width = `${width}px`;
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const all = document.querySelector("#box .aui > *")!.getBoundingClientRect();
  return [...document.querySelectorAll<HTMLElement>("#box .aui > * *")].filter((el) => !el.closest("svg, .aui-sr") && el.getClientRects().length).flatMap((el) => {
    const r = el.getBoundingClientRect(), name = String(el.className || el.tagName);
    // What is in a part that scrolls by itself (code) may be wider than it.
    if (el.parentElement!.closest("[data-scrolls]")) return [];
    if (r.left < all.left - 1 || r.right > all.right + 1) return [`${name} sticks out`];
    return el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== "visible" && !el.matches("input, [data-scrolls]") && !el.title && !el.closest("[aria-hidden=true]") ? [`${name} is cut`] : [];
  });
}, width);

/** The focus is visible. */
export const ring = (page: Page) => page.evaluate(() => {
  const el = document.activeElement!, s = getComputedStyle(el);
  return el !== document.body && el.matches(":focus-visible") && ((s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== "none");
});

/** Tab through the canvas from before it, until the focus is out again: every stop in it, and the ones with no visible focus. */
export async function tabThrough(page: Page, browserName: string) {
  await page.evaluate(() => {
    const stop = (id: string) => { const b = document.createElement("button"); b.id = id; b.textContent = id; return b; };
    document.getElementById("box")!.before(stop("before"));
    document.getElementById("box")!.after(stop("after"));
    document.getElementById("before")!.focus();
  });
  const stops: string[] = [], unseen: string[] = [];
  for (let i = 0; i < 80; i++) {
    await page.keyboard.press(tabKey(browserName));
    const at = await page.evaluate(() => { const el = document.activeElement as HTMLElement; return el.id === "after" ? "after" : `${el.tagName.toLowerCase()} ${/aui-[a-z]+__\w+/.exec(el.className)?.[0] ?? el.className}`; });
    if (at === "after") return { stops, unseen, out: true };
    stops.push(at);
    if (!(await ring(page))) unseen.push(at);
  }
  return { stops, unseen, out: false };
}
