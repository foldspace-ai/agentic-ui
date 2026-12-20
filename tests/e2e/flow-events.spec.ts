// Flow events in a real browser: a user goes through Confirm and OnboardingCanvas (the script tag, a web component) with the
// page listening to aui-track. Each flow event fires once, in order, with one flowId per component and growing timing;
// the typed confirmation word is never in an event; removing the element fires left. With nobody listening, no request
// leaves the page. With createReporter, one batched POST carries { apiKey, events }, the key never in the URL.
// (Password and sensitive fields: tests/unit/track.test.ts.)
import { expect, test, type Page, type Request } from "@playwright/test";

async function open(page: Page, query = "") {
  await page.goto(`/tests/fixtures/flow-events/${query}`);
  await page.waitForFunction(() => (window as any).ready);
}

/** What the user does: confirms the destructive change (typing the word), then goes through the guide, then leaves. */
async function useBoth(page: Page) {
  await page.waitForTimeout(150);
  await page.locator("#confirm .aui-confirm__input").fill("delete");
  await page.locator("#confirm .aui-confirm__confirm").click();
  const guide = page.locator("#guide");
  await guide.locator('.aui-onboarding__step[data-step="notify"] .aui-onboarding__toggle').click();
  await guide.locator('.aui-onboarding__step[data-step="project"] .aui-onboarding__toggle').click();
  await guide.locator('.aui-onboarding__step[data-step="project"] .aui-onboarding__cta').click();
  await guide.locator('.aui-onboarding__step[data-step="project"] .aui-onboarding__markDone').click();
  await page.evaluate(() => document.getElementById("guide")!.remove());
  await page.waitForTimeout(50);
}

test("listening: every flow event once, in order, one flowId per component, timing, no typed word; left on removal", async ({ page }) => {
  await open(page, "?listen=1");
  await useBoth(page);
  const events = await page.evaluate(() => (window as any).events as { component: string; flowId: string; event: string; step?: string; at: number; msSinceShown: number; outcome?: string; values?: unknown }[]);
  const of = (c: string) => events.filter((e) => e.component === c);
  const names = (list: typeof events) => list.map((e) => `${e.event}${e.step ? `:${e.step}` : ""}`);
  expect(names(of("Confirm"))).toEqual(["shown", "confirmed"]);
  expect(names(of("OnboardingCanvas"))).toEqual(["shown", "step_opened:project", "step_opened:notify", "cta_clicked:project", "step_done:project", "left"]);
  for (const c of ["Confirm", "OnboardingCanvas"]) {
    const list = of(c);
    expect(new Set(list.map((e) => e.flowId)).size, c).toBe(1);
    expect(list[0]!.msSinceShown).toBe(0);
    for (let i = 1; i < list.length; i++) expect(list[i]!.at).toBeGreaterThanOrEqual(list[i - 1]!.at);
  }
  expect(of("Confirm")[0]!.flowId).not.toBe(of("OnboardingCanvas")[0]!.flowId);
  expect(of("Confirm")[1]!.msSinceShown).toBeGreaterThanOrEqual(100); // the time the user took to decide
  expect(of("Confirm")[1]!.outcome).toBe("confirmed");
  expect(of("OnboardingCanvas").at(-1)!.outcome).toBe("left");
  expect(JSON.stringify(events)).not.toMatch(/"delete"/);
  // Where each happened: Confirm is a card, the desktop guide a canvas; steps carry their id and position.
  expect(of("Confirm").every((e: any) => e.surface === "card")).toBe(true);
  expect(of("OnboardingCanvas").every((e: any) => e.surface === "canvas")).toBe(true);
  expect(of("OnboardingCanvas").filter((e) => e.step).map((e: any) => `${e.step}@${e.stepIndex}`)).toEqual(["project@3", "notify@4", "project@3", "project@3"]);
});

test("a save that fails twice, then goes through: confirmed and failed for each attempt, and never the reason", async ({ page }) => {
  await open(page, "?listen=1&fail=1");
  await page.locator("#confirm .aui-confirm__input").fill("delete");
  const confirm = page.locator("#confirm .aui-confirm__confirm");
  for (let i = 0; i < 2; i++) {
    await confirm.click();
    await expect(page.locator("#confirm .aui-confirm__error")).toHaveText("Declined: Dana Example"); // the user sees it
  }
  await confirm.click();
  await expect(page.locator("#confirm .aui-confirm__done")).toBeVisible();
  const events = await page.evaluate(() => (window as any).events.filter((e: any) => e.component === "Confirm") as { event: string }[]);
  expect(events.map((e) => e.event)).toEqual(["shown", "confirmed", "failed", "confirmed", "failed", "confirmed"]);
  expect(JSON.stringify(events)).not.toMatch(/Dana|Declined|"delete"/);
});

test("nobody listening: from before the page loads to after it's left, the only requests are the page's own files", async ({ page }) => {
  // Watched from before goto: a request at shown (during load) is seen too.
  const requests: Request[] = [];
  page.on("request", (r) => requests.push(r));
  await open(page);
  await useBoth(page);
  await page.evaluate(() => new Promise((r) => setTimeout(r, 300)));
  // Leaving the page (pagehide, visibilitychange) sends nothing either.
  await page.evaluate(() => { window.dispatchEvent(new Event("pagehide")); document.dispatchEvent(new Event("visibilitychange")); });
  await page.waitForTimeout(100);
  const own = new Set(["/tests/fixtures/flow-events/", "/dist/cdn/agentic-ui.css", "/dist/cdn/agentic-ui.js", "/tests/fixtures/.build/components-data.js", "/favicon.ico"]);
  const others = requests.filter((r) => r.method() !== "GET" || !own.has(new URL(r.url()).pathname));
  expect(others.map((r) => `${r.method()} ${r.url()}`)).toEqual([]);
  expect(requests.length).toBeGreaterThanOrEqual(4); // the watch saw the page load
});

test("createReporter with headers: fetch with them to another origin, never a beacon, also as the page is left", async ({ page }) => {
  const seen: { method: string; auth: string | undefined; body: string }[] = [];
  await page.route("**/__collect", async (route) => {
    const r = route.request();
    seen.push({ method: r.method(), auth: r.headers()["x-collect-key"], body: r.postData() ?? "" });
    await route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, body: "" });
  });
  await page.addInitScript(() => { (window as any).beacons = 0; navigator.sendBeacon = () => { (window as any).beacons++; return true; }; });
  await open(page, "?reporter=headers");
  await useBoth(page);
  await page.evaluate(() => { window.dispatchEvent(new Event("pagehide")); });
  await expect.poll(() => seen.filter((s) => s.method === "POST").length).toBe(1);
  const post = seen.find((s) => s.method === "POST")!;
  expect(post.auth).toBe("test-key");
  const sent = JSON.parse(post.body) as { apiKey?: string; events: unknown[] };
  expect(Object.keys(sent)).toEqual(["events"]);
  expect(sent.events).toHaveLength(8);
  expect(await page.evaluate(() => (window as any).beacons)).toBe(0);
});

test("createReporter: one batched POST with { apiKey, events }, the key never in the URL", async ({ page }) => {
  const posts: { url: string; body: string; method: string }[] = [];
  await page.route("**/__collect", async (route) => {
    const r = route.request();
    posts.push({ url: r.url(), body: r.postData() ?? "", method: r.method() });
    await route.fulfill({ status: 204, body: "" });
  });
  // WebKit doesn't hand Playwright the body of a sendBeacon request, so the page also keeps a copy of what it beaconed.
  await page.addInitScript(() => {
    const beacon = navigator.sendBeacon?.bind(navigator);
    if (!beacon) return;
    (window as any).beaconed = [];
    navigator.sendBeacon = (url, data) => {
      if (data instanceof Blob) void data.text().then((t) => (window as any).beaconed.push(t));
      return beacon(url, data);
    };
  });
  await open(page, "?reporter=1");
  await useBoth(page);
  await page.evaluate(() => (window as any).reporter.flush());
  await expect.poll(() => posts.length).toBe(1);
  expect(posts[0]!.method).toBe("POST");
  expect(posts[0]!.url).not.toContain("test-key");
  const body = posts[0]!.body || (await page.evaluate(() => (window as any).beaconed?.[0] as string | undefined)) || "";
  const sent = JSON.parse(body) as { apiKey: string; events: { component: string; event: string }[] };
  expect(sent.apiKey).toBe("test-key");
  expect(sent.events.map((e) => `${e.component} ${e.event}`)).toEqual(expect.arrayContaining(["Confirm shown", "Confirm confirmed", "OnboardingCanvas left"]));
  expect(sent.events).toHaveLength(8);
});
