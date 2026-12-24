An action is one tool your agent can call. When a request needs more than one component, ask one question: **does the agent have to read the user's answer to know what comes next?**

| | Who decides what comes next | How to build it | Example |
|---|---|---|---|
| **No** | Your code: the steps are known before you start | Several components in **one action** | Choose a plan, then confirm the price, then see it done. After the plan the price always follows. |
| **Yes** | The agent, from what the user answered | **One action for each component** | The user picks a customer, and the agent looks at that customer's history before it suggests what to do. |

- **One action:** your code shows the next component when the one before is answered, and the agent gets one answer at the end. Put every step's answer in it, not only the last one. When the user cancels a step, stop there and tell the agent what was and wasn't done.
- **One action for each:** each component's answer goes back to the agent, and the agent chooses the next action. Say in each action's description when to use it.
- An "if" doesn't need the agent when your code can check it: "over $10,000, ask for a second approval" stays in one action.
- Don't split a fixed flow over several actions. The agent can skip a step or change the order, and each step waits for it.
- Don't add a component to a flow because it is often used with another one. One card that asks everything is better than two.

For several components in one action, `flow` shows them one after the other in the same place. It is a component itself, so you show it as you show any other one:

```js
import { Confirm, Picker, flow } from "@foldspace_npm/agentic-ui";

const changePlan = flow(async (step) => {
  const plan = await step("plan", Picker, {
    data: { title: "Choose a plan", options: [{ id: "team", label: "Team", meta: "$29" }, { id: "business", label: "Business", meta: "$59" }] },
  });
  await step("price", Confirm, {
    data: { title: `Switch to ${plan.labels[0]}`, summary: `You pay for ${plan.labels[0]} from today.`, confirmLabel: "Switch plan" },
  });
});

changePlan.mount(document.body.appendChild(document.createElement("div")), {
  onSubmit: (answers) => console.log(answers.plan, answers.price), // every step's answer, by its name
  onCancel: () => console.log("Stopped: tell the agent that nothing was changed"),
});
```
