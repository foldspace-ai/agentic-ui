// Development mode for the warnings; every test starts with a clean document.
import { afterEach } from "vitest";
process.env.NODE_ENV = "development";
afterEach(() => {
  if (typeof document === "undefined") return; // node-environment files
  document.body.replaceChildren();
  document.documentElement.removeAttribute("dir");
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("style");
  document.documentElement.removeAttribute("data-aui-mode");
});
