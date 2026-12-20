// React's mount and unmount for the leak and performance pages. One root, like an SPA: a component is
// rendered (synchronously) and then replaced by nothing. Imports the built package, like an app.
import * as React from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import * as library from "../../../dist/react.js";

/** A component by its name ("OnboardingCanvas.Card" is the canvas's card). */
const component = (name: string) => name.split(".").reduce((x: any, key) => x[key], library) as React.ComponentType<any>;
let root: Root | undefined;

(window as unknown as { LeakReact: unknown }).LeakReact = {
  mount(el: HTMLElement, name: string, props: object) {
    root ??= createRoot(el);
    flushSync(() => root!.render(React.createElement(component(name), props)));
  },
  unmount() {
    flushSync(() => root!.render(null));
  },
  /** The host app's own React render (a card arrives in an app that has already drawn itself). */
  warm(el: HTMLElement) {
    flushSync(() => createRoot(el).render(React.createElement("p", null, "The app's own React content")));
  },
};
