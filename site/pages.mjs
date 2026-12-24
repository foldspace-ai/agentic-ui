// The site's pages as HTML. Each gets `site` (scripts/build-site.mjs makes it) and returns a whole document. Addresses are
// relative to the page (`up` leads to the site's root), so the site works at / and under any folder.
import { blocks, esc, firstSentence, markdown, section } from "./markdown.mjs";

const MARK = `<svg viewBox="0 0 26 26" aria-hidden="true"><rect x="1" y="3" width="24" height="17" rx="5" fill="#3248f2"/><path d="M7 19v5l6-5z" fill="#3248f2"/><rect x="6" y="8" width="14" height="2.4" rx="1.2" fill="#fff"/><rect x="6" y="12.6" width="8" height="2.4" rx="1.2" fill="#fff" opacity=".75"/></svg>`;
const ICON = `data:image/svg+xml,${encodeURIComponent(MARK.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" '))}`;

/** Runs before the first paint: the mode the visitor chose, else their system's. */
const MODE = `document.documentElement.dataset.mode = (() => { try { return localStorage.getItem("mode"); } catch { return null; } })() ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");`;

const GROUPS = [
  ["Read-only cards", (c) => c.surface !== "canvas" && c.kind === "read-only"],
  ["Input cards", (c) => c.surface !== "canvas" && c.kind !== "read-only"],
  ["Canvas", (c) => c.surface === "canvas"],
];

/** A card that is a WebMCP tool. With its words, as the sign is no standard one. */
const TOOL = `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M11 20H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4M8 9h8M8 13h3"/><path d="m13.500 12.500 7.500 3-3.300 1.200-1.200 3.300z"/></svg>`;
const badge = `<span class="webmcp">${TOOL}WebMCP</span>`;

/** The header's Theme menu: the brand color of every example on every page. The first is the library's own. */
const THEMES = [["", "Default"], ["#0f766e", "Teal"], ["#c2410c", "Orange"], ["#7c3aed", "Violet"]];

/** The frame around every page. `here`: "" for the overview, "start", "choose", "agents", "webmcp", or a component's id. `docs`: the same page as Markdown. */
function shell(site, { here, title, description, up, body, wide, docs }) {
  const link = (id, href, text) => `<li><a href="${up}${href}"${id === here ? ' aria-current="page"' : ""}>${text}</a></li>`;
  const groups = GROUPS.map(([name, has]) => [name, site.components.filter(has)]).filter(([, list]) => list.length);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="icon" href="${ICON}">
<script>${MODE}</script>
<link rel="stylesheet" href="${up}site.css">${docs ? `\n<link rel="alternate" type="text/markdown" href="${up}${docs}">` : ""}
</head>
<body>
<a class="skip" href="#site-main">Skip to the page</a>
<header class="top">
<a class="logo" href="${up}">${MARK}Agentic-UI</a><span class="tag">v${esc(site.version)}${site.released ? "" : " · coming soon"}</span>
<input class="search" id="site-search" type="search" placeholder="Search components" aria-label="Search components" autocomplete="off">
<button class="plain theme" type="button" aria-label="Theme" popovertarget="site-theme"><i></i><span>Theme</span></button>
<div id="site-theme" role="group" aria-label="Theme" popover>${THEMES.map(([color, name]) => `<button type="button" data-theme="${color}" aria-pressed="${!color}"><i style="background:${color || "#3248f2"}"></i>${name}</button>`).join("")}</div>
<button class="plain" id="site-mode" type="button">Dark</button>
<a class="plain" href="${esc(site.repo)}">GitHub</a>
</header>
<div class="shell">
<nav class="side" aria-label="Pages">
<p id="nav-start">Start</p>
<ul aria-labelledby="nav-start">${link("", "", "Overview")}${link("start", "start/", "Install and use")}${link("choose", "choose/", "Which component?")}${link("agents", "agents/", "For coding agents")}${link("webmcp", "webmcp/", "WebMCP")}</ul>
${groups.map(([name, list], i) => `<div data-group><p id="nav-${i}">${esc(name)}</p>\n<ul aria-labelledby="nav-${i}">${list.map((c) => link(c.id, `components/${c.id}/`, esc(c.name))).join("")}</ul></div>`).join("\n")}
</nav>
<main id="site-main" tabindex="-1"${wide ? ' class="wide"' : ""}>
${body}
</main>
<footer class="foot"><p>Made by <a href="https://foldspace.ai">Foldspace</a>, the Product Agent for SaaS products</p></footer>
</div>
<script type="module" src="${up}site.js"></script>
</body>
</html>
`;
}

/** Next to the install commands, until the first release. */
const soon = (site) => (site.released ? "" : `<p class="soon"><b>Coming soon.</b> Version ${esc(site.version)} isn't on npm yet, so the install commands don't work yet.</p>\n`);

/** Where site.js puts the frame with the live component. `title` is the frame's name for a screen reader. */
const live = (c, e, title = `${c.name}, live: ${e.title}`) => `<div class="live" data-component="${c.id}" data-example="${e.id}" data-title="${esc(title)}"></div>`;

const COPY = `<button class="copy" type="button" aria-live="polite">Copy</button>`;
const codeBlock = (code, name) => `<div class="code" data-code><pre tabindex="0" role="region" aria-label="${esc(name)}">${esc(code)}</pre>${COPY}</div>`;

/** A component's first example on the overview, in a box that has its height before the example is there: nothing moves when it
 * loads, or grows. What doesn't fit scrolls (site.js lets the keyboard in then). */
const room = (c, title) => `<div class="room" role="group" aria-label="${esc(c.name)}, a live example">${live(c, c.examples[0], title)}</div>`;

export function overview(site) {
  const asks = site.components.find((c) => c.kind === "input") ?? site.components[0];
  return shell(site, {
    here: "", up: "./", title: "Agentic-UI: UI components for AI agents", description: site.description,
    body: `<div class="hero"><div><h1>UI components for AI agents</h1>
<p class="lead">Cards and canvases an agent shows inside a chat: numbers, records, forms, approvals, setup guides. Cards work on desktop and mobile, canvases on desktop. In React, or with one script tag.</p>
<p>Works with <a href="./webmcp/">WebMCP</a>: an agent in the user's browser, like ChatGPT, can fill in the cards that ask for something.</p>
${soon(site)}<div class="install" tabindex="0" role="region" aria-label="Install"><code>npm install ${esc(site.name)}</code></div>
<div><a class="go" href="./start/">Get started</a><a class="plain" href="#components">See the components</a></div></div>
${room(asks, `${asks.name}, live: a first look`)}</div>
<noscript><p>The components on this page are live, so they need JavaScript. Their pages have the code and the docs without it.</p></noscript>
<h2 id="components">Components</h2>
<div class="grid">${site.components.map((c) => `<div class="tile${c.surface === "canvas" ? " wide" : ""}"><h3><a href="./components/${c.id}/">${esc(c.name)}${c.webmcp ? badge : ""}<span>Open</span></a></h3>${room(c)}</div>`).join("\n")}</div>`,
  });
}

export function start(site) {
  const { name, snippets } = site.components[0];
  return shell(site, {
    here: "start", up: "../", title: "Install and use · Agentic-UI", description: `How to add ${site.name} to React, Next.js, any page with one script tag, or plain JavaScript.`,
    body: `<h1>Install and use</h1>
<p class="lead">The same component in every stack. Pick yours.</p>
${soon(site)}<h2>React and Next.js</h2>
${codeBlock(`npm install ${site.name}`, "Install")}
${codeBlock(snippets.react.code, `${name} in React`)}
<h2>Any page, with one script tag</h2>
${codeBlock(snippets.scriptTag.code, `${name} in HTML`)}
<h2>Plain JavaScript</h2>
${codeBlock(snippets.jsMount.code, `${name} in JavaScript`)}
<h2>Your app's theme</h2>
<p>Set it once and every component follows, in light and dark. To change one component, give it its own <code>theme</code>.</p>
${codeBlock(site.theme, "The theme in JavaScript")}
<p>Your app has a theme already? Use it: ${[["shadcn/ui and Tailwind CSS", "shadcn-tailwind"], ["MUI", "mui"], ["your own CSS variables", "css-variables"]].map(([title, file]) => `<a href="${site.repo}/blob/main/docs/themes/${file}.md">${title}</a>`).join(", ")}.</p>`,
  });
}

/** How a coding agent (Claude Code, Cursor, Codex) gets the guide that is in the package. */
export function agents(site) {
  const dir = `node_modules/${site.name}/`, file = (f, text) => `<li><a href="../${f}"><code>${f}</code></a> ${text}</li>`;
  return shell(site, {
    here: "agents", up: "../", title: "For coding agents · Agentic-UI", description: "One line for your project's AGENTS.md or CLAUDE.md, and your coding agent builds with Agentic-UI from the guide in the package.",
    body: `<h1>For coding agents</h1>
<p class="lead">Claude Code, Cursor, Codex and others can build with Agentic-UI from the guide in the package. They don't look for it by themselves, so tell them where it is.</p>
${soon(site)}<h2>1. Add this to your project</h2>
<p>In <code>AGENTS.md</code> or <code>CLAUDE.md</code>:</p>
${codeBlock(`For chat UI (cards, forms, approvals, canvases) use ${site.name}.\nRead ${dir}AGENTS.md first,\nthen the page of each component you use in ${dir}docs/.`, "The line for your project")}
<h2>2. Ask for what you need</h2>
${codeBlock("Show the open deals as a list in our chat, and ask before the agent closes one.", "An example of what to ask")}
<h2>Not installed yet?</h2>
<p>Give your agent the address of <a href="../llms.txt"><code>llms.txt</code></a>. It is a short index with a link to every page.</p>
<h2>What is in the guide</h2>
<ul class="toollist">${file("AGENTS.md", "The guide: which component to use, imports, common mistakes, connecting it to your agent, theme, tests.")}
<li>A page per component: its data, props, events, labels and code. For example <a href="../${site.components[0].docs}"><code>${site.components[0].docs}</code></a>.</li>
${file("components.json", "The same as JSON, with JSON Schemas.")}
${file("llms-full.txt", "Everything in one long file.")}</ul>
<p>The files in the package are for the version you installed. The ones here are for version ${esc(site.version)}.</p>`,
  });
}

/** Which component for which request, and why: the package's docs/best-practices.md, with links and what to choose first. */
export function choose(site) {
  const part = (name) => section(site.guide, name), up = (href) => `../components/${href}`;
  const intro = site.guide.split("\n## ")[0].split("\n").slice(1).join("\n");
  return shell(site, {
    here: "choose", up: "../", title: "Which component? · Agentic-UI", description: "Every use case: what the user says, which component to use, why, and why not the closest other one.", wide: true, docs: "docs/best-practices.md",
    body: `<h1>Which component?</h1>
<p class="lead">What the user says, the component to use, and why. Read it all before you choose: people say "who owes us money", not "table".</p>
${blocks(intro.trim().split(/\n{2,}/).slice(1).join("\n\n"))}
<h2 id="actions">One action or several</h2>
${blocks(part("One action or several"), "One action or several")}
${GROUPS.map(([name, has]) => [name, site.components.filter(has)]).filter(([, list]) => list.length).map(([name, list]) => `<h2>${esc(name)}</h2>
<div class="scroll cases" role="region" aria-label="${esc(name)}" tabindex="0"><table><thead><tr><th scope="col">The user says</th><th scope="col">Use</th><th scope="col">Why</th><th scope="col">Not</th></tr></thead><tbody>
${list.flatMap((c) => c.bestPractices.examples.map((e) => `<tr><td>“${esc(e.ask)}”</td><td><a href="${up(`${c.id}/#${e.id}`)}">${c.name}</a></td><td>${esc(e.why)}</td><td><b>${esc(e.not.name)}</b>: ${esc(e.not.why)}</td></tr>`)).join("\n")}
</tbody></table></div>`).join("\n")}
<h2>Look-alikes, told apart</h2>
${blocks(part("Look-alikes, told apart"))}`,
  });
}

/** What a card does as a WebMCP tool, and which ones are. The same facts as docs/sections/webmcp.md. */
export function webmcp(site) {
  const tools = site.components.filter((c) => c.webmcp), form = tools.find((c) => c.name === "FormApproval") ?? tools[0];
  const usage = (extra) => `${form.name}.mount(element, {\n  data: { title: "New deal", fields: [{ id: "amount", label: "Amount", type: "number" }] },\n${extra}});`;
  return shell(site, {
    here: "webmcp", up: "../", title: "WebMCP · Agentic-UI", description: "The cards that ask the user for something are WebMCP tools: the user's own agent can fill them in, then the user checks and sends them.",
    body: `<h1>WebMCP</h1>
<p class="lead">The cards that ask for something are also tools for the agent in the user's browser. It fills the card in. Then the user checks it and presses the button, or you let the agent send it.</p>
<h2>What the user sees</h2>
<ol class="steps"><li>A "New deal" card is on the page. The browser lists it as a tool, with each field's name, type and choices.</li>
<li>The user tells their agent: "Make it $52,000, closing at the end of the year." The card shows the new values, with an outline around it.</li>
<li>The user changes what they want and presses <b>Create deal</b>. The agent waits for that.</li>
<li>Your <code>onSubmit</code> runs as always, and the agent hears how it ended: done, cancelled, or what went wrong.</li></ol>
<h2>The components that are tools</h2>
<ul class="toollist">${tools.map((c) => `<li><a href="../components/${c.id}/">${esc(c.name)}</a> ${esc(firstSentence(c.whenToUse))}</li>`).join("\n")}</ul>
<p>The other components have no form an agent could fill in.</p>
<h2>What you do</h2>
<p>Nothing: it is on. In a browser without WebMCP nothing is added to your page. You can give a tool your own name and words, let the agent send the card too, or turn it off.</p>
${codeBlock(usage('  webmcp: { name: "create_deal", description: "Creates a deal in the sales pipeline." },\n'), "Your own name and words")}
${codeBlock(usage("  webmcp: { submit: true },\n"), "The agent sends it too, for one card")}
${codeBlock('<body data-aui-webmcp="submit">', "The agent sends it too, on the whole page")}
<p>With something missing nothing is sent, and the agent is told what. <b>Confirm</b> always waits for the user.</p>
${codeBlock(usage("  webmcp: false,\n"), "Off for one card")}
${codeBlock('<body data-aui-webmcp="off">', "Off for the whole page")}
<h2>What the agent never gets</h2>
<p>A field marked <code>sensitive</code>, a file, and the word a user types to confirm a deletion.</p>
<h2>Where it works today</h2>
<p>In the browser of the ChatGPT desktop app, where it is called <a href="https://learn.chatgpt.com/docs/webmcp">site tools</a>. WebMCP is a proposed web standard and can still change. Chrome has it as a trial since version 149: <a href="https://developer.chrome.com/docs/ai/webmcp">how to join it, or turn it on for yourself</a>.</p>`,
  });
}

/** The bar above a component's examples: where all of them are, and in which state. Each group starts at its first choice.
 * A canvas is for desktop, so it has no Phone view. */
const tools = (c) => {
  const seg = (name, key, options) => `<span class="seg" role="group" aria-label="${name}">${options.map(([value, label]) => `<button type="button" data-set="${key}" data-value="${value}" aria-pressed="${value === options[0][0]}">${label}</button>`).join("")}</span>`;
  return `<div class="tools" role="group" aria-label="How the examples look">${[
    seg("View", "at", [["agent", "In agent"], ...(c.surface === "canvas" ? [] : [["phone", "Phone"]]), ["component", "Component"]]),
    `<label class="width" hidden>Width<input type="range" min="320" max="1000" value="1000"><output>Full</output></label>`,
    seg("State", "state", [["ready", "Ready"], ["loading", "Loading"], ["empty", "Empty"], ["error", "Error"]]),
  ].join("")}</div>`;
};

const icon = (d) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const X = icon('<path d="M18 6 6 18M6 6l12 12"/>');
const WHOLE = icon('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>');
const HEAD = icon('<path d="M7 7H6a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-1M20.4 6.600a2.100 2.100 0 0 0-3-3L9 12v3h3z"/>') + icon('<path d="M3 12a9 9 0 1 0 3-6.700L3 8M3 3v5h5M12 7v5l3 2"/>');
const ACTS = icon('<path d="M7 11v9H4v-9zM7 11l4-8a3 3 0 0 1 3 3v3h5a2 2 0 0 1 2 2.300l-1.200 7A2 2 0 0 1 17.800 20H7"/>') + icon('<path d="M17 13V4h3v9zM17 13l-4 8a3 3 0 0 1-3-3v-3H5a2 2 0 0 1-2-2.300l1.200-7A2 2 0 0 1 6.200 4H17"/>') + icon('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>');
const SEND = `<i>${icon('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>')}</i><i>${icon('<path d="m4 4 17 8-17 8 3-8zM7 12h14"/>')}</i>`;

/**
 * Where an example is drawn: in a plain agent panel at a real size, after the user's question and the agent's answer. A canvas
 * opens beside it, and the chat keeps a small box, which opens it again: the canvas's own .Card (a second frame), or one the page
 * draws for a canvas that has none. An app can do without it, and the page says so. site.js moves the component between the two, and
 * the stage's data-at says which view it is; alone ("component"), the panel around it is not shown. In the agent, the panel's
 * edge can be dragged (.grip; the one towards a canvas), and the agent can be over the whole window.
 */
function stage(c, e) {
  const canvas = c.surface === "canvas", data = e.props.data, title = esc(data.canvasTitle ?? data.title ?? data.name ?? e.title);
  const slot = (has) => `<div class="slot">${has ? live(c, e) : ""}</div>`;
  return `<div class="stage" data-at="agent"><div class="duo open">
${canvas ? `<div class="panel" id="${e.id}-canvas" role="region" aria-label="${title}, beside the chat"><header><b>${title}</b><button type="button" data-canvas="whole" aria-label="Full screen" aria-pressed="false">${WHOLE}</button><button type="button" data-canvas="close" aria-label="Close">${X}</button></header>${slot(true)}</div>\n` : ""}<div class="agent"><div class="head"><span aria-hidden="true">${HEAD}</span><button type="button" data-full aria-label="Agent in full screen" title="Full screen" aria-pressed="false">${WHOLE}</button><span aria-hidden="true">${X}</span></div>
<div class="talk" tabindex="0" role="region" aria-label="The chat: ${esc(e.title)}"><p class="ask">${esc(e.ask)}</p><p class="say">${esc(e.say)}</p>
${canvas ? `<div class="small"${c.opens ? ` data-component="${c.id}" data-example="${e.id}" data-title="The card of ${title}"` : ""}><p class="optional">Optional: a box in the chat for the canvas</p>${c.opens ? "" : `<div class="mini"><p><b>${title}</b><small>Open beside the chat</small></p><button type="button" data-canvas="open" data-title="${title}" aria-label="Opened ${title}" aria-disabled="true">Opened</button></div>`}</div>\n` : ""}${slot(!canvas)}
<div class="acts" aria-hidden="true">${ACTS}</div></div>
<div class="box" aria-hidden="true">Ask me anything<div>${SEND}</div></div><p class="by">AI can make mistakes. Check important information.</p>
<div class="grip" role="separator" tabindex="0" aria-orientation="vertical" aria-label="Width of the agent" aria-valuemin="360" aria-valuemax="460" aria-valuenow="460" aria-valuetext="460 px"><output aria-hidden="true" hidden>460 px</output></div></div>
</div></div>`;
}

function example(site, c, e) {
  const why = c.bestPractices.examples.find((x) => x.id === e.id);
  const codes = [["react", "React", e.snippets.react.code], ["html", "HTML, Vue", e.snippets.scriptTag.code], ["js", "JavaScript", e.snippets.jsMount.code], ["data", "What the agent sends", e.json]];
  return `<section class="example" id="${e.id}" aria-labelledby="${e.id}-title">
<h2 id="${e.id}-title">${esc(e.title)}</h2>
<p>${esc(e.when)}</p>
${why ? `<dl class="why"><div><dt>Why ${esc(c.name)}</dt><dd>${esc(why.why)}</dd></div><div><dt>Why not ${linked(site, c, why.not.name)}</dt><dd>${esc(why.not.why)}</dd></div></dl>\n` : ""}<div class="demo" data-code>
${stage(c, e)}
<p class="knows" hidden><b>What your agent knows</b> <span></span></p>
<div class="got"${e.tryIt ? "" : " hidden"}><p aria-live="polite" data-try="${esc(e.tryIt ?? "")}">${esc(e.tryIt ?? "")}</p><pre hidden tabindex="0" role="region" aria-label="What your app gets"></pre></div>
<div class="tabs"><div role="tablist" aria-label="Code: ${esc(e.title)}">${codes.map(([k, label], i) => `<button role="tab" type="button" id="${e.id}-tab-${k}" aria-controls="${e.id}-code-${k}" aria-selected="${i === 0}"${i ? ' tabindex="-1"' : ""}>${label}</button>`).join("")}</div>${COPY}</div>
${codes.map(([k, , code], i) => `<pre role="tabpanel" id="${e.id}-code-${k}" aria-labelledby="${e.id}-tab-${k}" tabindex="0"${i ? " hidden" : ""}>${esc(code)}</pre>`).join("\n")}
</div>
</section>`;
}

/** Component names in a text, as links to their pages (the ones this version has). */
const linked = (site, c, text) => esc(text).replace(/\b[A-Z]\w+/g, (word) => {
  const other = site.components.find((x) => x.name === word);
  return other && other !== c ? `<a href="../${other.id}/">${word}</a>` : word;
});

/** How to use it well, and what it gives the next component. */
function practices(site, c) {
  const { do: dos, dont, withOthers, onPhone } = c.bestPractices, list = (items) => `<ul>${items.map((x) => `<li>${linked(site, c, x)}</li>`).join("")}</ul>`;
  return `<h2 id="best-practices">Best practices</h2>
<div class="when"><div><h3>Do</h3>${list(dos)}</div><div><h3>Don't</h3>${list(dont)}</div></div>
${onPhone ? `<p><b>On a phone:</b> ${linked(site, c, onPhone)}</p>\n` : ""}<h3>With other components</h3>
<p>It can be one part of a flow. Which flow is your decision: <a href="../../choose/#actions">one action or several</a>.</p>
<p><b>It gives back:</b> ${linked(site, c, withOthers.gives)}</p>
<p><b>Often with:</b></p>
<div class="often">${list(withOthers.often.map((o) => `${o.name}, ${o.for}`))}</div>`;
}

export function component(site, c) {
  const part = (name) => `<h2>${name}</h2>\n${markdown(section(c.md, name), `${c.name}: ${name}`)}`;
  return shell(site, {
    here: c.id, up: "../../", title: `${c.name} · Agentic-UI`, description: firstSentence(c.whenToUse), wide: c.surface === "canvas", docs: c.docs,
    body: `<h1>${esc(c.name)}</h1>
<p class="lead">${esc(firstSentence(c.whenToUse))}</p>
${c.webmcp ? `<p class="tool"><a href="../../webmcp/">${badge}</a> ${c.name === "Confirm" ? "The user's own agent can ask this. The user answers." : "The user's own agent can fill this card in. The user presses the button, unless you let the agent."}</p>\n` : ""}${tools(c)}
<noscript><p>The examples are live, so they need JavaScript. Their code is under each one.</p></noscript>
${c.examples.map((e) => example(site, c, e)).join("\n")}
<div class="when"><div><h2>Use it when</h2><p>${linked(site, c, c.whenToUse)}</p></div><div><h2>Use something else when</h2><p>${linked(site, c, c.whenNotToUse)}</p></div></div>
${practices(site, c)}
${["Data", "Props", "Events", "Parts and classes", "Labels"].map(part).join("\n")}`,
  });
}
