// The globals an old host page leaves behind, set before the library loads.
window.log = { defineCalls: 0, definedTags: [], errors: [], violations: [] };
addEventListener("error", (e) => window.log.errors.push(String(e.error?.message ?? e.message)));
document.addEventListener("securitypolicyviolation", (e) => window.log.violations.push(`${e.violatedDirective} ${e.blockedURI} ${e.sample}`));

// An AMD loader (RequireJS style): a UMD bundle that sees define.amd registers itself and skips its global.
window.define = function () { window.log.defineCalls++; };
window.define.amd = { jQuery: true };
window.require = function () {};

// Prototype patches from old libraries: enumerable, so for…in and `in` checks see them.
Array.prototype.remove = function (x) { const i = this.indexOf(x); if (i >= 0) this.splice(i, 1); return this; };
Array.prototype.each = function (fn) { this.forEach(fn); return this; };
Array.prototype.contains = function (x) { return this.indexOf(x) >= 0; };
Object.prototype.extend = function (o) { for (const k in o) this[k] = o[k]; return this; };
Object.prototype.clone = function () { return { ...this }; };

// A wrapper over customElements.define (polyfills and frameworks install these).
const originalDefine = customElements.define.bind(customElements);
customElements.define = function (name, ctor, options) {
  window.log.definedTags.push(name);
  return originalDefine(name, ctor, options);
};

// The test's check that the page really enforces its policies, run from a click (code the DevTools protocol runs is
// not held to the page's CSP): an HTML string into innerHTML (refused where the browser has Trusted Types) and eval.
window.probePolicies = () => {
  const out = { tt: "trustedTypes" in window, html: false, evaluated: false };
  try { document.createElement("div").innerHTML = "<b>x</b>"; out.html = true; } catch { /* refused */ }
  try { (0, eval)("1"); out.evaluated = true; } catch { /* refused */ }
  window.enforced = out;
};
document.addEventListener("DOMContentLoaded", () => document.getElementById("probe").addEventListener("click", window.probePolicies));
