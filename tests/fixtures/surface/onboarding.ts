// OnboardingCanvas: the guide with surface "auto" in a panel the test resizes. Every surface switch is counted.
import { OnboardingCanvas } from "../../../src/components/onboarding-canvas/index.ts";
import { fixtures } from "../../../src/components/onboarding-canvas/fixtures.ts";

const panel = document.getElementById("panel")!;
OnboardingCanvas.mount(panel, { data: fixtures.default, theme: { motion: "none" }, onStepClick: () => false });
const switches: string[] = [];
const root = panel.querySelector(".aui")!;
new MutationObserver(() => switches.push(root.getAttribute("data-size")!)).observe(root, { attributes: true, attributeFilter: ["data-size"] });
Object.assign(window, { switches, setWidth: (px: number) => { panel.style.width = `${px}px`; } });
