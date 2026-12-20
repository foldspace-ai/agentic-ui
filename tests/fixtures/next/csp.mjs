// The fixture's style policies. Every page: stylesheets from this origin only, no inline styles (no 'unsafe-inline').
// /theme-nonce also allows <style> elements carrying NONCE. A real app makes a fresh nonce per request (in middleware)
// and passes it down; a fixed one is enough to show the browser accepts ThemeProvider's <style nonce>.
export const CSP = "style-src 'self'";
export const NONCE = "fixture-nonce-4f8b2c";
export const CSP_NONCE = `style-src 'self' 'nonce-${NONCE}'`;
