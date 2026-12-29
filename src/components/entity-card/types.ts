import type { BaseProps, IconName, LabelValue, NumberFormat } from "../../core/types.ts";
import type { STATE_LABELS } from "../../core/state.ts";
import type { Tone } from "../../primitives/Badge.ts";
import type { entityLabels, entityParts } from "./labels.ts";

/** One key field of the record. */
export interface EntityField {
  /** What it is, e.g. "ARR". A field without a label is skipped. */
  label: string;
  /** The number (formatted with `format` in the reader's locale), or text shown as given. */
  value: string | number;
  /** How a number value shows. */
  format?: NumberFormat;
  /** A small icon before the label. */
  icon?: IconName;
  /** A short note after the value, e.g. "in 108 days". */
  hint?: string;
  /**
   * Makes the value a link: a page in your app, a site, mailto: or tel:. Unsafe URLs (javascript:, …) are dropped.
   * @format safe-url
   */
  href?: string;
  /**
   * 0 to 100: a thin bar under the value (seats used, a health score).
   * @minimum 0
   * @maximum 100
   */
  meter?: number;
  /** The bar's color. Default: primary. */
  tone?: Tone;
  /** The whole row of the two-column grid. */
  wide?: boolean;
  /** A button beside the value copies it (an id, an email, an address): a number without its format. */
  copyable?: boolean;
}

/** A link in the footer. */
export interface EntityLink {
  label: string;
  /**
   * Where it goes. Unsafe URLs (javascript:, …) are dropped. Without one the link is a button, shown only when the app
   * passes onLinkClick.
   * @format safe-url
   */
  href?: string;
  /** Tells your onLinkClick which link was clicked. */
  id?: string;
  /** The primary button. One link can be it; the other is then an outline button. */
  primary?: boolean;
  /** An icon before the label. */
  icon?: IconName;
}

/** EntityCard data: one record, with its status and the fields that matter. */
export interface EntityCardData {
  /** Your record's id. The card doesn't show it. */
  id?: string;
  /** What the record is, above its name, e.g. "Account". */
  kind?: string;
  /** The record's name, the card's title. */
  name: string;
  /** One line under the name, e.g. "Freight and logistics · Chicago, IL". */
  subtitle?: string;
  /**
   * A logo or a photo. Without it, or when it doesn't load, the card shows the name's initials, or an icon when the name has a
   * number by itself ("Order 5531", not "3M").
   * @format safe-url
   */
  avatarUrl?: string;
  /** "square" (default) for companies and things, "circle" for people. */
  avatarShape?: "square" | "circle";
  /** Where the record stands, e.g. "Active customer". */
  status?: {
    label: string;
    /** Default: neutral. */
    tone?: Tone;
  };
  /**
   * 4–12 key fields, the ones that matter first: a chat starts with 6, and a button brings the others. Past 12, the card says how
   * many more there are.
   * @maxItems 12
   */
  fields: EntityField[];
  /** Short words under the fields. */
  tags?: string[];
  /** Who the record belongs to. */
  owner?: {
    name: string;
    /** e.g. "Account owner". */
    role?: string;
    /**
     * A photo. Without it the card shows the initials.
     * @format safe-url
     */
    avatarUrl?: string;
  };
  /**
   * Links in the footer; more than 2 are cut.
   * @maxItems 2
   */
  links?: EntityLink[];
}

/** The link that was clicked: a footer link, or a field's (its label is the field's). */
export interface EntityLinkClick {
  label: string;
  id?: string;
  href?: string;
}

export type EntityCardPart = (typeof entityParts)[number] | "root" | "card";
export type EntityCardLabel = keyof typeof entityLabels | keyof typeof STATE_LABELS;

export interface EntityCardProps extends BaseProps<EntityCardData> {
  labels?: Partial<Record<EntityCardLabel, LabelValue>>;
  classNames?: Partial<Record<EntityCardPart, string>>;
  /** A footer link or a field's link was clicked. Cancelable: return false (or preventDefault() on aui-link-click) to stay on the page. */
  onLinkClick?(detail: EntityLinkClick): void | false;
}
