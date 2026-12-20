import type { ArticleCanvasData } from "./types.ts";
export const fixtures: Record<"default", ArticleCanvasData> = {
  default: {
    kind: "Help article",
    collection: "Help center / Reports",
    title: "Schedule a report",
    subtitle: "Send any report to your team's inbox every day, week or month, without exporting it by hand.",
    author: "Dana Ortiz",
    tags: ["Reports", "Email"],
    blocks: [
      { id: "intro", type: "p", text: "A scheduled report arrives as a PDF with a link to the live report, so everyone sees the same numbers without opening the app." },
      { id: "h-setup", type: "h2", text: "Set up a schedule" },
      { id: "steps", type: "ol", items: ["Open the report and choose **Schedule**.", "Pick who gets it: people, teams or any email address.", "Choose how often and at what time, then select **Save**."] },
      { id: "tz", type: "callout", text: "Schedules use the time zone in your **workspace settings**, not each person's own." },
      { id: "h-change", type: "h2", text: "Change or pause a schedule" },
      { id: "change", type: "p", text: "Go to [Settings › Reports](/settings/reports) to see every schedule in your workspace. Pause one to stop sending without losing it, or change who gets it at any time." },
      { id: "h-who", type: "h3", text: "Who can create schedules" },
      { id: "who", type: "p", text: "Scheduled reports are on the *Business* and *Enterprise* plans. Admins choose who may create them on the Permissions page." },
      { id: "h-help", type: "h2", text: "If a report doesn't arrive" },
      { id: "help", type: "ul", items: ["Check the recipient's spam folder.", "Make sure the schedule isn't paused.", "An empty PDF means the report had no data for that period."] },
    ],
  },
};
