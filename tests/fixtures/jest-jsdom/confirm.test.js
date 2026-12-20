// An app's own tests of a page that asks the user to confirm a change (Confirm). Testing Library finds every
// control by role and name, the confirm click submits once, and with motion "none" the snapshot is the same every run.
// The data is the package's own example data (@foldspace_npm/agentic-ui/testing).
import { jest } from "@jest/globals";
import { fireEvent, screen, within } from "@testing-library/dom";
import { Confirm } from "@foldspace_npm/agentic-ui";
import { fixtures } from "@foldspace_npm/agentic-ui/testing";

const still = { locale: "en-US", theme: { motion: "none" } };

function mount(extra = {}, example = fixtures.Confirm.default) {
  const host = document.body.appendChild(document.createElement("div"));
  return { host, handle: Confirm.mount(host, { ...example, ...still, ...extra }) };
}

let consoleProblems;
beforeEach(() => {
  consoleProblems = [jest.spyOn(console, "error"), jest.spyOn(console, "warn")];
});
afterEach(() => {
  for (const spy of consoleProblems) {
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  }
  document.body.replaceChildren();
});

test("snapshot with motion off", () => {
  // First in the file: generated ids count up per page, so a snapshot depends on what mounted before it.
  const { host } = mount();
  expect(host).toMatchSnapshot();
});

test("finds the card, the changes and both buttons by role and name", () => {
  mount();
  const card = screen.getByRole("region", { name: "Add 5 seats" });
  expect(within(card).getByRole("heading", { level: 3, name: "Add 5 seats" })).toBeTruthy();
  const changes = within(card).getByRole("list", { name: "What changes" });
  expect(within(changes).getAllByRole("listitem")).toHaveLength(3);
  expect(within(card).getByRole("button", { name: "Cancel" })).toBeTruthy();
  expect(within(card).getByRole("button", { name: "Add 5 seats" })).toBeTruthy();
});

test("the confirm click submits once (a double click too), with the event's detail; then the done line", async () => {
  const onSubmit = jest.fn();
  const { host } = mount({ onSubmit });
  const events = [];
  host.addEventListener("aui-submit", (e) => events.push(e.detail));
  const button = screen.getByRole("button", { name: "Add 5 seats" });
  fireEvent.click(button);
  fireEvent.click(button);
  expect(onSubmit).toHaveBeenCalledTimes(1);
  expect(onSubmit).toHaveBeenCalledWith({ confirmed: true });
  expect(events).toEqual([{ confirmed: true }]);
  expect(await screen.findByRole("status")).toHaveProperty("textContent", expect.stringContaining("5 seats added"));
});

test("destructive: the confirm button unlocks when the typed word matches", () => {
  const onSubmit = jest.fn();
  mount({ onSubmit }, fixtures.Confirm.destructive);
  const button = screen.getByRole("button", { name: "Delete 3 automations" });
  expect(button.disabled).toBe(true);
  const field = screen.getByRole("textbox", { name: "Type delete to confirm" });
  fireEvent.input(field, { target: { value: "delete" } });
  expect(screen.getByRole("button", { name: "Delete 3 automations" }).disabled).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "Delete 3 automations" }));
  expect(onSubmit).toHaveBeenCalledTimes(1);
});

test("Cancel calls onCancel once", async () => {
  const onCancel = jest.fn();
  mount({ onCancel });
  const cancel = screen.getByRole("button", { name: "Cancel" });
  fireEvent.click(cancel);
  fireEvent.click(cancel);
  expect(onCancel).toHaveBeenCalledTimes(1);
});
