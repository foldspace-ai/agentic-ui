import { applyTheme, Confirm, type ConfirmData } from "@foldspace_npm/agentic-ui/inline"; // the styles are inside
import { App } from "@modelcontextprotocol/ext-apps";

const app = new App({ name: "seats", version: "1.0.0" });
let add = 0, cardId = "", data: ConfirmData;

const card = Confirm.mount(document.body, {
  state: "loading",
  onSubmit: () => answer(true),
  onCancel: () => answer(false),
});

/** Your server keeps the answer, and makes the change when it is a yes. */
async function answer(confirmed: boolean) {
  await callTool("answer_add_seats", { add, confirmed }).catch(() => {}); // it failed, or the connection did: load() shows which
  // No answer saved. Throw: the card stays open, and the agent hears nothing.
  if (!await load()) throw new Error(confirmed ? "The seats weren't added. Try again." : "That didn't go through. Try again.");
}

/** Shows what your server has for this card: an answer, a change being made, or neither (the buttons). True with an answer. */
async function load() {
  try {
    for (;;) {
      const { saving, answer, isNew } = await callTool("saved_answer") as { saving: boolean; answer?: { confirmed: boolean }; isNew: boolean };
      if (!saving) {
        card.update({ state: "ready", data, answer });
        if (isNew) void tellAgent(answer!.confirmed ? `I confirmed. The ${add} seats were added.` : "I cancelled. No seats were added.");
        return !!answer;
      }
      card.update({ state: "loading", data: { ...data, subtitle: "Saving…" } });
      await new Promise((done) => setTimeout(done, 1000));
    }
  } catch (error) {
    card.update({ state: { kind: "error", text: "This card didn't load.", retry: load } });
    throw error;
  }
}

/** A tool that fails answers with isError, it doesn't throw. This does. */
async function callTool(name: string, input = {}) {
  const { isError, structuredContent } = await app.callServerTool({ name, arguments: { cardId, ...input } });
  if (isError) throw new Error(`${name} failed`);
  return structuredContent;
}

/** A chat message starts the agent's next turn. A host may refuse it: then leave the answer in the model's context. */
async function tellAgent(text: string) {
  const content = [{ type: "text" as const, text }];
  const sent = await app.sendMessage({ role: "user", content }).catch(() => ({ isError: true }));
  if (sent.isError) await app.updateModelContext({ content }).catch(console.error);
}

/** In place of a card that can't be answered: nothing to confirm or cancel. */
function showLine(text: string) {
  card.destroy();
  document.body.append(Object.assign(document.createElement("p"), { textContent: text, style: "font: 14px system-ui; color: var(--aui-text)" }));
}

// Set the handlers before connect(): the host sends the input and the result as soon as the view is ready.
app.ontoolinput = ({ arguments: input }) => { add = Number(input?.add); };
app.ontoolresult = ({ isError, structuredContent, _meta }) => {
  if (isError) return showLine("Something went wrong. Try again.");
  if (!_meta?.cardId) return showLine("This card didn't load."); // the host lost the id, and with it any answer
  cardId = String(_meta.cardId);
  data = structuredContent as unknown as ConfirmData;
  load().catch(console.warn); // the host loads the card again when the user reopens the chat: it may have an answer by now
};
const theme = () => applyTheme(document.body, { mode: app.getHostContext()?.theme ?? "auto" });
app.onhostcontextchanged = theme;
app.connect().then(theme);
