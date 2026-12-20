// Every component, as tags and from JS, with the app listening to events and flow events.
window.events = [];
window.tracks = [];
document.addEventListener("aui-track", (e) => window.tracks.push(`${e.detail.component}:${e.detail.event}`));
for (const type of ["aui-submit", "aui-step-click", "aui-data-change"]) document.addEventListener(type, () => window.events.push(type));
const tag = (id, data) => { const el = document.getElementById(id); el.data = data; el.locale = "en-US"; };
tag("kpi", window.KPI_DATA);
tag("confirm", window.CONFIRM_DATA);
// Uncontrolled (defaultData, set before it connects): the guide keeps the user's ticks itself.
const onb = Object.assign(document.createElement("aui-onboarding-canvas"), { id: "onb", defaultData: { ...window.ONB_DATA, current: "project" }, locale: "en-US", size: "full" });
document.getElementById("onb-slot").append(onb);
tag("card", window.ONB_DATA);
const { KpiTiles, Confirm, OnboardingCanvas } = window.AgenticUI;
KpiTiles.mount(document.getElementById("js-kpi"), { data: window.KPI_DATA, locale: "en-US" });
Confirm.mount(document.getElementById("js-confirm"), { data: window.CONFIRM_DANGER, locale: "en-US" });
OnboardingCanvas.mount(document.getElementById("js-onb"), { defaultData: { ...window.ONB_DATA, current: "project" }, size: "full", onStepClick: () => false });
window.ready = true;
