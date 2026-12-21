// An app's own tests of a page that shows KpiTiles. Testing Library finds every control by role and name
// (the names come from the component's labels), and with motion "none" the snapshots are the same on every run.
import { jest } from "@jest/globals";
import { fireEvent, screen, within } from "@testing-library/dom";
import { KpiTiles } from "@foldspace_npm/agentic-ui";
import { data } from "./data.js";

const props = { data, locale: "en-US", theme: { motion: "none" } };

function mount(extra = {}) {
  const host = document.body.appendChild(document.createElement("div"));
  return { host, handle: KpiTiles.mount(host, { ...props, ...extra }) };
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
  // First in the file: generated ids (aui-spark-1, …) count up per page, so a snapshot depends on what mounted before it.
  const { host } = mount();
  expect(host).toMatchSnapshot();
});

test("finds the card, each tile, each trend and the link by role and name", () => {
  mount();
  const card = screen.getByRole("region", { name: "Pipeline this quarter" });
  expect(within(card).getByRole("heading", { level: 3, name: "Pipeline this quarter" })).toBeTruthy();
  for (const name of ["Open pipeline: $1,284,000", "Win rate: 31.5%", "Deals closing: 23", "Avg. cycle (days): 38"]) {
    expect(screen.getByRole("group", { name })).toBeTruthy();
  }
  expect(within(screen.getByRole("group", { name: "Win rate: 31.5%" })).getByText("Down")).toBeTruthy();
  expect(screen.getByRole("img", { name: "Open pipeline trend" })).toBeTruthy();
  expect(screen.getByRole("link", { name: "Open report" }).getAttribute("href")).toBe("/reports/pipeline");
});

test("labels rename what Testing Library finds", () => {
  mount({ labels: { tile: "{label} is {value}", trend: (p) => `Trend of ${p.label}` } });
  expect(screen.getByRole("group", { name: "Win rate is 31.5%" })).toBeTruthy();
  expect(screen.getByRole("img", { name: "Trend of Win rate" })).toBeTruthy();
});

test("the link: onLinkClick gets the event's detail; returning false keeps the page", () => {
  const onLinkClick = jest.fn(() => false);
  const { host } = mount({ onLinkClick });
  const events = [];
  host.addEventListener("aui-link-click", (e) => events.push(e.detail));
  const notPrevented = fireEvent.click(screen.getByRole("link", { name: "Open report" }));
  expect(notPrevented).toBe(false);
  expect(onLinkClick).toHaveBeenCalledTimes(1);
  expect(onLinkClick).toHaveBeenCalledWith({ href: "/reports/pipeline" });
  expect(events).toEqual([{ href: "/reports/pipeline" }]);
});

test("error state: Try again is a button, and calls retry once", () => {
  const retry = jest.fn();
  const { handle } = mount();
  handle.update({ state: { kind: "error", text: "The report didn't load.", retry } });
  expect(screen.getByText("The report didn't load.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(retry).toHaveBeenCalledTimes(1);
});
