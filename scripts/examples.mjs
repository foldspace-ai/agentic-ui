// The live examples of a component (site/examples/<component>.ts), for the site and for the use cases in the package.
import { build } from "esbuild";
import { dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

/** The examples of one file, checked: a mistake stops the build and names the file. `c`: the component's name and events. */
export async function readExamples(file, c) {
  const out = await build({ entryPoints: [file], bundle: true, write: false, format: "esm", platform: "neutral", target: "es2022", logLevel: "silent" });
  const { examples } = await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString("base64")}`);
  const wrong = (text) => new Error(`${relative(ROOT, file)}: ${text}`);
  if (!Array.isArray(examples) || !examples.length) throw wrong("it must export `examples`, a list.");
  const seen = new Set();
  for (const e of examples) {
    if (!/^[a-z0-9-]+$/.test(e.id ?? "")) throw wrong(`an id is lowercase words and dashes, not ${JSON.stringify(e.id)}.`);
    if (seen.has(e.id)) throw wrong(`"${e.id}" twice.`);
    seen.add(e.id);
    for (const k of ["title", "when", "ask", "say"]) if (!e[k]) throw wrong(`${e.id}: no ${k}.`);
    if (!e.props?.data) throw wrong(`${e.id}: no props.data.`);
    JSON.stringify([e.props, e.returns], (k, v) => {
      if (typeof v === "function") throw wrong(`${e.id}: ${k} is a function. Props and answers are plain JSON; the page adds the callbacks.`);
      return v;
    });
    if (e.returns?.fails && !c.events.some((x) => x.name === "submit" && x.detail.includes("selected:"))) throw wrong(`${e.id}: \`fails\` is about the rows the user picked, and ${c.name}'s onSubmit has no \`selected\`.`);
    if (e.returns) for (const [name, callback] of [["submit", "onSubmit"], ...(e.returns.check ? [["check", "onCheck"]] : [])]) {
      if (!c.events.some((x) => x.name === name)) throw wrong(`${e.id}: it returns an answer, and ${c.name} has no ${callback}.`);
    }
  }
  return examples;
}
