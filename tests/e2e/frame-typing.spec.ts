// The user presses Confirm in a frame, goes back to the chat box outside it and types. When the save settles, the focus
// stays in the chat box and no key they type presses anything in the card. Over the DevTools protocol, not Playwright's
// page: Playwright tells every frame that it has the focus, which hides exactly this. @cdp
import { chromium, expect, test } from "@playwright/test";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** Waits for what the page did, as long as a busy machine needs (Playwright gives 5 s): the page itself can take that long to load. */
const { poll } = expect.configure({ timeout: 15_000 });

/** A browser of our own with one page, and what a user does in it. */
async function browser() {
  const profile = mkdtempSync(join(tmpdir(), "aui-frame-"));
  // A temporary profile and no real keychain: without these flags macOS asks the user for their login password.
  // Its own process group (detached), so that all of its processes can be stopped.
  const child = spawn(chromium.executablePath(), ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--no-sandbox", "--use-mock-keychain", "--password-store=basic", "--window-size=900,700", "about:blank"], { stdio: "ignore", detached: true });
  let port = "";
  await poll(() => { try { port = readFileSync(join(profile, "DevToolsActivePort"), "utf8").split("\n")[0]!; } catch { /* not yet */ } return port; }).not.toBe("");
  const pages = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()) as { type: string; webSocketDebuggerUrl: string }[];
  const ws = new WebSocket(pages.find((p) => p.type === "page")!.webSocketDebuggerUrl);
  await new Promise((r) => { ws.onopen = r; });
  let id = 0;
  const waiting = new Map<number, (v: any) => void>();
  ws.onmessage = (m) => { const d = JSON.parse(String(m.data)); waiting.get(d.id)?.(d.result ?? d.error); };
  const send = (method: string, params: object = {}) => new Promise<any>((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  // Input to a frame in another process is delivered, but not always answered: nothing here waits for the answer. Each
  // step of the test waits for what the input did.
  const press = (code: string, windowsVirtualKeyCode: number, key = code, text?: string) => {
    void send("Input.dispatchKeyEvent", { type: text ? "keyDown" : "rawKeyDown", text, key, code, windowsVirtualKeyCode });
    void send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode });
  };
  return {
    go: (url: string) => send("Page.navigate", { url }),
    run: async (expression: string) => (await send("Runtime.evaluate", { expression, returnByValue: true })).result?.value,
    click: (x: number, y: number) => { for (const type of ["mousePressed", "mouseReleased"]) void send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 }); },
    press,
    type: (text: string) => { for (const ch of text) press(ch === " " ? "Space" : `Key${ch.toUpperCase()}`, ch === " " ? 32 : ch.toUpperCase().charCodeAt(0), ch, ch); },
    // The browser's other processes end after it, and write to the profile until then: it can be removed once they are gone.
    close: async () => {
      ws.close();
      process.kill(-child.pid!, "SIGKILL");
      await poll(() => { try { rmSync(profile, { recursive: true, force: true }); return "removed"; } catch (e) { return (e as Error).message; } }, "the browser's profile").toBe("removed");
    },
  };
}

for (const [frame, query] of [["same origin", ""], ["sandboxed", "?sandbox=1"], ["another origin", "?origin=http://localhost:PORT"]] as const) {
  test(`typing in the chat box beside a card in a frame (${frame}) never reaches the card, after a failed save and a good one @cdp`, async ({ baseURL }) => {
    test.setTimeout(90_000);
    const b = await browser();
    try {
      for (const ok of [false, true]) {
        await b.go("about:blank");
        await b.go(`${baseURL}/tests/fixtures/frame-typing/${query.replace("PORT", new URL(baseURL!).port)}`);
        await poll(() => b.run("window.ready")).toBe(true);
        // From the chat box into the frame, Cancel, Confirm: with the keyboard, since a synthetic click doesn't reach a frame
        // in another process.
        const inChat = async () => {
          b.click(100, 15);
          await poll(() => b.run("document.activeElement.id + (window.focused || '')"), "the focus is in the chat box").toBe("chat");
        };
        await inChat();
        // The focus goes to another process: the next key waits until it is there.
        for (const button of ["Cancel", "Confirm"]) {
          b.press("Tab", 9);
          await poll(() => b.run("window.focused"), `the focus is on ${button}`).toBe(button);
        }
        b.press("Enter", 13, "Enter", "\r");
        await poll(() => b.run("window.submits"), "Confirm was pressed").toBe(1);
        await inChat();
        b.type("never");
        await poll(() => b.run("document.getElementById('chat').value")).toBe("never");
        await b.run(`settle(${ok})`);
        await poll(() => b.run("window.text")).toContain(ok ? "Done" : "Not added");
        b.type(" mind");
        await poll(() => b.run("document.getElementById('chat').value"), `after a ${ok ? "good" : "failed"} save`).toBe("never mind");
        expect(await b.run("window.submits")).toBe(1);
      }
    } finally { await b.close(); }
  });
}
