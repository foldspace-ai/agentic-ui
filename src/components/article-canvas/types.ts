import type { BaseProps, IconName, LabelValue } from "../../core/types.ts";
import type { STATE_LABELS } from "../../core/state.ts";
import type { articleLabels, articleParts } from "./labels.ts";
import type { OpensCanvas } from "../../primitives/CanvasCard.ts";

export type ArticleCanvasBlockType = "p" | "h2" | "h3" | "ul" | "ol" | "quote" | "callout";

/** One piece of the article: a paragraph, a heading, a list, a quote or a callout. */
export interface ArticleCanvasBlock {
  /** Unique within the article. Keep it when you rewrite the block, so the editor can mark what changed. */
  id: string;
  /** p (paragraph), h2 (heading), h3 (subheading), ul or ol (lists), quote or callout. */
  type: ArticleCanvasBlockType;
  /** The text of every type but lists. Inline markdown: **bold**, *italic*, `code`, [label](https://…). */
  text?: string;
  /**
   * ul and ol: the items, each with the same inline markdown, up to 100; more are not shown.
   * @maxItems 100
   */
  items?: string[];
}

/** ArticleCanvas data: the article the user and the agent write together. Keep it small (about 450 words, 3 KB): the agent reads all of it. */
export interface ArticleCanvasData {
  /** The canvas's title where you show it (up to 80 characters). Default: title. */
  canvasTitle?: string;
  /** What is being written, on the badge: "Help article", "Blog post". Default "Draft". */
  kind?: string;
  /** The badge's icon. Default: doc. */
  icon?: IconName;
  /** Where it lives, as a breadcrumb: "Help center / Reports". Display only. */
  collection?: string;
  /** The headline. */
  title: string;
  /** One or two sentences under the headline: the summary readers see in search and lists. */
  subtitle?: string;
  /** The byline. Display only. */
  author?: string;
  /**
   * Shown beside the byline, up to 10; more are cut. Display only.
   * @maxItems 10
   */
  tags?: string[];
  /**
   * The article, top to bottom, up to 200 blocks; more are not shown (and stay in the data).
   * @maxItems 200
   */
  blocks: ArticleCanvasBlock[];
  /** When the user last published it (ISO 8601). Set by the canvas, so the agent knows. */
  publishedAt?: string;
  /** The published article's address, as your onPublish gave it. */
  url?: string;
}

export type ArticleCanvasPart = (typeof articleParts)[number] | "root" | "card";
export type ArticleCanvasLabel = keyof typeof articleLabels | keyof typeof STATE_LABELS;

export interface ArticleCanvasProps extends BaseProps<ArticleCanvasData> {
  labels?: Partial<Record<ArticleCanvasLabel, LabelValue>>;
  classNames?: Partial<Record<ArticleCanvasPart, string>>;
  /**
   * The user pressed Publish (or Update). data is the article as they see it. Return a Promise to keep the button busy and the
   * article read-only; resolve with its address; throw (or reject) to show why it didn't work. The canvas sets publishedAt and
   * url and reports them through onDataChange. Without onPublish there is no Publish button. On the tag, set it with
   * update({ onPublish }).
   */
  onPublish?(detail: { data: ArticleCanvasData }): void | { url?: string } | Promise<void | { url?: string }>;
}

/** ArticleCanvas.Card: an optional small box for a chat that has none of its own (title, one line of state, and Open with onOpen). */
export interface ArticleCanvasCardProps extends ArticleCanvasProps, OpensCanvas {}
