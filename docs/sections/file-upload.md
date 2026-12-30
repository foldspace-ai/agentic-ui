The files go to your server, and only references reach the agent: `{ id, url?, name, size }` for each file, never what is in it. To let the agent read a file, give it a tool of yours that opens it by its `id`.

- **FileUpload** is a card that asks for files and nothing else.
- **A field of `type: "file"`** is for a file among other answers, in FormApproval, Wizard and FormCanvas: `{ id: "contract", label: "Contract", type: "file", accept: ".pdf", maxFiles: 1 }`. Its value in `onSubmit` is a list of the same references.

ArticleCanvas has an `onUpload` too, for the images the user adds to the article. There it returns `{ url }`: the address readers load the image from. Without it the user gives an address.

The two above need the same callback, `onUpload(file, { progress, signal, field })`. It runs once per file, as soon as the user adds it:

- **`progress(part)`**: how much is sent, from 0 to 1. Leave it out, and the file shows as uploading with no percent.
- **`signal`**: aborted when the user takes the file away or cancels. Stop your request then.
- **`field`**: the `id` of the form's field the file is for (`"contract"`), so one callback can serve several. FileUpload has no fields, so there it is missing.
- **Return `{ id, url? }`**: how your app finds the file again. Throw or reject: the file shows your error's message, and the user can try it again.

```js
import { FileUpload } from "@foldspace_npm/agentic-ui";

/** Sends one file to your server, which answers with { "id": "file_81" }. */
const onUpload = (file, { progress, signal }) => new Promise((resolve, reject) => {
  const request = new XMLHttpRequest(); // fetch can't tell how much it has sent
  request.upload.onprogress = (sent) => progress(sent.loaded / sent.total);
  request.onload = () => (request.status < 300 ? resolve(JSON.parse(request.responseText)) : reject(new Error("The server didn't take it.")));
  request.onerror = request.onabort = () => reject(new Error("The connection was lost."));
  signal.addEventListener("abort", () => request.abort());
  const body = new FormData();
  body.append("file", file);
  request.open("POST", "/api/files"); // your server
  request.send(body);
});

FileUpload.mount(document.body.appendChild(document.createElement("div")), {
  data: { title: "Files for the report", accept: ".pdf,.csv", maxSize: 10000000, maxFiles: 5 },
  onUpload,
  onSubmit: ({ files }) => console.log("tell the agent:", files), // [{ id: "file_81", name: "lease.pdf", size: 48211 }]
});
```

`accept`, `maxSize` (in bytes) and `maxFiles` are checked in the browser, before anything is sent. Check the type and the size on your server too.
