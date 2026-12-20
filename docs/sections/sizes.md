Every component picks its size from the width it gets, not from the screen's. The same card is compact in a chat and full on a page, with nothing to set.

| | Compact | Full |
|---|---|---|
| A card | under 640 px, as in a chat column | from 640 px, with every row, filter and action |
| A canvas | under 520 px: its title and "Open on a computer", nothing else | from 520 px: the whole canvas |

- It switches while the space changes, 20 px past the limit, so it never flickers. What the user typed and opened stays.
- `size: "full"` or `size: "compact"` forces one; `size: "auto"`, the default, gives the choice back.
- **Cards work on desktop and mobile. Canvases are for desktop.** Where a canvas has no room it is one small box, and `screen()` tells your agent that the user can't see its content there. Loading, empty and error still show in it. Its words are the label `onComputer`.

**The chat box is optional.** Many chats have a box of their own for a canvas that is open beside them. If yours has none, each canvas has one: `X.Card` shows the title, one line of state and an Open button (no button without `onOpen`).

```js
import { OnboardingCanvas } from "@foldspace_npm/agentic-ui";

const data = {
  title: "Set up your workspace",
  steps: [
    { id: "invite", title: "Invite your team", detail: "Add teammates by email.", done: false },
    { id: "project", title: "Create a project", detail: "Pick a template or start blank.", done: false },
  ],
  current: "invite",
};
const chat = document.body.appendChild(document.createElement("div"));
const beside = document.body.appendChild(document.createElement("div"));

const card = OnboardingCanvas.Card.mount(chat, {
  data,
  onOpen() {
    const canvas = OnboardingCanvas.mount(beside, {
      data,
      onDataChange({ data }) {
        canvas.update({ data });
        card.update({ data }); // "1 of 2 done"
      },
    });
    card.update({ open: true });
  },
});
```
