// A field marked sensitive never shows in what a form leaves in the chat after it was sent.
import { afterEach, describe, expect, it } from "vitest";
import { FormApproval, FormCanvas, Wizard } from "../../src/index.ts";
import { click, tick } from "./helpers.ts";

const still = { theme: { motion: "none" as const }, locale: "en-GB" };
const NAME = { id: "name", label: "Name", type: "text", value: "Orders", required: true }, KEY = { id: "key", label: "API key", type: "text", value: "key_9f31c2", required: true, sensitive: true };
const REST = ["A", "B"].map((value) => ({ id: value, label: value, type: "text", value, required: true }));
const fields = [KEY, NAME, ...REST], values = Object.fromEntries(fields.map((f) => [f.id, f.value]));

const forms = {
  FormApproval: (receipt?: object) => ({ C: FormApproval, submit: ".aui-form__submit", data: { title: "New connection", fields, receipt } }),
  Wizard: (receipt?: object) => ({ C: Wizard, submit: ".aui-wizard__next, .aui-wizard__submit", data: { title: "New connection", steps: [{ id: "one", title: "Connection", fields }], receipt } }),
  FormCanvas: (receipt?: { fields?: string[] }) => ({ C: FormCanvas, submit: ".aui-form-canvas__submit", data: { title: "New connection", sections: [{ id: "one", title: "Connection", fields }], values, receiptFields: receipt?.fields } }),
} as const;
const send = async (name: keyof typeof forms, receipt?: { fields?: string[] }) => {
  const { C, submit, data } = forms[name](receipt), el = document.body.appendChild(document.createElement("div"));
  let sent: any;
  (C as typeof FormApproval).mount(el, { data: data as never, onSubmit: (r) => { sent = r; }, size: "full", ...still });
  for (let i = 0; i < 2 && !sent; i++) { click(el.querySelector(submit)); await tick(); }
  return { el, sent };
};
afterEach(() => document.body.replaceChildren());

describe.each(Object.keys(forms) as (keyof typeof forms)[])("%s, sent with an API key in it", (name) => {
  it("the app gets the key; what stays in the chat doesn't show it, and the next fields take its place", async () => {
    const { el, sent } = await send(name);
    expect(sent.values.key).toBe("key_9f31c2");
    expect(el.textContent).not.toContain("key_9f31c2");
    expect(el.textContent).not.toContain("API key");
    for (const word of ["Orders", "A", "B"]) expect(el.textContent).toContain(word);
  });

  it("also when the app asked for that field in the receipt", async () => {
    const { el, sent } = await send(name, { fields: ["key", "name"] });
    expect(sent.values.key).toBe("key_9f31c2");
    expect(el.textContent).not.toContain("key_9f31c2");
    expect(el.textContent).toContain("Orders");
  });
});

it.each([["FormApproval", FormApproval], ["Wizard", Wizard]] as const)("%s: the saved answer of a chat opened again doesn't show it either", (name, C) => {
  const el = document.body.appendChild(document.createElement("div"));
  (C as typeof FormApproval).mount(el, { data: forms[name]().data as never, answer: { approved: true, values }, ...still });
  expect(el.textContent).not.toContain("key_9f31c2");
  expect(el.textContent).toContain("Orders");
});
