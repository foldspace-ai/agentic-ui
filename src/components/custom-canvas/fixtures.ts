import type { CustomCanvasData } from "./types.ts";
export const fixtures: Record<"default", CustomCanvasData> = {
  default: {
    canvasTitle: "Region move plan",
    eyebrow: "Migration plan",
    title: "Move the EU workspace to Frankfurt",
    subtitle: "A one-hour, read-only window. I drafted the plan from your workspace settings; change anything, or ask me to.",
    status: { label: "Draft", tone: "warning" },
    blocks: [
      { id: "facts", type: "keyValue", editable: true, items: [
        { id: "from", label: "From", value: "Dublin (eu-west)" },
        { id: "to", label: "To", value: "Frankfurt (eu-central)" },
        { id: "users", label: "Users affected", value: "214 people in 6 teams" },
        { id: "window", label: "Window", value: "", hint: "Pick a low-traffic hour" },
      ] },
      { id: "h-before", type: "heading", text: "Before the window" },
      { id: "steps", type: "checklist", items: [
        { id: "export", label: "Export the audit log", hint: "Kept for 90 days after the move", done: true },
        { id: "notify", label: "Tell workspace admins about the read-only hour" },
        { id: "pause", label: "Pause scheduled reports" },
        { id: "sso", label: "Check the SSO redirect URLs" },
      ] },
      { id: "risk", type: "callout", tone: "warning", text: "Scheduled reports pause during the window. Recipients don't get a copy of a report that was due in that hour." },
      { id: "h-notes", type: "heading", text: "Notes for the admins" },
      { id: "notes", type: "text", editable: true, text: "The workspace stays readable during the move. Anything saved in the hour before it starts is moved with it." },
    ],
    buttons: [{ id: "export", label: "Export plan" }, { id: "ready", label: "Mark as ready", primary: true }],
    footnote: "The agent drafts and updates the plan. You decide when it's ready.",
  },
};
