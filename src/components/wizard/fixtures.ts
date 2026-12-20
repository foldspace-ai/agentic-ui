import type { WizardData } from "./types.ts";
export const fixtures: Record<"default", WizardData> = {
  default: {
    title: "New webhook",
    subtitle: "Send workspace events to your own endpoint",
    icon: "link",
    steps: [
      {
        id: "endpoint", title: "Endpoint", description: "Where we send the events.",
        fields: [
          { id: "name", label: "Name", value: "Deal sync", required: true, hint: "Only you and your team see this." },
          { id: "url", label: "Endpoint URL", type: "url", required: true, mono: true, placeholder: "https://api.example.com/hooks/deals" },
        ],
      },
      {
        id: "events", title: "Events", description: "Each event is one POST to your endpoint.",
        fields: [
          {
            id: "events", label: "Events to send", type: "checks", required: true, mono: true, value: ["deal.created", "deal.stage_changed"],
            options: [
              { value: "deal.created", label: "Deal created", description: "deal.created" },
              { value: "deal.stage_changed", label: "Stage changed", description: "deal.stage_changed" },
              { value: "deal.won", label: "Deal won", description: "deal.won" },
              { value: "contact.created", label: "Contact created", description: "contact.created" },
            ],
          },
        ],
      },
      {
        id: "delivery", title: "Delivery", description: "How we send them, and what happens when your endpoint is down.",
        fields: [
          { id: "format", label: "Payload format", type: "choice", value: "json", options: [{ value: "json", label: "JSON" }, { value: "form", label: "Form-encoded" }] },
          {
            id: "retries", label: "Retries", type: "select", value: "3",
            options: [{ value: "0", label: "Don't retry" }, { value: "3", label: "3 times over 1 hour" }, { value: "8", label: "8 times over 24 hours" }],
          },
          { id: "sign", label: "Sign each request", type: "toggle", value: true, hint: "Adds an X-Signature header you check with your signing secret." },
        ],
      },
    ],
    submitLabel: "Create webhook",
    busyLabel: "Creating…",
    cancelLabel: "Cancel the webhook setup",
    receipt: { title: "Webhook created", subtitle: "Sending events now", fields: ["name", "url", "events"], link: { label: "View deliveries", href: "/settings/webhooks/wh_31/deliveries" } },
  },
};
