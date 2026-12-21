The pieces the components are built from, to use in a card of your own. Each is a function from `@foldspace_npm/agentic-ui` that takes props and returns an element. Put it in an element with the class `aui`, which carries the theme. Like the components, a part needs the stylesheet, which the app imports once, in its entry: `import "@foldspace_npm/agentic-ui/agentic-ui.css"`.

```js
import { DownloadButton, toCsv } from "@foldspace_npm/agentic-ui";

const columns = [{ key: "number", label: "Invoice" }, { key: "total", label: "Total" }];
const invoices = [{ number: "1042", total: 129.5 }, { number: "1043", total: 80 }];

const el = document.createElement("div");
el.className = "aui";
el.append(DownloadButton({ label: "Download CSV", filename: "invoices.csv", content: () => toCsv(invoices, columns) }));
document.body.append(el);
```

| Part | What the user gets | Main props |
|---|---|---|
| `SearchField` | A search box with a button to clear it, and "2 of 9" beside it | `label`, `value`, `onInput(value)`, `found`, `total` |
| `Combobox` | A dropdown to search in. With `other`, a text that isn't in the list counts too | `label`, `options`, `value`, `onChange(value, { other })` |
| `DateRange` | A first and a last day. It says itself when the end is before the start | `label`, `from`, `to`, `min`, `max`, `onChange({ from, to }, { ok })` |
| `Tabs` | One of a few views, also with the arrow keys | `label`, `tabs`, `selected`, `onSelect(id)`, `panel(id)` |
| `Pager` | "11–20 of 143" and the pages around it | `label`, `page` (from 1), `size`, `total`, `onPage(page)` |
| `ShowMore` | The first rows of a list, then "Show all 24" | `label`, `total`, `rows(count)`, `first`, `notShown` |
| `BeforeAfter` | Each value before and after a change | `changes` (`label`, `from`, `to`, `format`) |
| `FileDrop` | A place to drop, browse or paste files, and a row per file | `label`, `hint`, `files`, `onFiles(files)`, `onRemove(id)`, `onRetry(id)` |
| `DownloadButton` | A file the page makes itself; nothing is sent anywhere | `label`, `filename`, `content`, `onError(error)` |
| `Receipt` | How it ended: `done`, `partial`, `unknown`, `failed` or `cancelled` | `status`, `title`, `text`, `link`, `actions` |

- **Every word can be yours.** A field has `label`, `hint` and `error`; a part's own words are in `labels`: `Pager({ …, labels: { next: "Nächste Seite" } })`. Numbers and dates follow `locale`.
- **A part keeps what the user does.** The open list, the chosen tab and the page stay without you drawing it again. Draw a new one only when your data changes.
- **`Combobox` in a card that you draw again needs an `id`** that stays the same: an open list is found by it.
- **`FileDrop` keeps the keyboard's place** when a file or the drop area goes away, if you draw the new one in the place of the old one inside `onFiles`, `onRemove` or `onRetry`. Drawn again later, for the progress, the focus is yours to put back.
- **`FileDrop` hands over every file as it is.** Check the type, the size and the number yourself, and say what is wrong in `error` or in the file's `note`.
- **`toCsv(rows, columns)`** puts a `'` in front of a text that starts with `=`, `+`, `-`, `@` or a tab, so that a spreadsheet doesn't run it as a formula. Real numbers stay numbers, also below zero.
- **`DownloadButton` in a sandboxed frame** needs `allow-downloads` on the frame. Without it the browser saves nothing, and tells nobody.
