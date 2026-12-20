// A stand-in for jQuery on the host page (written for this fixture, not jQuery's code): the $ and jQuery
// globals, $.fn, and the document-level delegated listeners jQuery adds for .on().
(function () {
  function jQuery(selector) { return new jQuery.fn.init(selector); }
  jQuery.fn = jQuery.prototype = {
    jquery: "1.12.4-standin",
    init(selector) { this.nodes = typeof selector === "string" ? [...document.querySelectorAll(selector)] : [selector]; return this; },
    on(type, fn) { this.nodes.forEach((n) => n.addEventListener(type, fn)); return this; },
  };
  jQuery.fn.init.prototype = jQuery.fn;
  jQuery.event = { special: {} };
  for (const type of ["click", "keydown", "focusin", "input", "change"]) document.addEventListener(type, () => { jQuery.lastEvent = type; }, true);
  window.jQuery = window.$ = jQuery;
})();
