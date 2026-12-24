// flow: several components in one action. The code decides the order (one `await step(...)` per card), the user sees
// one card at a time, and whoever asked gets one answer with what every step gave. To a host it is one input component:
// it mounts, it calls onSubmit once at the end, or onCancel once when the user cancels any card.
import type { BaseProps, Component, Handle, Outcome, ScreenState } from "../core/types.ts";
import { h } from "../core/dom.ts";

/** What every step's answer is kept under: `{ <step name>: <that card's result> }`. */
export type FlowResults = Record<string, unknown>;

/** What a flow takes. The look and the language go on to every step; a step's own props win. */
export interface FlowProps extends Pick<BaseProps<never>, "theme" | "locale" | "dir" | "size" | "labels"> {
  /** Once, after the last step: every step's result by its name. */
  onSubmit?(results: FlowResults): unknown;
  /** Once, when the user cancels any card. No later step is shown. */
  onCancel?(): unknown;
  /** Every step's flow events. */
  onTrack?(detail: unknown): void;
}

/** The result a component gives to onSubmit. */
type ResultOf<P> = P extends { onSubmit?: (result: infer R, ...rest: any[]) => unknown } ? R : undefined;

/**
 * Shows one card and waits for the user's answer to it. `name` is the key of its result in the flow's answer.
 * A card that only shows something (no answer to wait for) doesn't wait.
 */
export type Step = <P extends object>(name: string, component: Component<P>, props?: P) => Promise<ResultOf<P>>;

const SHARED = ["theme", "locale", "dir", "size", "labels"] as const;
const REPORTS = [{ from: "onSubmit", means: "submitted" }, { from: "onCancel", means: "cancelled" }];
/** An answer the app said didn't go through: the card stays open, and so does the step. */
const open = (out: unknown): boolean => {
  const status = (out as Outcome | null | undefined)?.status;
  return status === "failed" || status === "unknown" || status === "partial";
};

/**
 * Several components in one action, written as normal code:
 *
 *     const importContacts = flow(async (step) => {
 *       const list = await step("list", Picker, { data: lists });
 *       await step("approve", Confirm, { data: { title: `Import to ${list.labels[0]}`, summary } });
 *     });
 *     importContacts.mount(el, { onSubmit: (results) => send(results) });
 *
 * It mounts like any component, so a host that shows components shows it the same way. onSubmit is called once, at the
 * end: `{ list: {...}, approve: { confirmed: true } }`.
 * Use it when the code knows the next step. When the agent must read an answer to decide what comes next, show one
 * component per action instead.
 */
export function flow(run: (step: Step) => unknown): Component<FlowProps> {
  const def = { name: "Flow", kind: "input", reports: REPORTS, events: {}, tracks: {} };
  const mount = (el: HTMLElement, first: FlowProps): Handle<FlowProps> => {
    let props = { ...first }, over = false;
    const results: FlowResults = {}, handles: Handle<any>[] = [];
    const box = el.appendChild(h("div", { class: "aui-flow" }));
    const shared = () => Object.fromEntries(SHARED.filter((k) => props[k] !== undefined).map((k) => [k, props[k]]));
    const end = (how: "submit" | "cancel") => {
      if (over) return;
      over = true;
      if (how === "submit") props.onSubmit?.({ ...results });
      else props.onCancel?.();
    };

    const step: Step = (name, component, own = {} as never) => {
      // After Cancel the code doesn't go on: its next step never opens and never answers.
      if (over) return new Promise(() => undefined);
      if (name in results || box.querySelector(`:scope > [data-step="${CSS.escape(name)}"]`)) throw new Error(`flow: the step "${name}" is there twice. Each step needs its own name.`);
      const mine = own as { onSubmit?(r: unknown): unknown; onCancel?(): unknown; onTrack?(d: unknown): void };
      const slot = box.appendChild(h("div", { class: "aui-flow__step", "data-step": name }));
      return new Promise((resolve) => {
        const handle = component.mount(slot, {
          ...shared(), ...own,
          onTrack: (detail: unknown) => { mine.onTrack?.(detail); props.onTrack?.(detail); },
          // The step's own onSubmit runs first, as without a flow: what it returns decides whether the card is done.
          onSubmit: async (result: unknown) => {
            const out = await mine.onSubmit?.(result);
            if (!open(out) && !over) {
              results[name] = result;
              // After the card has folded to its one line, so the next opens under a settled one.
              queueMicrotask(() => resolve(result as never));
            }
            return out;
          },
          onCancel: async () => {
            const out = await mine.onCancel?.();
            queueMicrotask(() => end("cancel"));
            return out;
          },
        } as never);
        handles.push(handle);
        if (component.def.kind !== "input") resolve(undefined as never);
      });
    };

    void (async () => {
      try {
        await run(step);
        end("submit");
      } catch (error) {
        // The action can't go on, so it must not leave the agent waiting.
        console.error(error instanceof Error ? error.message : error);
        end("cancel");
      }
    })();

    return {
      get props() { return props; },
      update(next) { props = { ...props, ...next }; },
      screen: (): ScreenState => handles[handles.length - 1]?.screen() ?? ({ component: "Flow", phase: "ready", text: "" } as unknown as ScreenState),
      destroy() {
        over = true;
        for (const handle of handles) handle.destroy();
        box.remove();
      },
    };
  };
  return { name: "Flow", tag: "", def: def as never, mount };
}
