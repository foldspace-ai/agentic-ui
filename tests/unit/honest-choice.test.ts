// Picker after "partly done": the second try holds only what failed, and the agent never hears that it all went through.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Picker } from "../../src/components/picker/index.ts";
import type { PickerProps, PickerResult } from "../../src/components/picker/types.ts";
import type { Outcome } from "../../src/core/types.ts";
import { click, tick } from "./helpers.ts";

const data = {
  title: "Reviewers", multiple: true, selected: ["priya", "lee", "sam"],
  options: [{ id: "priya", label: "Priya Shah" }, { id: "lee", label: "Lee Kim" }, { id: "sam", label: "Sam Patel" }],
};
let el: HTMLElement;
beforeEach(() => { el = document.body.appendChild(document.createElement("div")); });
afterEach(() => { document.body.innerHTML = ""; });
const button = (text: string) => [...el.querySelectorAll("button")].find((b) => b.textContent!.trim().startsWith(text));
const partly = async (props: Partial<PickerProps> = {}) => {
  const onSubmit = vi.fn<(r: PickerResult) => Promise<Outcome | void>>()
    .mockResolvedValueOnce({ status: "partial", done: 1, total: 3, failed: [{ id: "lee" }, { id: "sam", reason: "On leave" }] }).mockResolvedValueOnce(undefined);
  const handle = Picker.mount(el, { data, onSubmit, ...props });
  click(el.querySelector(".aui-btn--primary"));
  await tick();
  return { handle, onSubmit };
};

it("the second try has only the two that failed, by name", async () => {
  const { handle, onSubmit } = await partly();
  expect(el.textContent).toContain("Lee Kim"); // the app gave only its id
  click(button("Try these 2 again"));
  await tick();
  expect(onSubmit).toHaveBeenLastCalledWith({ selected: ["lee", "sam"], labels: ["Lee Kim", "Sam Patel"], retry: true });
  expect(handle.screen()).toMatchObject({ phase: "done", selected: ["priya", "lee", "sam"] });
});

it("left out: the agent hears which ones didn't go through", async () => {
  const { handle } = await partly();
  click(button("Leave them out"));
  expect(handle.screen()).toMatchObject({ phase: "partial", text: '1 of 3 in "Reviewers" went through. Not these: Lee Kim, Sam Patel.', selected: ["priya"] });
});
