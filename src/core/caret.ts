// Text that changes under the user: the caret stays at the words it was at.
import { focusIn, focusOn } from "./focus.ts";

/** Where a selection start..end in `old` lands in `next`: what the two texts have in common at each end holds it. */
export function shift(old: string, next: string, start: number, end: number): [number, number] {
  const shorter = Math.min(old.length, next.length);
  let head = 0, tail = 0;
  while (head < shorter && old[head] === next[head]) head++;
  while (tail < shorter - head && old[old.length - 1 - tail] === next[next.length - 1 - tail]) tail++;
  const at = (c: number) => (head && c <= head ? c : c >= old.length - tail ? next.length - (old.length - c) : next.length - tail);
  return [at(start), at(end)];
}

/** Writes a text field's value; when the user is in it, their caret or selection stays at the same words. */
export function setFieldValue(el: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  if (el.value === value) return;
  if (!focusIn(el)) {
    el.value = value;
    return;
  }
  const [start, end] = shift(el.value, value, el.selectionStart ?? 0, el.selectionEnd ?? 0);
  const direction = el.selectionDirection ?? undefined;
  el.value = value;
  el.setSelectionRange(start, end, direction);
}

/**
 * Call it before a redraw; what it returns puts the user back after it: in the same field (`find` names the one that stands
 * for a field drawn anew), with the caret or selection at the same words.
 */
export function holdCaret(root: HTMLElement, find: (was: HTMLElement) => HTMLElement | null | undefined): () => void {
  const was = focusIn(root) as HTMLInputElement | null;
  if (!was) return () => {};
  const { value, selectionStart: start, selectionEnd: end, selectionDirection } = was;
  return () => {
    const now = (root.contains(was) ? was : find(was)) as HTMLInputElement | null | undefined;
    if (!now) return;
    if (focusIn(root) !== now) focusOn(now);
    if (start == null || end == null || now.selectionStart == null) return;
    const [from, to] = shift(value, now.value, start, end);
    if (now.selectionStart !== from || now.selectionEnd !== to) now.setSelectionRange(from, to, selectionDirection ?? undefined);
  };
}
