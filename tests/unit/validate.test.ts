// validate(): the compact validator for the JSON Schema subset gen-schemas produces.
import { describe, expect, it } from "vitest";
import { defineComponent } from "../../src/core/define.ts";
import { validate } from "../../src/core/validate.ts";

const schema = {
  $ref: "#/definitions/DemoData",
  definitions: {
    DemoData: {
      type: "object",
      properties: {
        title: { type: "string" },
        mode: { type: "string", enum: ["a", "b"] },
        count: { type: "integer", minimum: 0 },
        items: { type: "array", maxItems: 3, minItems: 1, items: { $ref: "#/definitions/Item" } },
        link: { type: "object", properties: { href: { type: "string", format: "safe-url" } }, required: ["href"] },
        value: { type: ["number", "string"] },
        either: { anyOf: [{ type: "boolean" }, { type: "object", properties: { x: { type: "number" } }, required: ["x"] }] },
        fixed: { type: "string", const: "yes" },
      },
      required: ["title", "items"],
    },
    Item: { type: "object", properties: { id: { type: "string" }, n: { type: "number" } }, required: ["id"] },
  },
};

const Demo = defineComponent({
  name: "ValidateDemo", tag: "aui-validate-demo", kind: "read-only",
  meta: { title: "", whenToUse: "", whenNotToUse: "", mobile: "same" },
  parts: [], labels: {}, events: {}, reports: [], render() {},
}, schema);

describe("validate", () => {
  it("valid data gives no issues", () => {
    expect(validate(Demo, { title: "t", items: [{ id: "1" }], value: 3, either: true, fixed: "yes" })).toEqual([]);
    expect(validate(Demo, { title: "t", items: [{ id: "1" }], value: "3", either: { x: 1 } })).toEqual([]);
  });

  it("reports each problem with its JSON path", () => {
    const issues = validate(Demo, {
      items: [{ id: "1" }, { n: "x" }, { id: "3" }, { id: "4" }],
      mode: "c", count: -1.5, link: { href: "javascript:alert(1)" }, value: true, either: { x: "no" }, fixed: "no",
    });
    const byPath = Object.fromEntries(issues.map((i) => [i.path, i.message]));
    expect(byPath["data.title"]).toBe("is missing");
    expect(byPath["data.items[1].id"]).toBe("is missing");
    expect(byPath["data.items[1].n"]).toBe("should be a number, got string");
    expect(byPath["data.items"]).toBe("has 4 items; at most 3 are shown, the rest are cut");
    expect(byPath["data.mode"]).toBe('should be one of "a", "b"');
    expect(byPath["data.count"]).toMatch(/integer|at least 0/);
    expect(byPath["data.link.href"]).toBe("is not a safe URL (http, https, mailto, tel or a path); it is dropped");
    expect(byPath["data.value"]).toBe("should be a number or a string, got boolean");
    expect(byPath["data.either.x"]).toBe("should be a number, got string"); // the branch of the same type explains it
    expect(byPath["data.fixed"]).toBe('should be "yes"');
  });

  it("data that is not an object is one issue at the top", () => {
    expect(validate(Demo, "nope")).toEqual([{ path: "data", message: "should be an object, got string" }]);
    expect(validate(Demo, undefined)).toEqual([{ path: "data", message: "is missing" }]);
  });

  it("finds a component by name too, and says when the name is unknown", () => {
    expect(validate("ValidateDemo", { title: "t", items: [{ id: "1" }] })).toEqual([]);
    expect(validate("NoSuchThing", {})).toEqual([{ path: "", message: 'Unknown component "NoSuchThing"' }]);
  });
});
