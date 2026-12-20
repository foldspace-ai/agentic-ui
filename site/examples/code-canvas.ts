import { fixtures } from "../../src/components/code-canvas/fixtures.ts";
import type { CodeCanvasProps } from "../../src/components/code-canvas/types.ts";
import type { Example } from "./types.ts";

export const examples: Example<CodeCanvasProps>[] = [
  {
    id: "query",
    title: "Write a query together",
    when: "Someone asks for a list only a query can give. The agent writes it, the user reads and changes it, and your app runs it.",
    ask: "Which accounts churned last quarter? I need it as a query",
    say: "I wrote it for your reporting database. Check it and run it.",
    tryIt: "Press Run query to see what your app gets.",
    props: { data: fixtures.default },
  },
  {
    id: "webhook",
    title: "A JSON payload",
    when: "The message your app sends to another system. Take out a quote or a comma, and the canvas says which line is wrong.",
    ask: "What do you send us when an invoice is paid?",
    say: "This is the payload. Add the fields your side needs.",
    tryIt: "Press Send a test to see what your app gets.",
    props: {
      data: {
        canvasTitle: "Webhook payload",
        title: "Payload for a paid invoice",
        intro: "What we send to your endpoint when an invoice is paid. Add the fields your side needs.",
        language: "json",
        runLabel: "Send a test",
        code: [
          "{",
          "  \"event\": \"invoice.paid\",",
          "  \"invoice\": {",
          "    \"number\": \"2026-1184\",",
          "    \"customer\": \"Acme Logistics\",",
          "    \"amount\": 1240.5,",
          "    \"currency\": \"USD\"",
          "  },",
          "  \"test\": true",
          "}",
        ].join("\n"),
      },
    },
  },
  {
    id: "formula",
    title: "A formula for a field",
    when: "The user knows the rule but not how to write it. They say it in the chat, and see the formula change here.",
    ask: "Commission is 10%, but 12% on deals over $50,000",
    say: "Here it is as a formula. Only won deals count.",
    tryIt: "Press Try it on 5 deals to see what your app gets.",
    props: {
      data: {
        canvasTitle: "Formula: commission",
        title: "Commission on a deal",
        intro: "10% of the amount, and 12% when the deal is over $50,000. Only for deals you won.",
        language: "formula",
        runLabel: "Try it on 5 deals",
        code: [
          "IF(",
          "  {Stage} = \"Closed won\",",
          "  {Amount} * IF({Amount} > 50000, 0.12, 0.10),",
          "  0",
          ")",
        ].join("\n"),
      },
    },
  },
  {
    id: "failed-run",
    title: "The last run failed",
    when: "Your database refused the query. The answer is kept with the code, so the agent reads it too and can fix the line.",
    ask: "Why doesn't my seats query run?",
    say: "The database refused it. The error is under the code.",
    tryIt: "Press Run query to see what your app gets.",
    props: {
      data: {
        title: "Seats per account",
        intro: "Read-only SQL on your reporting database.",
        language: "sql",
        runLabel: "Run query",
        code: [
          "SELECT",
          "  a.name,",
          "  COUNT(u.id) AS seats",
          "FROM accounts a",
          "JOIN users u ON u.acount_id = a.id",
          "GROUP BY a.name",
          "ORDER BY seats DESC",
        ].join("\n"),
        lastRun: { ok: false, at: "2026-11-23T10:15:00Z", error: "column u.acount_id does not exist (line 5)" },
      },
    },
  },
];
