// Size budgets (npm run size). The npm entries are measured the way an app's production build sees them:
// process.env.NODE_ENV = "production", so the development checks are dropped. One entry keeps them, for comparison.
// The all-components entries (./elements, CDN, CSS) are informative totals; the per-component budgets are the ones that matter.
// Flow events (ctx.track, aui-track, onTrack, redact, values with the password / sensitive rules) cost every component about
// 0.85–1.1 kB brotli, and the values filter (secret fields remembered across draws, nested values, autocomplete and
// data-sensitive) another 0.15–0.35 kB. Component budgets are the measured size plus about 3%.
// The names of the controls for tests (data-fs-control, data-fs-kind) and what startTesting() reads cost another 0.4–0.6 kB.
// Pages in a chat (five rows, the arrows, the kept height) and a card that never gets shorter while the user works in it cost
// the cards with a long list or a form another 0.15–0.9 kB (FileUpload also reads a dropped folder). A canvas that sends
// an answer lists what failed in pages too (TableCanvas, 0.8 kB); the others gained under 0.1 kB, for a card that loads again
// and keeps its height.
// Search in DataTable cost it 0.9 kB, search and undo in TableCanvas 1.7 kB, the readout beside a donut's slice and one series at a
// time 0.9 kB in Chart (0.5 kB in ReportCanvas), the menu beside the selected words 0.8 kB in ArticleCanvas.
// No component carries its CSS: only ./inline and the CDN script (injectStyles) hold the stylesheet text.
// Button pulls the Icon set (an icon is chosen by name at run time).
const mode = (env) => (config) => ({ ...config, define: { ...config.define, "process.env.NODE_ENV": JSON.stringify(env) } });
const app = (entry) => ({ ...entry, modifyEsbuildConfig: mode("production") });
const dev = (entry) => ({ ...entry, modifyEsbuildConfig: mode("development") });

export default [
  app({ name: "KpiTiles from \".\" (production)", path: "dist/index.js", import: "{ KpiTiles }", limit: "15.3 kB" }),
  dev({ name: "KpiTiles from \".\" (development, with the checks)", path: "dist/index.js", import: "{ KpiTiles }", limit: "16.6 kB" }),
  app({ name: "flow from \".\" (production, without the components it shows)", path: "dist/index.js", import: "{ flow }", limit: "1.9 kB" }),
  app({ name: "Confirm from \".\" (production)", path: "dist/index.js", import: "{ Confirm }", limit: "22.2 kB" }),
  app({ name: "OnboardingCanvas from \".\" (production, the canvas and its card)", path: "dist/index.js", import: "{ OnboardingCanvas }", limit: "17.5 kB" }),
  app({ name: "EntityCard from \".\" (production)", path: "dist/index.js", import: "{ EntityCard }", limit: "15.6 kB" }),
  app({ name: "RecordsList from \".\" (production)", path: "dist/index.js", import: "{ RecordsList }", limit: "16.1 kB" }),
  app({ name: "DataTable from \".\" (production)", path: "dist/index.js", import: "{ DataTable }", limit: "18.7 kB" }),
  app({ name: "Timeline from \".\" (production)", path: "dist/index.js", import: "{ Timeline }", limit: "17.8 kB" }),
  app({ name: "JobProgress from \".\" (production)", path: "dist/index.js", import: "{ JobProgress }", limit: "20.3 kB" }),
  app({ name: "Chart from \".\" (production)", path: "dist/index.js", import: "{ Chart }", limit: "22.3 kB" }),
  app({ name: "FormApproval from \".\" (production)", path: "dist/index.js", import: "{ FormApproval }", limit: "32.9 kB" }),
  app({ name: "Wizard from \".\" (production)", path: "dist/index.js", import: "{ Wizard }", limit: "35.1 kB" }),
  app({ name: "FormCanvas from \".\" (production, the canvas and its card)", path: "dist/index.js", import: "{ FormCanvas }", limit: "34.3 kB" }),
  app({ name: "CustomCanvas from \".\" (production, the canvas and its card)", path: "dist/index.js", import: "{ CustomCanvas }", limit: "20.3 kB" }),
  app({ name: "ReportCanvas from \".\" (production, the canvas and its card)", path: "dist/index.js", import: "{ ReportCanvas }", limit: "26.6 kB" }),
  app({ name: "CodeCanvas from \".\" (production, the canvas and its card)", path: "dist/index.js", import: "{ CodeCanvas }", limit: "23.7 kB" }),
  app({ name: "Comparison from \".\" (production)", path: "dist/index.js", import: "{ Comparison }", limit: "21.2 kB" }),
  app({ name: "AskUserQuestion from \".\" (production)", path: "dist/index.js", import: "{ AskUserQuestion }", limit: "23 kB" }),
  app({ name: "Picker from \".\" (production)", path: "dist/index.js", import: "{ Picker }", limit: "24.7 kB" }),
  app({ name: "Checklist from \".\" (production)", path: "dist/index.js", import: "{ Checklist }", limit: "24.5 kB" }),
  app({ name: "FileUpload from \".\" (production)", path: "dist/index.js", import: "{ FileUpload }", limit: "23.8 kB" }),
  app({ name: "TableCanvas from \".\" (production, the canvas and its card)", path: "dist/index.js", import: "{ TableCanvas }", limit: "30.3 kB" }),
  app({ name: "ArticleCanvas from \".\" (production, the canvas and its card)", path: "dist/index.js", import: "{ ArticleCanvas }", limit: "33.3 kB" }),
  app({ name: "Button alone", path: "dist/index.js", import: "{ Button }", limit: "3.2 kB" }),
  app({ name: "SearchField alone", path: "dist/index.js", import: "{ SearchField }", limit: "3.9 kB" }),
  app({ name: "Combobox alone", path: "dist/index.js", import: "{ Combobox }", limit: "6.5 kB" }),
  app({ name: "DateRange alone", path: "dist/index.js", import: "{ DateRange }", limit: "3.5 kB" }),
  app({ name: "Tabs alone", path: "dist/index.js", import: "{ Tabs }", limit: "3.3 kB" }),
  app({ name: "Pager alone", path: "dist/index.js", import: "{ Pager }", limit: "5 kB" }),
  app({ name: "BeforeAfter alone", path: "dist/index.js", import: "{ BeforeAfter }", limit: "4.4 kB" }),
  app({ name: "FileDrop alone", path: "dist/index.js", import: "{ FileDrop }", limit: "5.8 kB" }),
  app({ name: "DownloadButton alone", path: "dist/index.js", import: "{ DownloadButton }", limit: "4.7 kB" }),
  app({ name: "Receipt alone", path: "dist/index.js", import: "{ Receipt }", limit: "3.5 kB" }),
  app({ name: "applyTheme alone", path: "dist/index.js", import: "{ applyTheme }", limit: "2.4 kB" }),
  app({ name: "validate (every schema)", path: "dist/index.js", import: "{ validate }", limit: "5.3 kB" }),
  app({ name: "./elements (every tag)", path: "dist/elements.js", limit: "137.5 kB" }),
  // Like an app's bundle for a sandboxed frame: the component plus the whole stylesheet as text. Gzip, like the CDN entries.
  app({ name: "./inline KpiTiles (production, gzip, with the stylesheet)", brotli: false, gzip: true, path: "dist/inline.js", import: "{ KpiTiles }", limit: "52.4 kB" }),
  // The opt-in reporter (./reporter): never in another entry (tests/unit/bundle.test.ts).
  app({ name: "./reporter (createReporter)", path: "dist/reporter.js", import: "{ createReporter }", limit: "1 kB" }),
  app({ name: "./react KpiTiles", path: "dist/react.js", import: "{ KpiTiles }", ignore: ["react"], limit: "17.9 kB" }),
  { name: "CDN agentic-ui.mjs (gzip)", path: "dist/cdn/agentic-ui.mjs", brotli: false, gzip: true, limit: "181 kB" },
  { name: "CDN agentic-ui.js (gzip, with the CSS for injectStyles)", path: "dist/cdn/agentic-ui.js", brotli: false, gzip: true, limit: "218 kB" },
  // Informative total: every component and the stylesheet in the one file a sandboxed frame loads, cached once per page.
  { name: "CDN agentic-ui-inline.mjs (gzip, informative total: every component + the stylesheet)", path: "dist/cdn/agentic-ui-inline.mjs", brotli: false, gzip: true, limit: "210.5 kB" },
  { name: "agentic-ui.css (gzip)", path: "dist/agentic-ui.css", brotli: false, gzip: true, limit: "34.5 kB" },
];
