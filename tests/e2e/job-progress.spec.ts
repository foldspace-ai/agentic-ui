// JobProgress in a browser: the keyboard keeps its place through the stop question, a failure and the job's end; a key
// still held down never presses the next button; a phone; right to left; light and dark.
import { expect, test, type Page } from "@playwright/test";

const JOB = `{ title: "Importing contacts", status: "running", done: 1240, total: 3000, unit: "rows", jobNoun: "import", steps: [
  { id: "read", label: "Read the file", status: "done", detail: "3,000 rows" },
  { id: "import", label: "Import contacts", status: "running", detail: "1,240 of 3,000" },
  { id: "notify", label: "Notify contact owners", status: "pending" }] }`;
const DONE = `{ ...JOB, title: "Contacts imported", status: "done", done: 3000, link: { label: "Open contacts", href: "#contacts" } }`;
const PARTIAL = `{ ...JOB, title: "Contacts imported", status: "partial", done: 3000, failed: 12, link: { label: "Open contacts", href: "#contacts" }, reportHref: "data:text/csv,row", summary: "12 rows have no email." }`;

const open = async (page: Page, props: string, attrs = "") => {
  await page.goto("/tests/fixtures/frame-typing/index.html");
  await page.setContent(`<div id="app" ${attrs}></div>`);
  await page.addStyleTag({ path: "dist/agentic-ui.css" });
  await page.addScriptTag({ path: "dist/cdn/agentic-ui.js" });
  await page.evaluate(`window.calls = []; window.JOB = ${JOB}; window.job = AgenticUI.JobProgress.mount(app, { locale: "en-US", ${props} }); undefined`);
};
const calls = (page: Page) => page.evaluate("window.calls");
const focused = (page: Page) => page.evaluate(() => document.activeElement?.className ?? "");
/** The app answers when the test says so: a fixed wait can be over before a busy machine looks. */
const WAIT = "await new Promise((r) => { window.answer = r; });";
const answer = (page: Page) => page.evaluate("answer()");

test("Cancel asks in place: the focus is on Keep going, Escape goes back to Cancel, and nothing is stopped", async ({ page }) => {
  await open(page, `data: JOB, onCancel: () => { calls.push("cancel"); }`);
  await page.locator(".aui-job__cancel").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".aui-job__keepGoing")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator(".aui-job__cancel")).toBeFocused();
  expect(await calls(page)).toEqual([]);
});

test("Enter held down on Cancel opens the question and presses nothing in it; a new press is the user's", async ({ page }) => {
  await open(page, `data: JOB, onCancel: () => { calls.push("cancel"); }`);
  await page.locator(".aui-job__cancel").focus();
  for (let i = 0; i < 4; i++) await page.keyboard.down("Enter");
  await expect(page.locator(".aui-job__keepGoing")).toBeFocused();
  await page.keyboard.up("Enter");
  await page.keyboard.press("Enter");
  await expect(page.locator(".aui-job__cancel")).toBeFocused();
  expect(await calls(page)).toEqual([]);
});

test("a stop that fails puts the focus on the message, and the job goes on; one that works puts it on the outcome", async ({ page }) => {
  await open(page, `data: JOB, onCancel: async () => { calls.push("cancel"); ${WAIT} if (calls.length === 1) throw new Error("The last batch is being written"); }`);
  const stop = async () => {
    await page.locator(".aui-job__cancel").click();
    await page.locator(".aui-job__stop").focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".aui-job__stop")).toBeDisabled();
  };
  await stop();
  await answer(page);
  await expect(page.locator(".aui-job__error")).toHaveText("The last batch is being written");
  await expect(page.locator(".aui-job__error")).toBeFocused();
  await expect(page.locator(".aui-job")).toHaveAttribute("data-status", "running");
  await stop();
  await answer(page);
  await expect(page.locator(".aui-job")).toHaveAttribute("data-status", "cancelled");
  await expect(page.locator(".aui-job__result")).toBeFocused();
  expect(await calls(page)).toEqual(["cancel", "cancel"]);
});

test("the job ends while the focus is on Cancel: it goes to the outcome, and the next Tab to its button", async ({ page, browserName }) => {
  await open(page, `data: JOB, onCancel() {}`);
  await page.locator(".aui-job__cancel").focus();
  await page.evaluate(`job.update({ data: ${DONE} })`);
  await expect(page.locator(".aui-job__result")).toBeFocused();
  await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
  await expect(page.locator(".aui-job__link")).toBeFocused();
});

test("updates leave the user where they are: the focus elsewhere on the page, and the steps they opened", async ({ page }) => {
  await open(page, `data: ${DONE}`);
  await page.locator(".aui-job__toggle").click();
  await expect(page.locator(".aui-job__steps")).toBeVisible();
  await page.evaluate(`job.update({ data: { ...${DONE}, summary: "3,000 contacts are in." } })`);
  await expect(page.locator(".aui-job__steps")).toBeVisible();
  await page.evaluate(`document.body.insertAdjacentHTML("beforeend", "<input id=chat>"); chat.focus(); job.update({ data: JOB }); job.update({ data: ${PARTIAL} });`);
  await expect(page.locator("#chat")).toBeFocused();
});

test("an update in the same moment as the click leaves the steps as the user put them (the toggle event comes later)", async ({ page }) => {
  await open(page, `data: ${DONE}`);
  for (const shown of [true, false]) {
    const after = await page.evaluate(`document.querySelector(".aui-job__toggle").click(); job.update({ data: { ...${DONE}, summary: "Shown: ${shown}" } }); document.querySelector(".aui-job__fold").open`);
    expect(after).toBe(shown);
    await page.evaluate("new Promise((r) => setTimeout(r, 50))");
    expect(await page.locator(".aui-job__steps").isVisible()).toBe(shown);
  }
});

test("Retry: busy while it starts, then the job runs again with the focus on the button that stops it", async ({ page }) => {
  await open(page, `data: ${PARTIAL}, onCancel() {}, onRetryJob: async () => { calls.push("retry"); ${WAIT} }`);
  const retry = page.locator(".aui-job__retry");
  await expect(retry).toHaveText("Retry 12 failed rows");
  await retry.focus();
  await page.keyboard.press("Enter");
  await expect(retry).toBeDisabled();
  await answer(page);
  await expect(page.locator(".aui-job")).toHaveAttribute("data-status", "running");
  await expect(page.locator(".aui-job__cancel")).toBeFocused();
  expect(await calls(page)).toEqual(["retry"]);
});

test("the clock ticks while the job runs, without a redraw, and stops when it ends", async ({ page }) => {
  await open(page, `data: { ...JOB, startedAt: Date.now() - 5000 }, onCancel() {}`);
  const time = page.locator(".aui-job__time b");
  const first = await time.textContent();
  await page.evaluate(() => { (document.querySelector(".aui-job__cancel") as HTMLElement).focus(); });
  await expect(time).not.toHaveText(first!, { timeout: 5000 });
  expect(await focused(page)).toContain("aui-job__cancel");
  await page.evaluate(`job.update({ data: { ...${DONE}, startedAt: Date.now() - 9000, finishedAt: Date.now() } })`);
  await expect(page.locator(".aui-job__time")).toHaveText("Took 9 s");
  await page.waitForTimeout(1300);
  await expect(page.locator(".aui-job__time")).toHaveText("Took 9 s");
});

test.describe("a phone", () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });

  test("nothing sideways, targets of 44px, stacked buttons with the main one first", async ({ page }) => {
    for (const data of ["JOB", DONE, PARTIAL]) {
      await open(page, `data: ${data}, size: "compact", onCancel() {}, onRetryJob() {}`);
      for (const asking of data === "JOB" ? [false, true] : [false]) {
        if (asking) await page.locator(".aui-job__cancel").click();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
        const small = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".aui-job :is(a, button, summary)")]
          .map((el) => [el.textContent, Math.round(el.getBoundingClientRect().height * 100) / 100] as const).filter(([, h]) => h < 44));
        expect(small).toEqual([]);
      }
      const first = { JOB: ".aui-job__stop", [DONE]: ".aui-job__link", [PARTIAL]: ".aui-job__retry" }[data]!;
      const top = await page.evaluate((first) => {
        const y = (el: Element) => el.getBoundingClientRect().top;
        return [...document.querySelectorAll(".aui-job__actions > :is(a, button)")].every((el) => y(el) >= y(document.querySelector(first)!));
      }, first);
      expect(top, `${first} is first`).toBe(true);
    }
  });
});

test("in a narrow chat the two buttons of a partly done job are stacked, the main one first; with room they are side by side", async ({ page }) => {
  for (const [width, stacked] of [[380, true], [600, false]] as const) {
    await open(page, `data: ${PARTIAL}, size: "full", onRetryJob() {}`, `style="width:${width}px"`);
    const [retry, report] = await Promise.all([".aui-job__retry", ".aui-job__download"].map(async (s) => (await page.locator(s).boundingBox())!));
    expect(retry!.y < report!.y, `${width}px`).toBe(stacked);
    if (!stacked) expect(retry!.x).toBeGreaterThan(report!.x);
  }
});

test.describe("in a chat of 412px", () => {
  const chat = (page: Page, props: string) => open(page, `size: "compact", ${props}`, `style="width:412px"`);
  const height = async (page: Page, sel: string) => Math.round((await page.locator(sel).boundingBox())!.height * 100) / 100;

  test("40 steps open five on a page, at the step the job is at; nothing scrolls in the card, the buttons stay in view and the keyboard gets there", async ({ page }) => {
    await chat(page, `onCancel() {}, data: { ...JOB, steps: Array.from({ length: 40 }, (_, i) => ({ id: "s" + i, label: "Step number " + (i + 1), status: i < 29 ? "done" : i === 29 ? "running" : "pending" })) }`);
    const toggle = page.locator(".aui-job__toggle");
    await toggle.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".aui-job__steps")).toBeVisible();
    await expect(page.locator(".aui-job__step")).toHaveCount(5);
    await expect(page.locator(".aui-job__fold .aui-pager [role=status]")).toHaveText("26–30 of 40");
    expect(await height(page, ".aui-job__card")).toBeLessThanOrEqual(450);
    expect(await page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".aui *")].filter((el) => /auto|scroll/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 1).length)).toBe(0);
    await expect(page.locator('[aria-current="step"]')).toBeInViewport();
    await expect(page.locator(".aui-job__cancel")).toBeInViewport();
    await expect(toggle).toBeFocused();
    await page.evaluate("job.update({ data: { ...job.props.data, done: 1300 } })");
    await expect(page.locator('[aria-current="step"]')).toBeInViewport();
  });

  test("stopping it works the same: the focus goes to the question, then to the outcome", async ({ page }) => {
    await chat(page, `data: JOB, onCancel: async () => { ${WAIT} }`);
    await page.locator(".aui-job__cancel").focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".aui-job__keepGoing")).toBeFocused();
    await page.locator(".aui-job__stop").focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".aui-job__stop")).toBeDisabled();
    await answer(page);
    await expect(page.locator(".aui-job__result")).toBeFocused();
    await expect(page.locator(".aui-job__result")).toContainText("Stopped at 1,240 of 3,000 rows");
  });

  test("the two buttons: side by side where they fit, else the second one under the first, and both whole", async ({ page }) => {
    for (const [spacing, stacked] of [["-.02em", false], [".08em", true]] as const) {
      await chat(page, `onRetryJob() {}, data: ${PARTIAL}`);
      await page.addStyleTag({ content: `.aui .aui-job__actions > * { letter-spacing: ${spacing} !important; }` });
      const [retry, report, card] = await Promise.all([".aui-job__retry", ".aui-job__download", ".aui-job__card"].map(async (s) => (await page.locator(s).boundingBox())!));
      if (stacked) expect(report!.y + report!.height, spacing).toBeLessThanOrEqual(retry!.y);
      else expect(retry!.y, spacing).toBeCloseTo(report!.y, 0); // a browser may round them apart
      for (const b of [retry!, report!]) {
        expect(b.x).toBeGreaterThanOrEqual(card!.x);
        expect(b.x + b.width).toBeLessThanOrEqual(card!.x + card!.width);
      }
      expect(card!.height).toBeLessThanOrEqual(450);
    }
  });

  test("the failed rows come five on a page, and the card keeps to the chat's height on every one", async ({ page }) => {
    await chat(page, `onRetryJob() {}, data: { ...${PARTIAL}, failures: Array.from({ length: 42 }, (_, i) => ({ id: "r" + i, label: "Row " + (i + 1), reason: "No email address" })) }`);
    const first = await height(page, ".aui-job__card");
    expect(first).toBeLessThanOrEqual(450);
    await expect(page.locator(".aui-more__btn")).toHaveCount(0);
    // To the last page, which has two rows: as tall as the others. The arrow keeps the focus on the way.
    const next = page.locator(".aui-job__failures .aui-pager__next");
    await next.focus();
    for (let i = 0; i < 7; i++) await page.keyboard.press("Enter");
    await expect(next).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator(".aui-job__failures .aui-pager [role=status]")).toHaveText("41–42 of 42");
    await expect(page.locator(".aui-job__failure")).toHaveCount(2);
    expect(Math.abs(await height(page, ".aui-job__card") - first)).toBeLessThan(1);
  });
});

test("right to left: the bar fills from the right, the marks are on the right, the numbers are in the locale", async ({ page }) => {
  await open(page, `data: JOB, dir: "rtl", locale: "he-IL", onCancel() {}`);
  const m = await page.evaluate(() => {
    const box = (s: string) => document.querySelector(s)!.getBoundingClientRect();
    return { bar: box(".aui-job__bar").right, fill: box(".aui-job__fill").right, mark: box(".aui-job__mark").left, label: box(".aui-job__stepLabel").right, cancel: box(".aui-job__cancel").left, hint: box(".aui-job__hint").left };
  });
  expect(Math.abs(m.bar - m.fill)).toBeLessThan(1);
  expect(m.mark).toBeGreaterThanOrEqual(m.label);
  expect(m.cancel).toBeLessThan(m.hint);
  await expect(page.locator(".aui-job__count")).toContainText(new Intl.NumberFormat("he-IL").format(1240));
});

test("high contrast: the bar shows how far the job is, in every status", async ({ page, browserName }) => {
  test.skip(browserName === "webkit", "Safari has no forced-colors mode");
  await page.emulateMedia({ forcedColors: "active", colorScheme: "dark" });
  for (const data of ["JOB", DONE, PARTIAL, `{ ...JOB, status: "failed", error: "Stopped" }`]) {
    await open(page, `data: ${data}`);
    const [fill, bar] = await page.locator(".aui-job__bar").evaluate((b) => [b.firstElementChild!, b].map((el) => getComputedStyle(el).backgroundColor));
    expect(fill, data).not.toBe(bar);
    expect(fill, data).not.toBe("rgb(0, 0, 0)");
  }
});

for (const mode of ["light", "dark"] as const) {
  test(`${mode}: failed items are striped, and every text stands out from what is behind it`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, `data: ${PARTIAL}, theme: { mode: "${mode}" }, onRetryJob() {}`);
    expect(await page.locator(".aui-job__fail").evaluate((el) => getComputedStyle(el).backgroundImage)).toContain("repeating-linear-gradient");
    const weak = await page.evaluate(() => {
      const canvas = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true })!;
      const layers = (el: Element | null): string[] => (el ? [...layers(el.parentElement), getComputedStyle(el).backgroundColor] : ["#fff"]);
      const light = (colors: string[]) => {
        for (const c of colors) { canvas.fillStyle = c; canvas.fillRect(0, 0, 1, 1); }
        const [r, g, b] = [...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
      };
      return [...document.querySelectorAll(".aui-job :is(h3, p, b, a, button, .aui-job__count, .aui-job__time, .aui-job__key span, .aui-job__stepLabel, .aui-job__stepDetail, .aui-job__stepTag)")].flatMap((el) => {
        const behind = layers(el), a = light(behind), b = light([...behind, getComputedStyle(el).color]);
        const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        return ratio < 4.5 ? [`${el.className || el.tagName} "${el.textContent}" ${ratio.toFixed(2)}`] : [];
      });
    });
    expect(weak).toEqual([]);
  });
}
