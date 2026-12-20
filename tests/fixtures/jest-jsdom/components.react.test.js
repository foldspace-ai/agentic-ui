// Confirm and OnboardingCanvas with @testing-library/react, found by role and name after mount.
import { jest } from "@jest/globals";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { Confirm, OnboardingCanvas } from "@foldspace_npm/agentic-ui/react";
import { fixtures } from "@foldspace_npm/agentic-ui/testing";

const still = { locale: "en-US", theme: { motion: "none" } };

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

test("snapshots with motion off", () => {
  expect(render(createElement(Confirm, { ...fixtures.Confirm.default, ...still })).container).toMatchSnapshot("confirm");
  cleanup();
  expect(render(createElement(OnboardingCanvas, { ...fixtures.OnboardingCanvas.default, ...still })).container).toMatchSnapshot("guide");
});

test("Confirm: the buttons by role and name; the click submits once; the skeleton is gone", () => {
  const onSubmit = jest.fn();
  const { container } = render(createElement(Confirm, { ...fixtures.Confirm.default, ...still, onSubmit }));
  expect(container.querySelector(".aui-ssr")).toBeNull();
  expect(screen.getByRole("button", { name: "Cancel" })).toBeTruthy();
  const button = screen.getByRole("button", { name: "Add 5 seats" });
  fireEvent.click(button);
  fireEvent.click(button);
  expect(onSubmit).toHaveBeenCalledTimes(1);
  expect(onSubmit).toHaveBeenCalledWith({ confirmed: true });
});

test("OnboardingCanvas: the current step's button by role and name, onStepClick once", () => {
  const onStepClick = jest.fn(() => false);
  render(createElement(OnboardingCanvas, { ...fixtures.OnboardingCanvas.default, ...still, onStepClick }));
  expect(screen.getByRole("progressbar", { name: "Setup progress" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Open integrations" }));
  expect(onStepClick).toHaveBeenCalledTimes(1);
});
