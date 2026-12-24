// When and why to use a component, from docs/best-practices/<component>.json. The user's words, the case and the data are the
// examples on the site (site/examples/<component>.ts), so each is written once; the file adds the reason to each of them:
//   examples   per use case: why this component, and the closest wrong choice (`not`) with why it is wrong
//   states     the examples that only show a state (answered, a failure): the choice was already made there
//   do, dont   how to use it well
//   withOthers what it gives back, and the components it is often used with. Never a ready-made flow: that is the builder's decision
//   onPhone    canvases: what to use on a phone, where a canvas doesn't open
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { readExamples } from "./examples.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const KEYS = ["examples", "states", "do", "dont", "withOthers", "onPhone"];
const filled = (x) => typeof x === "string" && x.trim().length > 0;

/** What is wrong with one file, as a list of sentences. `c`: the component. `names`: every component's name. */
export function checkBestPractices(b, c, examples, names) {
  const wrong = [];
  const need = (x, path) => { if (!filled(x)) wrong.push(`${path} is missing or empty.`); };
  const known = (name, path) => {
    if (!names.includes(name)) wrong.push(`${path}: "${name}" isn't a component.`);
    else if (name === c.name) wrong.push(`${path}: ${name} is the component itself.`);
  };
  for (const k of Object.keys(b)) if (!KEYS.includes(k)) wrong.push(`"${k}" is a key nobody reads. The keys are ${KEYS.join(", ")}.`);
  const seen = new Set();
  for (const id of [...(b.examples ?? []).map((e) => e.id), ...(b.states ?? [])]) {
    if (!examples.some((e) => e.id === id)) wrong.push(`"${id}" isn't an example of ${c.name}.`);
    if (seen.has(id)) wrong.push(`"${id}" twice.`);
    seen.add(id);
  }
  for (const e of examples) if (!seen.has(e.id)) wrong.push(`the example "${e.id}" has no reason: add it to examples, or to states when it only shows a state.`);
  for (const e of b.examples ?? []) {
    need(e.why, `${e.id}: why`);
    need(e.not?.why, `${e.id}: not.why`);
    known(e.not?.name, `${e.id}: not`);
  }
  for (const k of ["do", "dont"]) {
    if (!b[k]?.length) wrong.push(`${k} is missing or empty.`);
    b[k]?.forEach((x, i) => need(x, `${k}[${i}]`));
  }
  need(b.withOthers?.gives, "withOthers.gives");
  if (!b.withOthers?.often?.length) wrong.push("withOthers.often is missing or empty.");
  for (const o of b.withOthers?.often ?? []) {
    known(o.name, "withOthers.often");
    need(o.for, `withOthers.often ${o.name}: for`);
  }
  if (c.surface === "canvas") need(b.onPhone, "onPhone");
  else if (b.onPhone !== undefined) wrong.push("onPhone is for canvases: a card works on a phone.");
  // A component named in the words: one that was renamed or never existed sends the builder nowhere.
  for (const [word] of JSON.stringify(b).matchAll(/\b(?:[A-Z][a-z]+){2,}\b/g)) if (!names.includes(word)) wrong.push(`"${word}" isn't a component.`);
  return wrong;
}

/** A component's `bestPractices` for components.json, and `useCases`: file → the props to pass. */
export async function readBestPractices(c, names) {
  const file = join(ROOT, "docs/best-practices", `${c.id}.json`);
  if (!existsSync(file)) throw new Error(`docs/best-practices/${c.id}.json is missing: when and why to use ${c.name}.`);
  const source = join(ROOT, "site/examples", `${c.id}.ts`);
  if (!existsSync(source)) throw new Error(`site/examples/${c.id}.ts is missing: the use cases of ${c.name}.`);
  const b = JSON.parse(readFileSync(file, "utf8"));
  const examples = await readExamples(source, c);
  const wrong = checkBestPractices(b, c, examples, names);
  if (wrong.length) throw new Error(`docs/best-practices/${c.id}.json:\n- ${wrong.join("\n- ")}`);
  const useCases = {};
  const bestPractices = {
    ...b,
    examples: b.examples.map(({ id, why, not }) => {
      const { title, when, ask, props } = examples.find((e) => e.id === id);
      const path = `docs/use-cases/${c.id}/${id}.json`;
      useCases[path] = props;
      return { id, title, ask, when, why, not, props: path };
    }),
  };
  return { bestPractices, useCases };
}
