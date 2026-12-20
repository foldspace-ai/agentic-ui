// A page with one form component (FormApproval, Wizard, FormCanvas, TableCanvas) and what their specs measure on it.
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

export interface Open {
  /** "FormCanvas" or "FormCanvas.Card". */
  name: string;
  /** The data, as code: "FORM_CANVAS_DATA", or "{ ...FORM_CANVAS_DATA, values: {} }". */
  data: string;
  /** More props, as code. calls is an array on the page the callbacks can push to. */
  props?: string;
  mode?: "light" | "dark";
  dir?: "ltr" | "rtl";
  /** A canvas has its own height and scrolls in it. */
  height?: number;
  /** The width of the column it stands in: 412 is a chat. */
  width?: number;
  /** A finger: the larger targets and the 16px text. */
  finger?: boolean;
}

/** Mounts it with the built files, as a page would: window.handle, window.calls. The page has a button before and after it. */
export async function open(page: Page, { name, data, props = "{}", mode = "light", dir = "ltr", height, width, finger }: Open): Promise<void> {
  await page.goto("/tests/fixtures/frame-typing/index.html");
  await page.setContent(`<!doctype html><html lang="en" dir="${dir}"><head><meta name="viewport" content="width=device-width, initial-scale=1"><title>Form</title></head>
    <body style="margin: 8px; background: ${mode === "dark" ? "#14171d" : "#fff"}"><main><button id="before">Before</button>
    <div id="app" ${finger ? 'data-aui-pointer="coarse"' : ""} style="${height ? `height: ${height}px; overflow: auto;` : ""}${width ? `width: ${width}px` : ""}"></div><button id="after">After</button></main></body></html>`);
  await page.addStyleTag({ path: "dist/agentic-ui.css" });
  await page.addScriptTag({ path: "dist/cdn/agentic-ui.js" });
  await page.addScriptTag({ path: "tests/fixtures/.build/components-data.js" });
  await page.evaluate(`window.calls = []; window.handle = AgenticUI.${name}.mount(document.getElementById("app"), { data: ${data}, locale: "en-US", theme: { mode: "${mode}" }, ...(${props}) }); void 0`);
}

/** Safari moves the focus to buttons with Option+Tab. */
export const tabKey = (browserName: string) => (browserName === "webkit" ? "Alt+Tab" : "Tab");

/** Serious and critical accessibility issues. */
export async function issues(page: Page): Promise<string[]> {
  // Once nothing moves: a card that is still fading in has another contrast.
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))));
  const r = await new AxeBuilder({ page }).include("#app").analyze();
  return r.violations.filter((v) => v.impact === "serious" || v.impact === "critical").flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")}`));
}

/** What a narrow page would show: a page that scrolls sideways, and what is under the 44px a finger needs or the 16px iOS doesn't zoom. */
export const phone = (page: Page) => page.evaluate(() => {
  const name = (el: Element) => `${el.tagName.toLowerCase()}.${(el.getAttribute("class") ?? "").split(" ").pop()}`;
  const shown = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)].filter((el) => el.offsetParent !== null);
  return {
    sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    small: shown("#app :is(button, a[href], select, textarea, summary, [role=switch], input:not([type=checkbox], [type=radio]))")
      .map((el) => ({ el, r: el.getBoundingClientRect() })).filter(({ r }) => r.height < 43.5 || r.width < 43.5).map(({ el, r }) => `${name(el)} ${Math.round(r.width)}x${Math.round(r.height)}`),
    zooms: shown("#app :is(select, textarea, input:not([type=checkbox], [type=radio]))").filter((el) => parseFloat(getComputedStyle(el).fontSize) < 16).map(name),
  };
});

/** Text that is cut off and has no title with the whole of it. */
export const cutOff = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>("#app *")]
  .filter((el) => el.offsetParent !== null && !el.closest(".aui-sr") && getComputedStyle(el).overflowX !== "visible" && !/auto|scroll/.test(getComputedStyle(el).overflowX)
    && !["INPUT", "SELECT", "TEXTAREA"].includes(el.tagName) && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()) && el.scrollWidth > el.clientWidth + 1 && !el.closest("[title]"))
  .map((el) => el.textContent!.trim().slice(0, 40)));
