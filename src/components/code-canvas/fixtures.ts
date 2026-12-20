import type { CodeCanvasData } from "./types.ts";
export const fixtures: Record<"default" | "json", CodeCanvasData> = {
  default: {
    canvasTitle: "Query: churned accounts",
    title: "Churned accounts last quarter",
    intro: "Read-only SQL on your reporting database. Ask me to change it, or edit it here and run a preview.",
    language: "sql",
    runLabel: "Run query",
    code: [
      "-- Accounts that canceled last quarter, with the MRR they took with them",
      "SELECT",
      "  a.name,",
      "  a.plan,",
      "  s.canceled_at::date AS churned_on,",
      "  ROUND(s.mrr_cents / 100.0, 2) AS mrr",
      "FROM accounts a",
      "JOIN subscriptions s ON s.account_id = a.id",
      "WHERE s.status = 'canceled'",
      "  AND s.canceled_at >= date_trunc('quarter', now()) - interval '3 months'",
      "  AND s.canceled_at < date_trunc('quarter', now())",
      "ORDER BY churned_on DESC",
      "LIMIT 100",
    ].join("\n"),
  },
  json: {
    title: "Webhook payload",
    language: "json",
    code: "{\n  \"event\": \"invoice.paid\",\n  \"amount\": 1240.5,\n  \"test\": true\n}",
  },
};
