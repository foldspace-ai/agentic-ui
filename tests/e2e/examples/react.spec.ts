// docs/agents/README.md, "No agent framework": one React component that shows a tool call and hands back the answer.
import { expect, test, type Page } from "@playwright/test";
import { bundle, confirm, expectAnswered, expectOver, expectLoading, kpi, listen, offline, page as html, problems, SeatsApi } from "./harness.ts";

const entry = `import { StrictMode } from "react"; import { createRoot } from "react-dom/client"; import { ToolCard } from "./tool-card";
const root = createRoot(document.getElementById("app")!);
(window as any).answers = [];
(window as any).show = (call: any) => root.render(<StrictMode><ToolCard key={call.id} call={call} answer={(id, result) => (window as any).answers.push([id, result])} /></StrictMode>);`;
let files: Awaited<ReturnType<typeof bundle>>;
test.beforeAll(async () => { files = await bundle("react", entry); });

const show = (page: Page, call: object) => page.evaluate((c) => (window as any).show(c), call);
const answers = (page: Page) => page.evaluate(() => (window as any).answers);

test("React: both cards, confirm, cancel and a change that fails", async ({ page }) => {
  const seats = new SeatsApi();
  const app = await listen({ ...html(files), "/api/seats": seats.handler });
  const outside = await offline(page, app.origin), issues = problems(page);
  await page.goto(app.origin);
  const add = page.getByRole("button", { name: "Add 5 seats" });

  await show(page, { id: "a", name: "show_pipeline", status: "running" });
  await expectLoading(kpi(page));
  await show(page, { id: "a", name: "show_pipeline", status: "done", result: { title: "Pipeline, Q4", metrics: [{ label: "Open pipeline", value: 1284000 }] } });
  await expect(kpi(page).locator(".aui-kpi__tile")).toHaveCount(1);
  await show(page, { id: "b", name: "show_pipeline", status: "failed", error: "No numbers for Q1" });
  await expect(kpi(page).locator(".aui-state--error")).toContainText("No numbers for Q1");

  seats.fail = true;
  await show(page, { id: "c", name: "add_seats", status: "waiting", input: { current: 20, add: 5 } });
  await add.click();
  await expect(confirm(page).locator(".aui-confirm__error")).toContainText("The seats weren't added.");
  expect(await answers(page)).toEqual([]);
  seats.fail = false;
  await add.click();
  await expect.poll(() => answers(page)).toEqual([["c", { confirmed: true }]]);
  expect(seats.added).toEqual([5]);

  await show(page, { id: "d", name: "add_seats", status: "waiting", input: { current: 20, add: 5 } });
  await confirm(page).getByRole("button", { name: "Cancel" }).click();
  await expect.poll(() => answers(page)).toEqual([["c", { confirmed: true }], ["d", { confirmed: false }]]);
  expect(seats.added).toEqual([5]);
  expect([outside, issues]).toEqual([[], []]);
  app.close();
});

test("React: wrong input shows an error and nothing to confirm, and the agent hears it once", async ({ page }) => {
  const app = await listen(html(files));
  await page.goto(app.origin);
  for (const [id, input] of [["a", { current: "twenty" }], ["b", { current: 20, add: -5 }]] as const) {
    await show(page, { id, name: "add_seats", status: "waiting", input });
    await expect(confirm(page).locator(".aui-state--error")).toBeVisible();
    await expect(confirm(page).locator(".aui-confirm__confirm")).toHaveCount(0);
    await expect(page.locator("body")).not.toContainText(/undefined|NaN/);
  }
  await expect.poll(() => answers(page)).toEqual([["a", { error: expect.any(String) }], ["b", { error: expect.any(String) }]]);
  // Your app stores that result: the call is over, so one line and no card. The user never cancelled.
  await show(page, { id: "b", name: "add_seats", status: "answered", input: { current: 20, add: -5 }, result: { error: "add_seats needs two whole numbers" } });
  await expectOver(page, "Something went wrong with this card.");
  // A chat opened again: the same, and the agent doesn't hear it twice.
  await show(page, { id: "c", name: "add_seats", status: "answered", input: { current: "twenty" }, result: { error: "add_seats needs two whole numbers" } });
  await expectOver(page, "Something went wrong with this card.");
  expect(await answers(page)).toHaveLength(2);
  app.close();
});

test("React: a call that was answered (a saved chat) shows the card with its answer, not a live one", async ({ page }) => {
  const app = await listen(html(files));
  const issues = problems(page);
  await page.goto(app.origin);
  const call = { id: "a", name: "add_seats", input: { current: 20, add: 5 } };
  await show(page, { ...call, status: "waiting" });
  await expect(page.getByRole("button", { name: "Add 5 seats" })).toBeVisible();
  await show(page, { ...call, status: "answered", result: { confirmed: false } });
  await expectAnswered(confirm(page), false);
  await show(page, { ...call, id: "b", status: "answered", result: { confirmed: true } });
  await expectAnswered(confirm(page), true);
  await show(page, { ...call, id: "c", status: "answered" }); // answered, but the answer was lost: never a live card, and not "cancelled"
  await expectOver(page, "Something went wrong with this card.");
  expect([await answers(page), issues]).toEqual([[], []]);
  app.close();
});

for (const second of ["Add 5 seats", "Cancel"]) {
  test(`React: a reload while the change is being made, then "${second}": one change, and the agent hears that it was made`, async ({ page }) => {
    const seats = new SeatsApi();
    seats.hold();
    const app = await listen({ ...html(files), "/api/seats": seats.handler });
    const call = { id: "a", name: "add_seats", status: "waiting", input: { current: 20, add: 5 } };
    await page.goto(app.origin);
    await show(page, call);
    await page.getByRole("button", { name: "Add 5 seats" }).click();
    await expect.poll(() => seats.posts.length).toBe(1);
    await page.reload();
    await show(page, call);
    await page.getByRole("button", { name: second }).click();
    await expect.poll(() => seats.posts.length).toBe(2);
    seats.release();
    await expect.poll(() => answers(page)).toEqual([["a", { confirmed: true }]]);
    expect(seats.added).toEqual([5]);
    app.close();
  });
}
