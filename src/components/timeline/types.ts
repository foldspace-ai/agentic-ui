import type { BaseProps, IconName, LabelValue } from "../../core/types.ts";
import type { STATE_LABELS } from "../../core/state.ts";
import type { timelineLabels, timelineParts } from "./labels.ts";

export type TimelineKind = "created" | "updated" | "comment" | "status" | "email" | "call" | "system";

/** One field that changed. */
export interface TimelineChange {
  /** The field's name, e.g. "Stage". */
  field: string;
  /** The old value. Leave it out when the field was empty. */
  from?: string;
  /** The new value. */
  to: string;
}

export interface TimelineEvent {
  /** Your event's id. onEventClick gets the event back. */
  id: string;
  /** Sets the icon and its color. */
  kind: TimelineKind;
  /** Who did it, by name. Leave it out for what your system did. */
  actor?: string;
  /**
   * A photo in place of the actor's initials. They stay when it doesn't load.
   * @format safe-url
   */
  actorAvatarUrl?: string;
  /** What happened, after the actor's name: "moved the deal to Negotiation". Without an actor, the whole sentence. */
  action: string;
  /**
   * When, in ISO 8601: "2026-11-20T14:46:00+02:00". The date as written is the day the event is under, so write it with the
   * reader's offset when you know it; the time shows in their time zone. An event without a valid date is skipped.
   */
  at: string;
  /** A comment's text, an email's subject or a call's note. All of it shows, so keep it to a line or two. */
  detail?: string;
  /**
   * The fields that changed, as old value, arrow, new value.
   * @maxItems 10
   */
  changes?: TimelineChange[];
  /** A link on the event, e.g. "Open email". Without an href it shows when the app passes onEventClick. */
  link?: {
    label: string;
    /**
     * Unsafe URLs (javascript:, …) are dropped.
     * @format safe-url
     */
    href?: string;
  };
}

/** Timeline data: what happened to one record. */
export interface TimelineData {
  /** The card's title: the record, e.g. "EU rollout · Globex Retail". */
  title: string;
  /** One line under the title. */
  subtitle?: string;
  /** The title's icon, where the card has the room of a page. Default: clock. */
  icon?: IconName;
  /**
   * In any order: the card shows the newest first, by day. The newest 100 show;
   * past them, the card says how many more there are.
   * @maxItems 100
   */
  events: TimelineEvent[];
  /** How many events a chat shows on a page, with arrows to the others (15 at most). With room all of them show. Default: 3. */
  visible?: number;
  /** A short note in the footer, e.g. "Last 30 days". */
  footnote?: string;
  /** A link in the footer, e.g. to the record in your app. */
  link?: {
    label: string;
    /**
     * Unsafe URLs (javascript:, …) are dropped.
     * @format safe-url
     */
    href: string;
  };
}

export type TimelinePart = (typeof timelineParts)[number] | "root" | "card";
export type TimelineLabel = keyof typeof timelineLabels | keyof typeof STATE_LABELS;

export interface TimelineProps extends BaseProps<TimelineData> {
  labels?: Partial<Record<TimelineLabel, LabelValue>>;
  classNames?: Partial<Record<TimelinePart, string>>;
  /** An event's link was clicked, with its event. Cancelable: return false (or preventDefault() on aui-event-click) to open it yourself. */
  onEventClick?(detail: { event: TimelineEvent }): void | false;
  /** The footer's link was clicked. Cancelable: return false (or preventDefault() on aui-link-click) to stay on the page. */
  onLinkClick?(detail: { label: string; href: string }): void | false;
}
