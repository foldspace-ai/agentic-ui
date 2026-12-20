import { fileURLToPath } from "node:url";

import { CSP, CSP_NONCE } from "./csp.mjs";

export { CSP };

export default {
  // The build goes under node_modules (ignored by git and lint); it must stay inside the app to find `next`.
  distDir: "node_modules/.next-build",
  // Turbopack's root is the repo, which holds this app (the packed package is copied into its node_modules).
  turbopack: { root: fileURLToPath(new URL("../../..", import.meta.url)) },
  // A strict CSP: every page is served with it, so an inline style in the server HTML is refused.
  async headers() {
    // /theme-nonce gets the same policy plus its nonce (one header per page: two would both be enforced).
    return [
      { source: "/((?!theme-nonce).*)", headers: [{ key: "Content-Security-Policy", value: CSP }] },
      { source: "/theme-nonce", headers: [{ key: "Content-Security-Policy", value: CSP_NONCE }] },
    ];
  },
};
