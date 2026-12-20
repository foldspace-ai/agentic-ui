// The flows every chat framework's example must get right, against its real client and server code (see harness.ts).
import { expect, test, type Page } from "@playwright/test";
import { confirm, expectAnswered, expectLoading, expectOver, kpi, offline, problems, Script, SeatsApi, type Turn } from "./harness.ts";

export interface Started { origin: string; close(): void }
export interface Stack {
  name: string;
  /** Starts the example's page and server with this model script. */
  start(script: Script, seats: SeatsApi): Promise<Started>;
  /** Sends a user message. */
  say(page: Page, text: string): Promise<void>;
  /** The user reloads while the card of the first turn (SEATS) waits: the chat comes back as it was. */
  reload(page: Page): Promise<void>;
  /** The framework's own tool result, as the model reads it. */
  json(value: unknown): unknown;
  /** The tool result of a tool that threw, and the words its card shows. */
  error: RegExp;
  errorOnCard: string;
  /** The framework opens the second card of a turn only when the first has its answer. */
  oneCardAtATime?: boolean;
  /** Other hosts the framework itself asks for (never the example). They get no answer either. */
  refused?: RegExp;
}

const PIPELINE: Turn = { tool: "show_pipeline", input: { quarter: "Q4" } };
const SEATS = { tool: "add_seats", input: { current: 20, add: 5 } };
const MORE_SEATS = { tool: "add_seats", input: { current: 25, add: 7 } };
const QUESTION = "what does a seat cost?", REPLY = "Each seat is $10.", WHY = "Confirm or cancel above first.";

export function chatFlows(stack: Stack) {
  async function open(page: Page, turns: Turn[], prepare?: (s: Script, api: SeatsApi) => void) {
    const script = new Script(turns), seats = new SeatsApi();
    prepare?.(script, seats);
    const app = await stack.start(script, seats);
    const outside = await offline(page, app.origin), issues = problems(page);
    await page.goto(app.origin);
    await page.getByRole("textbox").waitFor({ timeout: 15_000 }).catch(async () => {
      throw new Error(`the chat never appeared. Page: ${(await page.locator("body").innerHTML()).slice(0, 500)}. Problems: ${issues.join("; ") || "none"}`);
    });
    await stack.say(page, "go");
    return { script, seats, issues, done() { app.close(); expect(outside.filter((url) => !stack.refused?.test(url)), "requests to other hosts").toEqual([]); expect(issues).toEqual([]); } };
  }

  test(`${stack.name}: KpiTiles loads, then shows the tool's result, which the model reads too`, async ({ page }) => {
    const t = await open(page, [PIPELINE, { text: "Up on last quarter." }], (s) => s.hold());
    await expectLoading(kpi(page));
    t.script.release();
    await expect(kpi(page).locator(".aui-kpi__tile")).toHaveCount(2);
    await expect(kpi(page)).toContainText("$1,284,000");
    await expect(page.getByText("Up on last quarter.")).toBeVisible();
    expect(t.script.calls[1]).toEqual([{ tool: "show_pipeline", output: stack.json(expect.objectContaining({ title: "Pipeline, Q4" })) }]);
    t.done();
  });

  test(`${stack.name}: KpiTiles shows its error state when the tool fails`, async ({ page }) => {
    const t = await open(page, [{ tool: "show_pipeline", input: { quarter: "Q1" } }, { text: "I couldn't read it." }]);
    await expect(kpi(page).locator(".aui-state--error")).toContainText(stack.errorOnCard);
    await expect(kpi(page).locator(".aui-kpi__tile")).toHaveCount(0);
    await expect.poll(() => JSON.stringify(t.script.calls[1])).toMatch(stack.error);
    t.done();
  });

  test(`${stack.name}: confirming makes the change, then the agent gets { confirmed: true }`, async ({ page }) => {
    const t = await open(page, [SEATS, { text: "You have 25 seats now." }], (s) => s.hold());
    await expectLoading(confirm(page));
    t.script.release();
    await expect(confirm(page).locator("li.aui-confirm__row")).toContainText("25");
    expect(t.script.calls).toHaveLength(1); // the agent waits
    await page.getByRole("button", { name: "Add 5 seats" }).click();
    await expect(page.getByText("You have 25 seats now.")).toBeVisible();
    expect(t.script.calls[1]).toEqual([{ tool: "add_seats", output: stack.json({ confirmed: true }) }]);
    expect(t.seats.added).toEqual([5]);
    // The same card, done: it never fires again.
    await expect(confirm(page).locator(".aui-confirm__doneTitle")).toHaveText("5 seats added");
    await expect(confirm(page).getByRole("button")).toHaveCount(0);
    expect(t.script.calls).toHaveLength(2);
    t.done();
  });

  test(`${stack.name}: cancelling changes nothing, and the agent gets { confirmed: false }`, async ({ page }) => {
    const t = await open(page, [SEATS, { text: "Okay, still 20 seats." }]);
    await confirm(page).getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByText("Okay, still 20 seats.")).toBeVisible();
    expect(t.script.calls[1]).toEqual([{ tool: "add_seats", output: stack.json({ confirmed: false }) }]);
    expect(t.seats.added).toEqual([]);
    await expect(confirm(page).locator(".aui-confirm__cancelled")).toBeVisible();
    t.done();
  });

  test(`${stack.name}: a change that fails keeps the card open and tells the agent nothing; trying again works`, async ({ page }) => {
    const t = await open(page, [SEATS, { text: "You have 25 seats now." }], (_s, api) => { api.fail = true; });
    const add = page.getByRole("button", { name: "Add 5 seats" });
    await add.click();
    await expect(confirm(page).locator(".aui-confirm__error")).toContainText("The seats weren't added.");
    await expect(add).toBeEnabled();
    await page.waitForTimeout(300); // long enough for a wrong answer to reach the model
    expect(t.script.calls).toHaveLength(1);
    t.seats.fail = false;
    await add.click();
    await expect(page.getByText("You have 25 seats now.")).toBeVisible();
    expect(t.script.calls[1]).toEqual([{ tool: "add_seats", output: stack.json({ confirmed: true }) }]);
    expect(t.seats.added).toEqual([5]);
    t.done();
  });

  // add_seats with an input the schema refuses: not a number, and a number that makes no sense.
  for (const [what, input] of [["text for a number", { current: "twenty" }], ["a negative number", { current: 20, add: -5 }]] as const) {
    test(`${stack.name}: wrong model input (${what}) shows one line in plain words, nothing to press, and the agent hears it`, async ({ page }) => {
      const t = await open(page, [{ tool: "add_seats", input }, { text: "Let me try again." }]);
      await expect(page.getByText("Let me try again.")).toBeVisible(); // the agent isn't left waiting
      await expectOver(page, "Something went wrong. Try again.");
      await expect(page.locator("body")).not.toContainText(/undefined|NaN|\[object|invalid|expected|\{/i);
      expect(t.script.calls[1]).toHaveLength(1);
      expect(JSON.stringify(t.script.calls[1])).toMatch(/error|invalid/i);
      expect(t.seats.added).toEqual([]);
      t.done();
    });
  }

  // A message while a card waits. The rule (docs/agents/README.md): until every card has its answer, the box is off and
  // says why. So the agent never hears "cancelled" about a change that goes through, and no message is left without a reply.
  const box = (page: Page) => page.getByRole("textbox");
  const button = (page: Page, name: string) => page.getByRole("button", { name });
  async function expectLocked(page: Page) {
    await expect(box(page)).toBeDisabled();
    await expect(page.getByText(WHY)).toBeVisible();
  }
  /** The box is on again, says nothing, and a message gets its reply. */
  async function askNow(page: Page, script: Script) {
    await expect(box(page)).toBeEnabled();
    await expect(page.getByText(WHY)).toHaveCount(0);
    await stack.say(page, QUESTION);
    await expect(page.getByText(REPLY)).toBeVisible();
    expect(script.asked.at(-1)).toBe(QUESTION);
  }
  const answers = (...confirmed: boolean[]) => confirmed.map((c) => ({ tool: "add_seats", output: stack.json({ confirmed: c }) }));

  test(`${stack.name}: while the card is open or its change is being made, no message can be sent, and the chat says why`, async ({ page }) => {
    const t = await open(page, [SEATS, { text: "You have 25 seats now." }, { text: REPLY }], (_s, api) => api.hold());
    await expect(button(page, "Add 5 seats")).toBeVisible();
    await expectLocked(page);
    await button(page, "Add 5 seats").click();
    await page.waitForTimeout(300);
    await expectLocked(page);
    expect(t.script.calls).toHaveLength(1);
    t.seats.release();
    await expect(page.getByText("You have 25 seats now.")).toBeVisible();
    expect(t.script.calls[1]).toEqual(answers(true));
    await askNow(page, t.script);
    t.done();
  });

  test(`${stack.name}: two cards in one turn: the first answer doesn't let a message in while the second change is being made, and the agent hears both`, async ({ page }) => {
    const t = await open(page, [[SEATS, MORE_SEATS], { text: "You have 32 seats now." }, { text: REPLY }], (_s, api) => { api.hold(5); api.hold(7); });
    await button(page, "Add 5 seats").click();
    if (!stack.oneCardAtATime) await button(page, "Add 7 seats").click();
    t.seats.release(5);
    if (stack.oneCardAtATime) await button(page, "Add 7 seats").click();
    await expect.poll(() => t.seats.added).toEqual([5]);
    await page.waitForTimeout(300); // the first card has told the chat
    await expectLocked(page);
    expect(t.script.calls).toHaveLength(1);
    t.seats.release(7);
    await expect(page.getByText("You have 32 seats now.")).toBeVisible();
    expect(t.seats.added).toEqual([5, 7]);
    expect(t.script.calls[1]).toEqual(answers(true, true));
    await askNow(page, t.script);
    t.done();
  });

  test(`${stack.name}: two cards in one turn: cancelling the first doesn't let a message in while the second waits`, async ({ page }) => {
    const t = await open(page, [[SEATS, MORE_SEATS], { text: "Still 20 seats." }, { text: REPLY }]);
    await expect(button(page, "Add 5 seats")).toBeVisible();
    await expectLocked(page);
    await confirm(page).getByRole("button", { name: "Cancel" }).first().click();
    await expect(button(page, "Add 7 seats")).toBeVisible();
    await page.waitForTimeout(300);
    await expectLocked(page);
    expect(t.script.calls).toHaveLength(1);
    await confirm(page).getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByText("Still 20 seats.")).toBeVisible();
    expect(t.script.calls[1]).toEqual(answers(false, false));
    await askNow(page, t.script);
    expect(t.seats.added).toEqual([]);
    t.done();
  });

  test(`${stack.name}: a change that fails leaves the card waiting, so still no message; after the cancel it gets its reply`, async ({ page }) => {
    const t = await open(page, [SEATS, { text: "Still 20 seats." }, { text: REPLY }], (_s, api) => { api.hold(); api.fail = true; });
    await button(page, "Add 5 seats").click();
    await expectLocked(page);
    t.seats.release();
    await expect(confirm(page).locator(".aui-confirm__error")).toContainText("The seats weren't added.");
    await page.waitForTimeout(300);
    await expectLocked(page);
    expect(t.script.calls).toHaveLength(1);
    await confirm(page).getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByText("Still 20 seats.")).toBeVisible();
    expect(t.script.calls[1]).toEqual(answers(false));
    await askNow(page, t.script);
    t.done();
  });

  test(`${stack.name}: a message written just before the card appears isn't lost: it goes after the answer`, async ({ page }) => {
    const t = await open(page, [SEATS, { text: "You have 25 seats now." }, { text: REPLY }], (s) => s.hold());
    await expectLoading(confirm(page));
    await stack.say(page, QUESTION);
    t.script.release();
    await expect(button(page, "Add 5 seats")).toBeVisible();
    await expectLocked(page);
    await button(page, "Add 5 seats").click();
    await expect(page.getByText("You have 25 seats now.")).toBeVisible();
    expect(t.script.calls[1]).toEqual(answers(true));
    // The framework queued it and sends it now, or it is still in the box.
    await expect(async () => {
      if (await box(page).inputValue()) { await box(page).press("Enter"); expect(await box(page).inputValue()).toBe(""); }
    }).toPass();
    await expect(page.getByText(REPLY)).toBeVisible();
    expect(t.script.asked.at(-1)!.trim()).toBe(QUESTION); // assistant-ui: Enter during a run is a new line
    t.done();
  });

  // A reload while the change is being made. The saved chat doesn't have the answer yet, so the card asks again.
  for (const second of ["Add 5 seats", "Cancel"]) {
    test(`${stack.name}: a reload while the change is being made, then "${second}": one change, and the agent hears that it was made`, async ({ page }) => {
      const t = await open(page, [SEATS, { text: "You have 25 seats now." }], (_s, api) => api.hold());
      await button(page, "Add 5 seats").click();
      await expect.poll(() => t.seats.posts.length).toBe(1);
      await stack.reload(page);
      await button(page, second).click();
      await expect.poll(() => t.seats.posts.length).toBe(2);
      t.seats.release();
      await expect(page.getByText("You have 25 seats now.")).toBeVisible();
      await expectAnswered(confirm(page), true);
      expect(t.seats.added).toEqual([5]);
      expect(t.script.calls.slice(1)).toEqual([answers(true)]);
      t.done();
    });
  }

  test(`${stack.name}: a cancel that can't be saved keeps the card open and tells the agent nothing; trying again works`, async ({ page }) => {
    const t = await open(page, [SEATS, { text: "Still 20 seats." }], (_s, api) => { api.failCancel = true; });
    const cancel = confirm(page).getByRole("button", { name: "Cancel" });
    await cancel.click();
    await expect(confirm(page).locator(".aui-confirm__error")).toContainText("That didn't go through. Try again.");
    await page.waitForTimeout(300);
    expect(t.script.calls).toHaveLength(1);
    t.seats.failCancel = false;
    await cancel.click();
    await expect(page.getByText("Still 20 seats.")).toBeVisible();
    expect(t.script.calls[1]).toEqual(answers(false));
    t.done();
  });
}
