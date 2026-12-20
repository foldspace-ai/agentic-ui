import type { OnboardingCanvasData } from "./types.ts";
export const fixtures: Record<"default", OnboardingCanvasData> = {
  default: {
    canvasTitle: "Getting started",
    title: "Set up your workspace",
    intro: "Five short steps to get your team's first project live. I'll explain each one as you go, and you can stop any time.",
    steps: [
      { id: "profile", title: "Complete your profile", detail: "Add your name, role and photo so teammates know who's who.", minutes: 1, done: true },
      { id: "invite", title: "Invite your team", detail: "Add teammates by email or share an invite link. They get access to every project you create.", minutes: 2, done: true },
      { id: "calendar", title: "Connect your calendar", detail: "Sync Google or Outlook so deadlines and meetings show up next to your tasks. You'll need to approve access once.", minutes: 2, done: false, auto: true, cta: { label: "Open integrations", href: "#integrations" } },
      { id: "project", title: "Create your first project", detail: "Pick a template or start blank. Add at least three tasks so your team has something to start on.", minutes: 3, done: false, cta: { label: "New project", href: "#new" } },
      { id: "notify", title: "Choose your notifications", detail: "Decide what you hear about and where: email, Slack or in the app.", minutes: 1, done: false, cta: { label: "Notification settings", href: "#notifications" } },
    ],
    current: "calendar",
  },
};
