const app = document.getElementById("app");
const tell = (message) => parent.postMessage(message, "*");
let settle;
AgenticUI.Confirm.mount(app, {
  data: { title: "Add 5 seats", summary: "From 20 to 25." }, theme: { motion: "none" },
  onSubmit: () => new Promise((ok, fail) => { tell({ submit: 1 }); settle = (good) => (good ? ok() : fail(new Error("Not added"))); }),
});
addEventListener("message", (e) => settle(e.data.ok));
// What the card shows and which of its buttons has the focus, each time it changes.
new MutationObserver(() => tell({ text: app.innerText })).observe(app, { subtree: true, childList: true, characterData: true });
addEventListener("focusin", (e) => tell({ focus: e.target.textContent }));
addEventListener("focusout", () => tell({ focus: "" }));
tell({ ready: true });
