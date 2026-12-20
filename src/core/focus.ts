// Moving the focus for the user, only where it already was. It is never taken from another part of the page, nor from
// the page around a frame: document.activeElement still names a frame's button after the user has left the frame.

const here = () => self === top || document.hasFocus();

/** What has the user's focus in this element, or the element itself. */
export const focusIn = (root: HTMLElement): HTMLElement | null => {
  // The server draws without a page: there is no root node there.
  const el = ((root.getRootNode?.() as Document | ShadowRoot | undefined)?.activeElement ?? null) as HTMLElement | null;
  return root.contains(el) && here() ? el : null;
};
/** What had it is gone or turned off, and the user hasn't moved it elsewhere since. */
export const unfocused = () => here() && document.activeElement === document.body;
export const focusOn = (el: HTMLElement | null | undefined) => el?.focus({ preventScroll: true });
