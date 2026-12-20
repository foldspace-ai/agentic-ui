// The chat is the starting size: in a chat column of 412 px every example of every component is 450 px high at most, so the
// question it answers stays in view. A finger gets 44 px targets there, a mouse 32. Wider, it shows more, and nothing is lost.
// A canvas stands beside the chat: its card is what the chat shows.
import { expect, test, type Page } from "@playwright/test";
import { COMPONENTS } from "./components.ts";

const IN_CHAT = COMPONENTS.filter((name) => !COMPONENTS.includes(`${name}.Card`));
const CHAT = 412, EXPANDED = 552, PAGE = 720, MAX_HEIGHT = 450;

const open = async (page: Page, component: string, width: number, query = "") => {
  await page.setViewportSize({ width: width + 48, height: 740 });
  await page.goto(`/tests/fixtures/every/?c=${component}&width=${width}${query}`);
  await page.waitForFunction(() => (window as any).ready);
  await settled(page);
};
const settled = (page: Page) => page.evaluate(async () => {
  await document.fonts.ready;
  for (let i = 0; i < 4; i++) await new Promise((r) => requestAnimationFrame(r)); // it has heard of its width
});
const resize = async (page: Page, width: number) => {
  await page.setViewportSize({ width: width + 48, height: 740 });
  await page.evaluate((w) => document.querySelectorAll<HTMLElement>("#app > section > :last-child").forEach((el) => { el.style.width = `${w}px`; }), width);
  await settled(page);
};

/** What sticks out of the card, or is cut off in it without a way to read it. */
const outside = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".aui *")].flatMap((el) => {
  if (!el.checkVisibility() || !el.getClientRects().length || el.closest(".aui-sr, [aria-hidden='true'], svg")) return [];
  const what = `${el.closest("#app > section")!.id}: ${el.tagName} ${el.className} "${(el.textContent ?? "").trim().slice(0, 30)}"`;
  const s = getComputedStyle(el), text = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
  if (text && /hidden|clip/.test(s.overflowX + s.overflowY) && !(s.textOverflow === "ellipsis" && el.title) && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)) return [`cut off: ${what}`];
  let box: HTMLElement | null = el.parentElement;
  while (box && !box.matches(".aui") && !/auto|scroll|hidden|clip/.test(getComputedStyle(box).overflowX)) box = box.parentElement;
  const a = el.getBoundingClientRect(), b = box!.getBoundingClientRect();
  return /visible/.test(getComputedStyle(box!).overflowX) && (a.right > b.right + 1 || a.left < b.left - 1) ? [`sticks out: ${what}`] : [];
}));
const targets = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".aui :is(.aui-btn:not(.aui-btn--link), input:not([type=checkbox], [type=radio], [type=file]), select)")]
  .filter((el) => el.getClientRects().length && !el.closest(".aui-sr"))
  .map((el) => ({ what: `${el.closest("#app > section")!.id}: ${el.tagName} ${el.className}`, height: el.getBoundingClientRect().height, font: parseFloat(getComputedStyle(el).fontSize), field: !el.matches("button, a") })));

for (const component of IN_CHAT) {
  test.describe(component, () => {
    test(`in the chat (${CHAT} px): every example is ${MAX_HEIGHT} px high at most, nothing is cut off or sticks out`, async ({ page }) => {
      await open(page, component, CHAT);
      const heights = await page.evaluate(() => [...document.querySelectorAll("#app > section")].map((s) => ({ example: s.id, height: Math.round(s.querySelector(".aui")!.getBoundingClientRect().height) })));
      expect(heights.length).toBeGreaterThanOrEqual(4);
      expect(heights.filter((x) => x.height > MAX_HEIGHT)).toEqual([]);
      expect(await outside(page)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), "sideways scroll").toBeLessThanOrEqual(0);
    });

    test("a mouse gets buttons and fields of 28 to 38 px there, a finger 44 px and text of 16 px in a field", async ({ page }) => {
      await open(page, component, CHAT);
      expect((await targets(page)).filter((x) => x.height < 27.9 || x.height > 38.1)).toEqual([]);
      await open(page, component, CHAT, "&pointer=coarse");
      expect((await targets(page)).filter((x) => x.height < 43.9 || (x.field && x.font < 16))).toEqual([]);
      expect(await outside(page)).toEqual([]);
    });

    test(`it grows with the agent (${EXPANDED} px) and the page (${PAGE} px): nothing cut off, and compact again when it narrows`, async ({ page }) => {
      await open(page, component, CHAT);
      const size = () => page.evaluate(() => [...new Set([...document.querySelectorAll(".aui[data-size]")].map((el) => el.getAttribute("data-size")))]);
      for (const [width, is] of [[EXPANDED, "compact"], [PAGE, "full"], [CHAT, "compact"]] as const) {
        await resize(page, width);
        expect(await size(), `${width} px`).toEqual([is]);
        expect(await outside(page), `${width} px`).toEqual([]);
      }
    });
  });
}
