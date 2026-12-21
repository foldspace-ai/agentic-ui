// The same page with the React component and @testing-library/react.
import { jest } from "@jest/globals";
import { cleanup, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { KpiTiles } from "@foldspace_npm/agentic-ui/react";
import { data } from "./data.js";

let consoleProblems;
beforeEach(() => {
  consoleProblems = [jest.spyOn(console, "error"), jest.spyOn(console, "warn")];
});
afterEach(() => {
  cleanup();
  for (const spy of consoleProblems) {
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  }
});

test("snapshot with motion off", () => {
  const { container } = render(createElement(KpiTiles, { data, locale: "en-US", theme: { motion: "none" } }));
  expect(container).toMatchSnapshot();
});

test("after mount, finds the tiles and the link by role and name; the skeleton is gone", () => {
  const onLinkClick = jest.fn(() => false);
  const { container } = render(createElement(KpiTiles, { data, locale: "en-US", theme: { motion: "none" }, onLinkClick }));
  expect(screen.getByRole("group", { name: "Open pipeline: $1,284,000" })).toBeTruthy();
  expect(screen.getByRole("link", { name: "Open report" })).toBeTruthy();
  expect(container.querySelector(".aui-ssr")).toBeNull();
  screen.getByRole("link", { name: "Open report" }).click();
  expect(onLinkClick).toHaveBeenCalledWith({ href: "/reports/pipeline" });
});
