// The theme the design was measured with: a host app's own colors, not the library's defaults. Set as the
// --aui-* variables (a page's CSS can set them), because the dark colors here are exact: a Theme's colors are the light
// ones, and applyTheme works the dark ones out from them.
const light = {
  primary: "#3248f2", "on-primary": "#ffffff", text: "#121926", "text-2": "#697586",
  bg: "transparent", paper: "#ffffff", divider: "#e3e8ef", border: "#e3e8ef",
  error: "#d32f2f", success: "#2e7d32", warning: "#ed6c02",
  font: "Inter, sans-serif", "font-size": "14px", radius: "6px",
};

export const THEMES = {
  light,
  dark: {
    ...light, primary: "#90caf9", "on-primary": "#0b1020", text: "#f1f3f7", "text-2": "#a8b0bd",
    paper: "#1d2129", divider: "#343a46", border: "#343a46",
  },
};
