"use client";
import "@copilotkit/react-core/v2/styles.css";
import "@foldspace_npm/agentic-ui/agentic-ui.css"; // once, in your app's entry
import type { OnboardingCanvasData } from "@foldspace_npm/agentic-ui";
import { OnboardingCanvas } from "@foldspace_npm/agentic-ui/react";
import { CopilotChat, CopilotKitProvider, useAgentContext, useFrontendTool } from "@copilotkit/react-core/v2";
import { useState } from "react";
import { z } from "zod";

const setup: OnboardingCanvasData = {
  title: "Set up your workspace",
  steps: [
    { id: "invite", title: "Invite your team", detail: "Add teammates by email.", done: false },
    { id: "project", title: "Create a project", detail: "Pick a template or start blank.", done: false },
    { id: "notify", title: "Choose your notifications", detail: "Decide what you hear about.", done: false },
  ],
  current: null,
};

function Guide() {
  const [guide, setGuide] = useState(setup);

  // To the agent: where the user is, with every message.
  useAgentContext({
    description: "The setup guide beside the chat. done: the user did the step.",
    value: { current: guide.current, steps: guide.steps.map(({ id, title, done }) => ({ id, title, done })) },
  });

  // From the agent: it opens a step. It can't set done: that is the user's (OnboardingCanvas.def.owners).
  useFrontendTool({
    name: "show_step",
    description: "Open a step of the setup guide, when the user asks for it.",
    parameters: z.object({ id: z.string() }),
    handler: async ({ id }) => {
      if (!setup.steps.some((step) => step.id === id)) return `There is no step "${id}".`;
      setGuide((now) => ({ ...now, current: id }));
      return `The guide shows "${id}".`;
    },
  });

  // From the user: "I've done this" changes the data. Keep it, and the context above follows.
  return <OnboardingCanvas data={guide} onDataChange={({ data }) => setGuide(data)} />;
}

export default function Page() {
  return (
    <CopilotKitProvider runtimeUrl="/api/copilotkit">
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", height: "100vh" }}>
        <CopilotChat />
        <Guide />
      </div>
    </CopilotKitProvider>
  );
}
