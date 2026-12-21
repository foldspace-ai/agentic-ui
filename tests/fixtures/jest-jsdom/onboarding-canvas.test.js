// An app's own tests of a page with the onboarding guide (OnboardingCanvas) and its box for the chat
// (OnboardingCanvas.Card). Testing Library finds every control by role and name; with motion "none" the snapshots are
// the same every run. The data is the package's own example data (@foldspace_npm/agentic-ui/testing).
import { jest } from "@jest/globals";
import { fireEvent, screen, within } from "@testing-library/dom";
import { OnboardingCanvas } from "@foldspace_npm/agentic-ui";
import { fixtures } from "@foldspace_npm/agentic-ui/testing";

const still = { locale: "en-US", theme: { motion: "none" } };

function mount(extra = {}, C = OnboardingCanvas) {
  const host = document.body.appendChild(document.createElement("div"));
  return { host, handle: C.mount(host, { ...fixtures.OnboardingCanvas.default, ...still, ...extra }) };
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

test("snapshots with motion off: the guide and its card", () => {
  // First in the file: generated ids count up per page, so a snapshot depends on what mounted before it.
  expect(mount().host).toMatchSnapshot("guide");
  expect(mount({}, OnboardingCanvas.Card).host).toMatchSnapshot("card");
});

test("the guide: heading, progress, one button per step, the current step's button by role and name", () => {
  mount();
  expect(screen.getByRole("heading", { level: 2, name: "Set up your workspace" })).toBeTruthy();
  const progress = screen.getByRole("progressbar", { name: "Setup progress" });
  expect(progress.getAttribute("aria-valuenow")).toBe("2");
  const steps = screen.getAllByRole("listitem");
  expect(steps).toHaveLength(5);
  expect(within(steps[2]).getByRole("button", { name: /^Connect your calendar/ }).getAttribute("aria-expanded")).toBe("true");
  expect(screen.getByRole("button", { name: "Open integrations" })).toBeTruthy();
});

test("the step's button fires onStepClick once with the event's detail; returning false keeps the page", () => {
  const onStepClick = jest.fn(() => false);
  const { host } = mount({ onStepClick });
  const events = [];
  host.addEventListener("aui-step-click", (e) => events.push(e.detail));
  fireEvent.click(screen.getByRole("button", { name: "Open integrations" }));
  expect(onStepClick).toHaveBeenCalledTimes(1);
  expect(onStepClick.mock.calls[0][0].step.id).toBe("calendar");
  expect(events).toHaveLength(1);
  expect(events[0]).toBe(onStepClick.mock.calls[0][0]);
});

test("opening another step to read it", () => {
  mount();
  const invite = screen.getByRole("button", { name: /^Invite your team/ });
  expect(invite.getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(invite);
  expect(screen.getByRole("button", { name: /^Invite your team/ }).getAttribute("aria-expanded")).toBe("true");
});

test("the box for the chat: the title, how far the user is, and a button that opens the guide", () => {
  const onOpen = jest.fn();
  mount({ onOpen }, OnboardingCanvas.Card);
  expect(screen.getByRole("heading", { level: 3, name: "Set up your workspace" })).toBeTruthy();
  expect(screen.getByText("2 of 5 done")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Open Set up your workspace" }));
  expect(onOpen).toHaveBeenCalledTimes(1);
});
