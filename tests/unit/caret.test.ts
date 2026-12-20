// A field's value set from data while the user is in it: the caret stays at the text it was at.
import { describe, expect, it } from "vitest";
import { holdCaret, setFieldValue, shift } from "../../src/core/caret.ts";

describe("the caret when the text around it changes", () => {
  it("stays before a change after it, moves with a change before it, goes to the end of a change over it", () => {
    expect(shift("one two", "one two three", 3, 3)).toEqual([3, 3]);
    expect(shift("one two", "zero one two", 3, 7)).toEqual([8, 12]);
    expect(shift("one two three", "one 2 three", 6, 6)).toEqual([5, 5]);
    expect(shift("", "abc", 0, 0)).toEqual([3, 3]);
    expect(shift("abc", "", 2, 3)).toEqual([0, 0]);
  });

  it("setFieldValue keeps the selection of the focused field, and leaves an equal value alone", () => {
    const ta = document.body.appendChild(document.createElement("textarea"));
    ta.value = "one two";
    ta.focus();
    ta.setSelectionRange(4, 7);
    setFieldValue(ta, "zero one two");
    expect([ta.value, ta.selectionStart, ta.selectionEnd]).toEqual(["zero one two", 9, 12]);
    setFieldValue(ta, "zero one two");
    expect(ta.selectionStart).toBe(9);
    ta.remove();
  });

  it("holdCaret puts the user back after a redraw that changed the text, moved the field or drew it anew; nobody in it: nothing", () => {
    const root = document.body.appendChild(document.createElement("div"));
    const other = document.createElement("input"), ta = document.createElement("textarea");
    root.append(other, ta);
    const nobody = holdCaret(root, () => other);
    ta.value = "one two";
    nobody();
    expect(root.contains(document.activeElement)).toBe(false);

    ta.focus();
    ta.setSelectionRange(4, 7);
    const back = holdCaret(root, () => null);
    ta.value = "zero one two";
    root.prepend(ta);
    back();
    expect(document.activeElement).toBe(ta);
    expect([ta.selectionStart, ta.selectionEnd]).toEqual([9, 12]);

    const again = document.createElement("textarea");
    const anew = holdCaret(root, (was) => { expect(was).toBe(ta); return again; });
    again.value = "one two";
    ta.replaceWith(again);
    anew();
    expect(document.activeElement).toBe(again);
    expect([again.selectionStart, again.selectionEnd]).toEqual([4, 7]);
    root.remove();
  });
});
