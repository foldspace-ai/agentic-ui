// One component in every example of ./testing: ?c=KpiTiles (or OnboardingCanvas.Card), ?form=js|tag, ?mode=light|dark,
// ?dir=rtl, ?motion=on, ?only=default, ?width=412 (a chat column), ?pointer=coarse (a finger). The components and the examples come from the built package, like in an app.
import * as js from "../../../dist/index.js";
import { components } from "../../../dist/elements.js";
import { fixtures } from "../../../dist/testing.js";

type Any = any;
const q = new URLSearchParams(location.search);
const name = q.get("c") ?? "KpiTiles", dir = q.get("dir") === "rtl" ? "rtl" : "ltr", mode = q.get("mode") ?? "light", only = q.get("only");
document.documentElement.dir = dir;
document.documentElement.lang = dir === "rtl" ? "he-IL" : "en-US";
js.applyTheme(document.documentElement, { mode, ...(q.get("motion") === "on" ? {} : { motion: "none" }) } as Any);

const C = name.split(".").reduce((x: Any, key) => x[key], js);
const tag = components.find((c: Any) => c.name === name)!.tag;
/** The examples are plain JSON: the buttons of the empty and error states come with the app's functions. */
const withButtons = (state: Any) => (state?.kind === "empty" ? { ...state, action: { label: "Start over", onClick() {} } } : state?.kind === "error" ? { ...state, retry() {} } : state);
const app = document.getElementById("app")!, width = Number(q.get("width"));
if (q.get("pointer")) app.dataset.auiPointer = q.get("pointer")!;

for (const [example, props] of Object.entries((fixtures as Any)[name.split(".")[0]!]) as [string, Any][]) {
  if (only ? only !== example : example === "bad") continue;
  const section = app.appendChild(document.createElement("section"));
  section.id = example;
  section.appendChild(document.createElement("h2")).textContent = `${name}: ${example}`;
  const all = { ...props, ...(props.state ? { state: withButtons(props.state) } : {}), locale: document.documentElement.lang };
  if (q.get("form") === "tag") section.append(Object.assign(document.createElement(tag), all));
  else C.mount(section.appendChild(document.createElement("div")), all);
  if (width) (section.lastElementChild as HTMLElement).style.width = `${width}px`;
}
(window as Any).ready = true;
