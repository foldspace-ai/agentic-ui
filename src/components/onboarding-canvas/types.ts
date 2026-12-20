import type { BaseProps, LabelValue } from "../../core/types.ts";
import type { STATE_LABELS } from "../../core/state.ts";
import type { OpensCanvas } from "../../primitives/CanvasCard.ts";
import type { onboardingLabels, onboardingParts } from "./labels.ts";

/** One setup step. */
export interface OnboardingStep {
  /** Unique within the guide. A step without an id or a title is skipped. */
  id: string;
  /** What to do, e.g. "Invite your team". */
  title: string;
  /** One or two sentences on what the step does and why. */
  detail: string;
  /**
   * The user did this step. Owner: user. Your app sets it when the user really did the step, and the user can tick it
   * ("I've done this"). The agent never sets it.
   */
  done: boolean;
  /** About how long it takes, in minutes. */
  minutes?: number;
  /** The step's button. Clicking it fires onStepClick; unless prevented, href is opened. */
  cta?: {
    label: string;
    /** @format safe-url */
    href?: string;
  };
  /** Your app detects this step itself: hides "I've done this". */
  auto?: boolean;
}

/** OnboardingCanvas data: the steps and the current one ({ steps, current }) plus display fields. */
export interface OnboardingCanvasData {
  /** The guide's title, e.g. "Set up your workspace". */
  title: string;
  /** One or two sentences under the title. */
  intro?: string;
  /** The guide's title (up to 80 characters). Default "Getting started". */
  canvasTitle?: string;
  /** The badge above the title. Default "Setup guide". */
  eyebrow?: string;
  /** The last screen's title. Default "You're all set". */
  doneTitle?: string;
  /** The last screen's text. */
  doneText?: string;
  /**
   * Best with 3–7 steps, in order; at most 20 show, then "and 4 more".
   * @minItems 1
   * @maxItems 20
   */
  steps: OnboardingStep[];
  /** The id of the step the user is on (null: the first step not done). The agent moves it only when the user asks. */
  current: string | null;
}

export type OnboardingCanvasPart = (typeof onboardingParts)[number] | "root" | "card";
export type OnboardingCanvasLabel = keyof typeof onboardingLabels | keyof typeof STATE_LABELS;

export interface OnboardingCanvasProps extends BaseProps<OnboardingCanvasData> {
  labels?: Partial<Record<OnboardingCanvasLabel, LabelValue>>;
  classNames?: Partial<Record<OnboardingCanvasPart, string>>;
  /**
   * The user clicked a step's button (take them to the step in your app). Cancelable: unless you return false
   * (or preventDefault() on aui-step-click), step.cta.href is opened.
   */
  onStepClick?(detail: { step: OnboardingStep }): void | false;
  /** The user pressed the last screen's button (every step done). Close or remove the guide. */
  onFinish?(): void;
}

/** OnboardingCanvas.Card: an optional small box for a chat that has none of its own (title, "2 of 5 done", and Open with onOpen). */
export interface OnboardingCanvasCardProps extends OnboardingCanvasProps, OpensCanvas {}
