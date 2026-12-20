// A small MCP Apps host for docs/agents/mcp-apps.md: the official client and AppBridge, the view in a sandboxed iframe
// (an opaque origin, the spec's default CSP). Bundled with the example's own packages (mcp-apps.spec.ts). Everything the
// view sends for the model is in window.forModel.
// Plain JS: its imports resolve in examples/mcp-apps, not here.
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { AppBridge, PostMessageTransport } from "@modelcontextprotocol/ext-apps/app-bridge";

const CSP = "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' data:; connect-src 'none'";
window.forModel = [];
window.refuseMessages = false;

const client = new Client({ name: "test-host", version: "1.0.0" });
const connected = client.connect(new StreamableHTTPClientTransport(new URL("/mcp", location.origin)));

window.tools = async () => (await connected, (await client.listTools()).tools);

/** Shows a tool's view in a new frame, and gives it the input and then the result, as the spec says. */
async function show(name, args, theme, getResult) {
  const tool = (await window.tools()).find((t) => t.name === name);
  const { contents: [view] } = await client.readResource({ uri: tool._meta.ui.resourceUri });
  if (view.mimeType !== "text/html;profile=mcp-app") throw new Error(`not a view: ${view.mimeType}`);
  const frame = Object.assign(document.createElement("iframe"), { sandbox: "allow-scripts", style: "width:640px;height:420px;border:0" });
  document.getElementById("app").append(frame);
  const bridge = new AppBridge(client, { name: "test-host", version: "1.0.0" }, { serverTools: {}, message: { text: {} }, updateModelContext: { text: {} } }, { hostContext: { theme } });
  bridge.onmessage = async (params) => {
    if (window.refuseMessages) return { isError: true };
    window.forModel.push({ message: params });
    return {};
  };
  bridge.onupdatemodelcontext = async (params) => { window.forModel.push({ context: params }); return {}; };
  const ready = new Promise((done) => { bridge.oninitialized = done; });
  await bridge.connect(new PostMessageTransport(frame.contentWindow, frame.contentWindow));
  frame.srcdoc = `<meta http-equiv="Content-Security-Policy" content="${CSP}">${view.text}`;
  await ready;
  await bridge.sendToolInput({ arguments: args });
  const result = await getResult();
  await bridge.sendToolResult(result);
  return result;
}

/** The model calls a tool: the host runs it and shows its view. The result waits for window.release() when hold is set. */
window.callTool = async (name, args, { hold = false, theme = "light" } = {}) => {
  const result = await show(name, args, theme, async () => {
    if (hold) await new Promise((done) => { window.release = done; });
    return client.callTool({ name, arguments: args });
  });
  window.saved = { name, args, result };
  return result;
};

/** The user opens the saved chat again: a new frame with the call's input and result as they were. The tool doesn't run again. */
window.reopen = async ({ keepOpen = false, dropMeta = false } = {}) => {
  if (!keepOpen) document.getElementById("app").replaceChildren();
  const { name, args, result } = JSON.parse(JSON.stringify(window.saved));
  if (dropMeta) delete result._meta; // a host that keeps only what the model sees
  await show(name, args, "light", async () => result);
};
