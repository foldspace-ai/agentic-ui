WebMCP is a proposed web standard: a page offers **tools**, and an agent outside the page (the one in the user's browser, for example) uses them instead of guessing where to click. Every card that asks the user for something is such a tool, with nothing to set up: **FormApproval**, **Wizard**, **AskUserQuestion**, **Picker**, **Checklist** and **Confirm**.

What happens, with a "New deal" FormApproval on the page:

1. The browser lists a tool, `new_deal_form`, with each field's name, type, choices and description.
2. The user asks their agent to fill in the deal. The values show in the card, marked like any other change, and the card gets an outline.
3. The user checks them, changes what they want and presses the card's button. The agent waits for that, unless you let it send (below).
4. `onSubmit` runs as always, and the agent is told how it ended: the same as `handle.screen()`, with "done", "cancelled", "failed" and why. So the text of an error you throw reaches the agent too: keep secrets out of it.

In a browser without WebMCP nothing is added to the page. Where it stands: ChatGPT's desktop app has it in its own browser ([site tools](https://learn.chatgpt.com/docs/webmcp)), and it is a trial in Chrome since version 149 (your site [joins the origin trial](https://developer.chrome.com/docs/ai/webmcp), or for yourself turn on `chrome://flags/#enable-webmcp-testing`), and it can still change.

Never offered to the agent: a field marked `sensitive: true`, a password, a file, and the word the user types in Confirm (`confirmWord`). The other components have no form to fill in, so they aren't tools; `screen()` says what is on them.

**Let the agent send it too**, without the user's check. Off by default:

| Where | How |
|---|---|
| One card | `webmcp: { submit: true }` |
| The whole page, or a part of it | `data-aui-webmcp="submit"` on `<body>` or any element around the cards, before they are drawn |
| Not this card, on such a page | `webmcp: { submit: false }` |

Then one call fills the card in, checks it and runs `onSubmit`. With something missing or wrong nothing is sent, and the agent is told what. Your own agent hears who it was: `screen()` says `An agent in the browser sent "New deal".`, not `The user approved "New deal".` **Confirm is always the user's to answer**: its whole point is that a person says yes.

Without it, the tool tells the agent not to press the button, and waits. That is what the tool does, not a lock: an agent that controls the browser can click on any page. Check on your server what must not happen by mistake.

**Your own name and words**, or off:

```js
import { FormApproval } from "@foldspace_npm/agentic-ui";

FormApproval.mount(document.body.appendChild(document.createElement("div")), {
  data: { title: "New deal", fields: [{ id: "amount", label: "Amount", type: "number" }] },
  webmcp: { name: "create_deal", description: "Creates a deal in the sales pipeline." }, // webmcp: false turns it off
  onSubmit: (result) => console.log(result),
});
```

On a tag it is an attribute: `<aui-form-approval webmcp="false">`. For a whole page, or a part of it: `data-aui-webmcp="off"` on `<body>` or any element around the components, before they are drawn.

How it is built: each card registers its tool in JavaScript (`document.modelContext.registerTool`) while it waits for the user, and takes it back after the answer. Nothing is added to your page. It isn't an HTML form with `toolname`, because ChatGPT's browser doesn't list those (December 2026). What an agent sends is checked first: a value of the wrong kind (a choice that isn't there, a text for a number, more choices than the card takes) changes nothing, and the agent is told why. An address or a date that breaks your own rules shows its message in the card, as when the user types it. Two cards with the same title get two names: `new_deal_form` and `new_deal_form_2`. In a sandboxed frame without an origin there is no tool.
