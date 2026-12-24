// Every component in every form (JS, inline, tag, React 18 and 19, in StrictMode, in a ThemeProvider, on a server page) is the same
// component: at each width the same size and the same layout, part by part, as the plain JS mount. The components and
// the forms come from the fixture (tests/fixtures/forms), which takes the components from the library's own list.
import { expect, test, type Page } from "@playwright/test";
import { COMPONENTS } from "./components.ts";

type Look = { size: string; width: number; parts: string[] };
const JS = "JS mount";
/** The width a component is full from: a canvas stands beside the chat, a card (also a canvas's) in it. */
const fullFrom = (component: string) => (component.endsWith("Canvas") ? 520 : 640);

async function open(page: Page, react: string) {
  await page.goto(`/tests/fixtures/forms/?react=${react}`);
  await page.waitForFunction(() => (window as any).ready);
  expect(await page.evaluate(() => (window as any).reactVersion)).toMatch(new RegExp(`^${react}\\.`));
  return page.evaluate(() => ({ forms: (window as any).forms as string[], components: (window as any).components as string[] }));
}
const settle = (page: Page) => page.evaluate(() => (window as any).settled());
const look = (page: Page): Promise<Look> => page.evaluate(async () => { await (window as any).settled(); return (window as any).look(); });
const show = (page: Page, form: string, component: string, props: object = {}) => page.evaluate(([f, c, p]) => (window as any).show(f, c, p), [form, component, props] as const);
type Places = { shown: number; height: number; parts: [string, number, number, number, number][] };
const places = (page: Page, more = ""): Promise<Places> => page.evaluate(async (more) => { await (window as any).settled(); return (window as any).places(more); }, more);
/** What moves between the server's first frame and the live component: "nothing by more than 1 px", measured unrounded. */
const moved = (server: Places, live: Places, sides = [0, 1, 2, 3]) => {
  const px = (xs: number[]) => xs.map((x) => Math.round(x * 100) / 100).join(" ");
  if (server.shown !== 1) return [`${server.shown} frames to see`];
  if (Math.abs(server.height - live.height) > 1) return [`${px([server.height])}px high, then ${px([live.height])}px`];
  if (server.parts.length !== live.parts.length) return [`${server.parts.length} parts, then ${live.parts.length}`];
  return live.parts.flatMap(([name, ...now], i) => {
    const [was, ...then] = server.parts[i]!;
    return was !== name || sides.some((k) => Math.abs(now[k]! - then[k]!) > 1) ? [`${was} at ${px(then)}, then ${name} at ${px(now)}`] : [];
  });
};
const column = (page: Page, width: number | null, cls = "") => page.evaluate(([w, cls]) => { const b = document.getElementById("box")!; b.style.width = w === null ? "" : `${w}px`; b.className = cls as string; }, [width, cls] as const);

for (const react of ["19", "18"]) {
  test.describe(`React ${react}`, () => {
    test("the page has every component of the library", async ({ page }) => {
      expect((await open(page, react)).components.sort()).toEqual([...COMPONENTS].sort());
    });

    for (const component of COMPONENTS) test(`${component}: the same size and layout as the JS mount: in windows and in columns of 375 px, 412 px (a chat), around its line, and 1280 px`, async ({ page }) => {
      test.setTimeout(60_000);
      const { forms } = await open(page, react);
      const wrong: string[] = [];
      for (const [place, cls] of [["window", ""], ["column", ""], ["flex row", "flex"], ["flex row of its own", "row"]] as const) {
        for (const width of [375, 412, fullFrom(component) - 1, fullFrom(component), 1280]) {
          await page.setViewportSize({ width: place === "window" ? width : 1400, height: 900 });
          await column(page, place === "window" ? null : width, cls);
          let js!: Look;
          for (const form of [JS, ...forms.filter((f) => f !== JS)]) {
            await show(page, form, component);
            const now = await look(page), where = `${component}, ${form}, a ${width}px ${place}`;
            if (form === JS) {
              js = now;
              expect(js.parts.length, where).toBeGreaterThan(component.endsWith(".Card") || (component.endsWith("Canvas") && width < 520) ? 3 : 5); // the small box: its body, title and line
            }
            // Right from the first drawing. (On a server page the server's frame is still beside it then.)
            if (form !== "React on a server page" && await page.evaluate(() => (window as any).switches())) wrong.push(`${where}: drawn twice`);
            if (now?.size !== (width < fullFrom(component) ? "compact" : "full")) wrong.push(`${where}: ${now?.size}`);
            else if (JSON.stringify(now) !== JSON.stringify(js)) {
              // The first parts that differ, not only the first one: the card alone doesn't say which part of it grew.
              const first = (a: Look, b: Look) => a.parts.filter((p, i) => p !== b.parts[i]).slice(0, 6).join("; ") || `${a.width}px`;
              wrong.push(`${where}: ${first(now, js)}, in JS ${first(js, now)}`);
            }
          }
        }
      }
      expect(wrong).toEqual([]);
    });

    for (const component of COMPONENTS) test(`${component}: resized while open, both ways: one switch 20 px under its line and one 20 px over it, as in JS`, async ({ page }) => {
      test.setTimeout(60_000);
      const { forms } = await open(page, react);
      await page.setViewportSize({ width: 1400, height: 900 });
      const line = fullFrom(component);
      const steps: [number, string][] = [[1280, "full"], [line, "full"], [line - 1, "full"], [line - 20, "full"], [line - 21, "compact"], [375, "compact"], [line, "compact"], [line + 19, "compact"], [line + 20, "full"], [375, "compact"], [1280, "full"]];
      const wrong: string[] = [];
      for (const form of forms) {
        await column(page, steps[0]![0]);
        await show(page, form, component);
        for (const [i, [width, size]] of steps.entries()) {
          await column(page, width);
          const now = await look(page);
          if (now.size !== size || now.width !== width) wrong.push(`${component}, ${form}, step ${i}, ${width}px: ${now.size} at ${now.width}px`);
          const errors = await page.evaluate(() => (window as any).errors.splice(0) as string[]);
          if (errors.length) wrong.push(`${component}, ${form}, step ${i}, ${width}px: ${errors}`);
        }
      }
      expect(wrong).toEqual([]);
    });

    for (const component of COMPONENTS) test(`${component}: a server page doesn't move when it loads: the server's first frame has the live height, title and buttons, at every width and surface`, async ({ page }) => {
      test.setTimeout(60_000);
      await open(page, react);
      const moves: string[] = [];
      for (const width of [320, 412, 519, 520, 639, 640, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        for (const size of [undefined, "auto", "full", "compact"]) {
          const props = size ? { size } : {}, where = `${component}, size ${size}, ${width}px`;
          await page.evaluate(([c, p]) => (window as any).serverFrame(c, p), [component, props] as const);
          const server = await places(page);
          await show(page, "React", component, props);
          const live = await places(page);
          expect(live.parts.length, where).toBeGreaterThan(0);
          moves.push(...moved(server, live).map((m) => `${where}: ${m}`));
        }
      }
      expect(moves).toEqual([]);
    });

    test("a server page with a guide that has no steps, or is finished, doesn't move when it loads", async ({ page }) => {
      await open(page, react);
      const steps = ["One", "Two"].map((title) => ({ id: title, title, done: true }));
      const moves: string[] = [];
      for (const width of [375, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        for (const component of ["OnboardingCanvas", "OnboardingCanvas.Card"]) {
          for (const [state, data] of Object.entries({ "no steps": { title: "Set up", steps: [] }, "no title": { title: "", steps: [] }, finished: { title: "Set up", steps } })) {
            const where = `${component}, ${state}, ${width}px`;
            await page.evaluate(([c, p]) => (window as any).serverFrame(c, p), [component, { data }] as const);
            const server = await places(page);
            await show(page, "React", component, { data });
            // Not the width: a title's box is as wide as the line under it.
            moves.push(...moved(server, await places(page), [0, 1, 3]).map((m) => `${where}: ${m}`));
          }
        }
      }
      expect(moves).toEqual([]);
    });

    for (const component of COMPONENTS) test(`${component}: a server page drawn loading, empty or with an error doesn't move when it loads, with and without data`, async ({ page }) => {
      test.setTimeout(60_000);
      await open(page, react);
      // The state's own parts too, and every bone.
      const all = ", .aui-card__chip, .aui-card__sub, .aui-bone, .aui-empty__text, .aui-error__chip, .aui-error__title, .aui-error__text, summary";
      const states = {
        loading: "loading",
        empty: { kind: "empty", title: "Nothing here", text: "Connect your CRM and the numbers show up here, usually within a minute or two.", icon: "users", action: { label: "Connect", onClick: "fn" } },
        "bare empty": { kind: "empty" },
        error: { kind: "error", title: "Couldn't load it", text: "The server didn't answer. Nothing was changed, so it is safe to try again in a minute.", details: "HTTP 503", retry: "fn" },
        "bare error": { kind: "error" },
      };
      const moves: string[] = [];
      page.on("console", (m) => {
        // What hydrating says. (React 18's note on layout effects is the fixture's: it renders the server's HTML in a browser.)
        if (m.type() === "error" && !m.text().includes("useLayoutEffect does nothing on the server")) moves.push(`React says: ${m.text().slice(0, 300)}`);
      });
      for (const width of [320, 412, 519, 520, 639, 640, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        for (const [name, state] of Object.entries(states)) {
          for (const more of [{}, { data: undefined }, { size: "full" }, { size: "compact" }]) {
            if ("size" in more && width !== 375 && width !== 1280) continue;
            const props = { ...more, state }, where = `${component}, ${name}, ${JSON.stringify(Object.keys(more))} ${Object.values(more)}, ${width}px`;
            await page.evaluate(([c, p]) => (window as any).serverFrame(c, p), [component, props] as const);
            const server = await places(page, all);
            await show(page, "React on a server page", component, props);
            const live = await places(page, all);
            expect(live.parts.length, where).toBeGreaterThan(0);
            moves.push(...moved(server, live).map((m) => `${where}: ${m}`));
          }
        }
      }
      expect(moves.slice(0, 20)).toEqual([]);
    });

    for (const component of COMPONENTS) test(`${component}: a server page in Hebrew doesn't move when it loads: the server draws it right to left, in the language's font, in every state`, async ({ page }) => {
      test.setTimeout(60_000);
      await open(page, react);
      const root = () => page.evaluate(() => { const el = document.querySelector("#box .aui")!; return [el.getAttribute("dir"), el.getAttribute("lang")]; });
      const moves: string[] = [];
      for (const width of [375, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        for (const more of [{}, { state: "loading" }, { state: { kind: "empty" } }, { dir: "ltr" }, { dir: "auto", locale: "" }]) {
          const props = { dir: "rtl", locale: "he-IL", ...more }, where = `${component}, ${JSON.stringify(more)}, ${width}px`;
          await page.evaluate(([c, p]) => (window as any).serverFrame(c, p), [component, props] as const);
          const server = await places(page), told = await root();
          await show(page, "React", component, props);
          moves.push(...moved(server, await places(page)).map((m) => `${where}: ${m}`));
          expect(told, `${where}: dir and lang, then the live ones`).toEqual(await root());
        }
      }
      expect(moves).toEqual([]);
    });

    for (const component of COMPONENTS) test(`${component}: a server page without data yet doesn't move either: the server draws what it was told`, async ({ page }) => {
      test.setTimeout(60_000);
      await open(page, react);
      const height = async () => { await settle(page); return (await page.evaluate(() => (window as any).places().height)) as number; };
      const moves: string[] = [];
      for (const width of [375, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        for (const data of [undefined, { title: "Only a title" }]) {
          await page.evaluate(([c, p]) => (window as any).serverFrame(c, p), [component, { data }] as const);
          const server = await height();
          await show(page, "React", component, { data });
          const live = await height();
          if (Math.abs(server - live) > 1) moves.push(`${component}, ${JSON.stringify(data)}, ${width}px: ${server}px high, then ${live}px`);
        }
      }
      expect(moves).toEqual([]);
    });

    // What docs/sections/common-mistakes.md says to do where the parent is as wide as its content.
    for (const component of COMPONENTS) test(`${component}: in a parent made for its content, width: 100% on it gives the component its width, in every form`, async ({ page }) => {
      test.setTimeout(60_000);
      const { forms } = await open(page, react);
      await page.setViewportSize({ width: 1400, height: 900 });
      const wrong: string[] = [];
      for (const [name, outer, parent, width] of [
        ["a centered column in a flex parent", "display: flex; flex-direction: column", "max-width: 720px; margin: 0 auto; width: 100%", 720],
        ["Vite's starter page", "display: flex; place-items: center", "max-width: 1280px; margin: 0 auto; width: 100%", 1000],
        ["a chat bubble", "display: flex; flex-direction: column; align-items: flex-start", "max-width: 80%; width: 100%", 800],
        ["an inline-block bubble", "", "display: inline-block; max-width: 80%; width: 100%", 800],
        ["place-items: center", "display: grid; place-items: center", "width: 100%", 1000],
        ["a flex row", "display: flex", "flex: 1; min-width: 0", 1000],
      ] as const) {
        await page.evaluate(([outer, parent]) => {
          const box = document.getElementById("box")!;
          if (!document.getElementById("outer")) { const o = document.createElement("div"); o.id = "outer"; box.replaceWith(o); o.append(box); }
          document.getElementById("outer")!.style.cssText = `width: 1000px; ${outer}`;
          box.style.cssText = parent;
        }, [outer, parent] as const);
        for (const form of forms) {
          await show(page, form, component);
          const now = await look(page);
          if (now.width !== width) wrong.push(`${component}, ${form}, ${name}: ${now.width}px, not ${width}`);
        }
      }
      expect(wrong).toEqual([]);
    });

    for (const component of COMPONENTS) test(`${component}: a size the app sets always wins; mounted hidden, the component takes its size when it is shown`, async ({ page }) => {
      test.setTimeout(60_000);
      const { forms } = await open(page, react);
      await page.setViewportSize({ width: 1400, height: 900 });
      const wrong: string[] = [];
      for (const form of forms) {
        for (const size of ["full", "compact"]) {
          await column(page, size === "full" ? 375 : 1280);
          await show(page, form, component, { size });
          for (const width of [null, 375, 1280]) {
            if (width) await column(page, width);
            if ((await look(page)).size !== size) wrong.push(`${component}, ${form}: ${size} lost at ${width}px`);
          }
        }
        await page.evaluate(() => { document.getElementById("box")!.hidden = true; });
        await column(page, 375);
        await show(page, form, component);
        await settle(page);
        await page.evaluate(() => { document.getElementById("box")!.hidden = false; });
        const shown = await look(page);
        if (shown.size !== "compact") wrong.push(`${component}, ${form}: shown at 375px it is ${shown.size}`);
      }
      expect(wrong).toEqual([]);
    });
  });
}
