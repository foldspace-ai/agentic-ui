// A form's field of type "file" (internal: FormApproval, Wizard and FormCanvas): FileDrop under the field's name, and the
// uploads behind it. Its value is a text like every other field's (encodeFiles): the references of the files that are uploaded.
// A file that is on its way, or whose upload failed, makes the field "bad", so the form waits for it.
import { controlName } from "../core/control.ts";
import { focusIn, focusOn } from "../core/focus.ts";
import type { RenderContext } from "../core/types.ts";
import { FILE_DROP_LABELS, FileDrop } from "./FileDrop.ts";
import { controlOf, encodeFiles, errorLine, fieldBox, filesIn, type Answers, type Field, type FieldDrawing } from "./form-fields.ts";
import { createUploads, uploadHint, uploadRows, type OnUpload, type Uploads, type UploadRules } from "./upload.ts";

interface Held {
  up: Uploads;
  /** The field as it was last drawn. */
  field: Field;
  /** The value these uploads stand for: another one is the app's, and starts again from its files. */
  value: string;
  /** The last thing dropped was a folder. */
  folder: boolean;
}
/** The uploads of a form, by field id. */
export type HeldFiles = Map<string, Held>;
/** A form that can have files. */
interface FilesView extends Answers { files: HeldFiles; ctx: RenderContext<any, any, any> }

const rules = ({ raw }: Field): UploadRules => {
  const n = (x: unknown) => (typeof x === "number" && x > 0 ? x : undefined);
  return { accept: typeof raw.accept === "string" ? raw.accept : undefined, maxSize: n(raw.maxSize), maxFiles: n(raw.maxFiles) };
};

/** The uploads of a field. changed: the user's files, or how far one is, are different. */
function uploadsOf(v: FilesView, field: Field, changed: () => void): Held {
  const value = v.values[field.id] as string, known = v.files.get(field.id);
  if (known?.value === value) return Object.assign(known, { field });
  known?.up.stop();
  const made: Held = {
    field, value, folder: false,
    up: createUploads(() => ({ ...rules(made.field), field: made.field.id, onUpload: v.ctx.props.onUpload as OnUpload | undefined }), () => {
      const { up } = made;
      v.values[field.id] = made.value = encodeFiles(up.files());
      if (up.busy() || up.items().some((x) => x.problem === "failed")) v.bad.add(field.id);
      else v.bad.delete(field.id);
      changed();
    }, filesIn(value)),
  };
  v.files.set(field.id, made);
  return made;
}

/** A file of the field is on its way (not: its upload failed). */
export const uploading = (v: Pick<FilesView, "files">, id: string): boolean => !!v.files.get(id)?.up.busy();

/** Stops what is on its way. gone: the form is, so nothing more is reported. */
export function stopFiles(v: Pick<FilesView, "files">, gone?: boolean): void {
  for (const { up } of v.files.values()) if (gone) up.stop(); else if (up.busy()) up.cancelAll();
  if (gone) v.files.clear();
}

/** "type" → "fileType": a part's word among the component's labels. */
const name = (key: string) => `file${key[0]!.toUpperCase()}${key.slice(1)}`;

/** The field. changed: as in uploadsOf; the rest as for formField. */
export function fileField(v: FilesView, f: Field, d: Omit<FieldDrawing, "value" | "first" | "label" | "pick" | "on" | "mono">, changed: () => void): HTMLElement {
  const held = uploadsOf(v, f, changed), { up } = held, { locale, label } = v.ctx, rule = rules(f);
  const word = (key: string, values?: unknown) => label(name(key), values);
  const own = d.told ? null : d.error;
  return fieldBox(f, d, FileDrop({
    control: controlName("field", f.id),
    label: f.label, hint: uploadHint(rule, word, locale), accept: rule.accept, multiple: rule.maxFiles !== 1, files: uploadRows(up, rule, word, locale),
    full: up.full(), disabled: d.disabled, locale, error: own ?? (held.folder ? word("folder") : undefined),
    labels: Object.fromEntries(Object.keys(FILE_DROP_LABELS).map((key) => [key, (values: unknown) => word(key, values)])),
    onFiles: (files, { folders }) => {
      held.folder = folders > 0;
      up.add(files);
    },
    onRemove: d.disabled ? undefined : (id) => {
      const { root } = v.ctx, had = !!focusIn(root);
      up.remove(id);
      if (had && !focusIn(root)) focusOn(controlOf(root, f.id)); // its button went with the row
    },
    onRetry: d.disabled ? undefined : (id) => up.retry(id),
  }), d.told ? errorLine(d, `${d.id}-error`) : null);
}
