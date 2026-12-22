// Every control has a name that doesn't change with the language or the look (data-fs-control) and says what pressing it does
// (data-fs-kind), in every example of ./testing and in both sizes: a test, or an agent that tests the page, finds it by that.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import * as lib from "../../src/index.ts";
import { fixtures } from "../../src/testing/index.ts";
import { COMPONENTS } from "../e2e/components.ts";
import { captureWarnings, click, tick } from "./helpers.ts";

type Any = any;
const CONTROLS = "a[href], button, input, select, textarea, summary, [contenteditable], [role=gridcell][data-type]"; // a table's cell with a value; the one with the checkbox holds a control
const get = (name: string) => name.split(".").reduce((x: Any, key) => x[key], lib);

function check(root: Element, where: string, unique = true): string[] {
  const seen = new Set<string>(), wrong: string[] = [];
  for (const el of root.querySelectorAll(CONTROLS)) {
    if (el.parentElement?.closest("[contenteditable]")) continue; // a link in a text that is being edited
    const name = el.getAttribute("data-fs-control"), kind = el.getAttribute("data-fs-kind");
    const what = `${where}: <${el.tagName.toLowerCase()} class="${el.className}"> ${name}`;
    if (!name || !/^[a-z0-9_:-]+$/.test(name)) wrong.push(`${what} has no name`);
    else if (unique && seen.has(name)) wrong.push(`${what} is there twice`);
    if (!["input", "commit", "leave"].includes(kind!)) wrong.push(`${what} has kind ${kind}`);
    seen.add(name!);
  }
  return wrong;
}

/** Everything the app can listen to, so every button that depends on it is there. */
const callbacks = (C: Any) => Object.fromEntries([...Object.keys(C.def.events), "cancel", "submit"].map((e) => [`on${e[0]!.toUpperCase()}${e.slice(1)}`, () => {}]));
const withButtons = (state: Any) => (state?.kind === "empty" ? { ...state, action: { label: "Start over", onClick() {} } } : state?.kind === "error" ? { ...state, details: "503", retry() {} } : state);
const place = () => document.body.appendChild(document.createElement("div"));

afterEach(() => { document.body.innerHTML = ""; });

describe("every control has a name and a kind", () => {
  for (const name of COMPONENTS) for (const size of ["full", "compact"] as const) {
    it(`${name}, ${size}`, async () => {
      const C = get(name), wrong: string[] = [];
      let found = 0;
      await captureWarnings(() => {
        for (const [example, props] of Object.entries((fixtures as Any)[name.split(".")[0]!]) as [string, Any][]) {
          const el = place();
          const h = C.mount(el, { ...callbacks(C), ...props, state: withButtons(props.state), size, open: name.endsWith(".Card") ? false : undefined });
          found += el.querySelectorAll(CONTROLS).length;
          wrong.push(...check(el, example, example !== "bad"));
          h.destroy();
        }
      });
      expect(wrong).toEqual([]);
      expect(found, "controls looked at").toBeGreaterThan(0);
    });
  }

  it("after the answer too: partly done, not confirmed, and the receipt's link", async () => {
    for (const [out, names] of [
      [{ status: "partial", done: 1, total: 2, failed: [{ id: "b" }] }, ["leave-out", "retry-failed"]],
      [{ status: "unknown" }, ["check"]],
      [{ url: "https://example.com/1" }, ["done-link"]],
    ] as [Any, string[]][]) {
      const el = place();
      const h = lib.Confirm.mount(el, { data: { title: "Go?", changes: [] } as Any, onSubmit: () => out, onCheck: () => out } as Any);
      click(el.querySelector('[data-fs-control="confirm"]'));
      await tick();
      expect(check(el, JSON.stringify(out))).toEqual([]);
      expect([...el.querySelectorAll(CONTROLS)].map((x) => x.getAttribute("data-fs-control"))).toEqual(names);
      h.destroy();
    }
  });

  it("a row's control has the record's id, and a name survives a redraw", async () => {
    const el = place(), records = [{ id: "42", title: "Acme" }, { id: "Lead 7", title: "Globex" }];
    const h = lib.RecordsList.mount(el, { data: { title: "Accounts", records } as Any, onRecordClick() {} } as Any);
    const names = () => [...el.querySelectorAll("button")].map((b) => b.getAttribute("data-fs-control"));
    expect(names()).toEqual(["row:42:open", "row:lead-7:open"]);
    h.update({ labels: { x: "y" } } as Any);
    expect(names()).toEqual(["row:42:open", "row:lead-7:open"]);
  });

  it("testId is on the component's root, and goes when it is taken away", () => {
    const el = place();
    const h = lib.Confirm.mount(el, { data: { title: "Go?", changes: [] } as Any, testId: "delete-deal" } as Any);
    expect(el.firstElementChild!.getAttribute("data-testid")).toBe("delete-deal");
    h.update({ testId: undefined } as Any);
    expect(el.firstElementChild!.hasAttribute("data-testid")).toBe(false);
  });
});

describe("the names of the contract", () => {
  const names = (C: Any, props: Any) => {
    const el = place();
    C.mount(el, { ...callbacks(C), ...props, size: "full" });
    return Object.fromEntries([...el.querySelectorAll("[data-fs-control]")].map((x) => [x.getAttribute("data-fs-control"), x.getAttribute("data-fs-kind")]));
  };
  it("a form: its fields, submit (a commit) and cancel", () => {
    const got = names(lib.FormApproval, fixtures.FormApproval.default);
    expect(got).toMatchObject({ submit: "commit", cancel: "input" });
    for (const f of fixtures.FormApproval.default.data.fields as Any[]) expect(got[`field:${f.id.toLowerCase()}`], f.id).toBe("input");
  });
  it("what sends or changes something is a commit", () => {
    for (const [name, control] of [["Confirm", "confirm"], ["Picker", "submit"], ["Checklist", "submit"], ["FileUpload", "submit"], ["FormCanvas", "submit"], ["TableCanvas", "submit"], ["ArticleCanvas", "publish"], ["CodeCanvas", "run"], ["CodeCanvas", "save"]] as const) {
      expect(names(get(name), (fixtures as Any)[name].default)[control], `${name} ${control}`).toBe("commit");
    }
  });
});

it("no component is missing from the test", () => {
  const dirs = readdirSync("src/components").filter((d) => existsSync(join("src/components", d, "index.ts")));
  expect(new Set(COMPONENTS.map((c) => c.split(".")[0])).size).toBe(dirs.length);
  expect(readFileSync("docs/which-one.json", "utf8")).toContain("patterns");
});
