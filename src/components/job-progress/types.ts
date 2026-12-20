import type { BaseProps, FailedItem, IconName, LabelValue } from "../../core/types.ts";
import type { STATE_LABELS } from "../../core/state.ts";
import type { jobProgressLabels, jobProgressParts } from "./labels.ts";

/** pending: not started. running: now. done: finished. failed: stopped the job. skipped: not needed this time. */
export type JobStepStatus = "pending" | "running" | "done" | "failed" | "skipped";
/** partial: finished, some items failed. cancelled: the user stopped it. */
export type JobStatus = "running" | "done" | "partial" | "failed" | "cancelled";

/** One step of the job. */
export interface JobStep {
  /** Unique, and the same in every update: the card follows the step by it. */
  id: string;
  label: string;
  status: JobStepStatus;
  /** One short line under the label: "214 merged", or why it failed or was skipped. */
  detail?: string;
  /** Items this step couldn't handle. A done step with failures has a warning mark and says how many. */
  failed?: number;
}

/** JobProgress data: where a long job is now. Send it again, whole, each time it moves. */
export interface JobProgressData {
  /** Name the job as it runs, "Importing contacts"; send a new title when it ends, "Contacts imported". */
  title: string;
  /** One line under the title, e.g. "contacts-november.csv · to the Q4 webinar list". */
  subtitle?: string;
  /** An icon before the title, where there is room (from 640 px). */
  icon?: IconName;
  status: JobStatus;
  /**
   * Items handled so far, the failed ones too.
   * @minimum 0
   */
  done: number;
  /**
   * All the items of the job.
   * @minimum 0
   */
  total: number;
  /** What is counted, plural: "rows", "files". Default: "items". */
  unit?: string;
  /**
   * Items that failed. With status "partial" they are what Retry sends again.
   * @minimum 0
   */
  failed?: number;
  /**
   * The job's steps, in order.
   * @maxItems 50
   */
  steps: JobStep[];
  /** When the job started (ISO string or ms). Default: when the card first showed it running. */
  startedAt?: string | number;
  /** When it ended. Default: when the card saw it end. */
  finishedAt?: string | number;
  /**
   * Seconds left, when your job knows. Otherwise the card estimates it from the pace so far.
   * @minimum 0
   */
  etaSeconds?: number;
  /** The outcome in a sentence, under the result's title: what happened, what failed and why. */
  summary?: string;
  /** Where the result is, e.g. "Open contacts". Shown when the job is done or partly done. Unsafe URLs (javascript:, …) are dropped. */
  link?: {
    label: string;
    /** @format safe-url */
    href: string;
  };
  /**
   * What failed and why, when the job failed or partly failed: one item each ("Row 118", "No email address") or one reason
   * each ("12 rows", "No email address"). A chat shows the first 3 and a button for the rest.
   * @maxItems 200
   */
  failures?: FailedItem[];
  /** A file with the failed items and why (CSV; a data: URL works too). Shows "Download error report" when the job failed or partly failed. */
  reportHref?: string;
  /** status "failed": what went wrong, in the user's words, and whether anything changed. */
  error?: string;
  /** A passing problem while it runs, e.g. "Can't reach the import service. Retrying…". */
  notice?: string;
  /** Show Cancel while it runs. Default: when onCancel is set. Set it when you listen to aui-cancel instead. */
  cancelable?: boolean;
  /** The noun in buttons and in the stop question, e.g. "import". Default: "job". */
  jobNoun?: string;
}

export type JobProgressPart = (typeof jobProgressParts)[number] | "root" | "card";
export type JobProgressLabel = keyof typeof jobProgressLabels | keyof typeof STATE_LABELS;

export interface JobProgressProps extends BaseProps<JobProgressData> {
  labels?: Partial<Record<JobProgressLabel, LabelValue>>;
  classNames?: Partial<Record<JobProgressPart, string>>;
  /**
   * The user stopped the job (after the question in the card). Stop it here and return a Promise: the card says
   * "Stopping…" until it settles. A rejection keeps the job running and shows its message.
   */
  onCancel?(): void | Promise<unknown>;
  /**
   * Run again what failed: the failed items of a "partial" job, or a "failed" job. Without it there is no such button.
   * A Promise keeps the button busy; a rejection shows its message.
   */
  onRetryJob?(): void | Promise<unknown>;
  /** The error report was clicked. Cancelable: return false to download it yourself (a sandboxed frame can't). */
  onDownload?(detail: { href: string }): void | false;
  /** The result's link was clicked. Cancelable: return false (or preventDefault() on aui-link-click) to stay on the page. */
  onLinkClick?(detail: { href: string }): void | false;
}
