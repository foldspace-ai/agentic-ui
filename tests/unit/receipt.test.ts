// Receipt: the one line an answered card leaves in the chat. It never claims more than what happened.
import { describe, expect, it, vi } from "vitest";
import { Receipt, type ReceiptProps } from "../../src/primitives/Receipt.ts";
import { Button } from "../../src/primitives/Button.ts";
import { click } from "./helpers.ts";

const show = (props: Partial<ReceiptProps> = {}) => document.body.appendChild(Receipt({ title: "7 items added", ...props }));
const part = (el: Element, name: string) => el.querySelector<HTMLElement>(`.aui-receipt__${name}`);

describe("Receipt", () => {
  it("says what happened, and a screen reader reads it as it comes", () => {
    const el = show({ text: "Order #1042 now has 21 items." });
    expect(el.getAttribute("role")).toBe("status");
    expect(part(el, "title")!.textContent).toBe("7 items added");
    expect(part(el, "text")!.textContent).toBe("Order #1042 now has 21 items.");
    expect(el.dataset.status).toBe("done");
    expect(part(el, "icon")!.getAttribute("aria-hidden")).toBe("true");
  });

  it("done, not sure and cancelled each have their own sign, not only their own color", () => {
    const sign = (status: ReceiptProps["status"]) => show({ status }).querySelector("path")!.getAttribute("d");
    expect(new Set([sign("done"), sign("unknown"), sign("cancelled")]).size).toBe(3);
    expect([sign("partial"), sign("failed")]).toEqual([sign("unknown"), sign("unknown")]);
  });

  it("a status it doesn't know is not shown as done", () => {
    expect(show({ status: "pending" as never }).dataset.status).toBe("unknown");
    expect(show({ status: "toString" as never }).dataset.status).toBe("unknown");
  });

  it("a link opens what was made; an unsafe one is dropped", () => {
    const onClick = vi.fn((e: MouseEvent) => e.preventDefault());
    const link = part(show({ link: { label: "Open", href: "/orders/1042", onClick } }), "link")!;
    expect([link.tagName, link.getAttribute("href"), link.textContent]).toEqual(["A", "/orders/1042", "Open"]);
    click(link);
    expect(onClick).toHaveBeenCalledOnce();
    expect(part(show({ link: { label: "Open", href: "javascript:alert(1)" } }), "link")).toBeNull();
    const button = part(show({ link: { label: "Open", onClick } }), "link")!;
    expect(button.tagName).toBe("BUTTON");
    click(button);
    expect(onClick).toHaveBeenCalledTimes(2);
    expect(part(show({ link: { label: "Open" } }), "link")).toBeNull();
  });

  it("holds buttons under its text", () => {
    const el = show({ status: "unknown", title: "We don't know if it was saved", actions: Button({ label: "Check for me" }) });
    expect(part(el, "actions")!.textContent).toBe("Check for me");
    expect(part(show(), "actions")).toBeNull();
  });

  it("takes the focus when the card had it, and is then read out once", () => {
    const el = show({ focused: true });
    expect([el.getAttribute("tabindex"), el.getAttribute("aria-live")]).toEqual(["-1", "off"]);
    expect(show().hasAttribute("tabindex")).toBe(false);
  });
});
