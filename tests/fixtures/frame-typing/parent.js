// The page around the frame: counts the card's submissions and settles them (settle(false) is a failed save).
const q = new URLSearchParams(location.search);
const frame = document.createElement("iframe");
if (q.get("sandbox")) frame.setAttribute("sandbox", "allow-scripts");
frame.src = `${q.get("origin") ?? ""}/tests/fixtures/frame-typing/card.html`;
document.body.append(frame);
window.submits = 0;
addEventListener("message", (e) => {
  if (e.data.submit) window.submits++;
  if (e.data.ready) window.ready = true;
  if (e.data.text) window.text = e.data.text;
  if ("focus" in e.data) window.focused = e.data.focus;
});
window.settle = (ok) => frame.contentWindow.postMessage({ ok }, "*");
