// Type-checks the published declarations the way an app sees them (through the package's "exports").
import { Confirm, KpiTiles, OnboardingCanvas, applyTheme, validate, type ConfirmData, type KpiTilesData, type OnboardingCanvasData, type Theme } from "@foldspace_npm/agentic-ui";
// The primitives are public too.
import { Button, Card, Icon, Skeleton, Sparkline, Toggle, type ButtonProps, type CardProps, type IconName } from "@foldspace_npm/agentic-ui";
import { defineElements } from "@foldspace_npm/agentic-ui/elements";
import { KpiTiles as ReactKpiTiles, OnboardingCanvas as ReactOnboardingCanvas, OnboardingCanvasCard as ReactOnboardingCanvasCard, Confirm as ReactConfirm, ThemeProvider, type ThemeProviderProps } from "@foldspace_npm/agentic-ui/react";
import * as inline from "@foldspace_npm/agentic-ui/inline";
// Example props for every component, for the app's own tests.
import { fixtures, kpiTilesFixtures, type Fixtures } from "@foldspace_npm/agentic-ui/testing";
// The opt-in JSX / Vue typings for <aui-…>, through the package's exports.
import type {} from "@foldspace_npm/agentic-ui/elements/jsx";
import type {} from "@foldspace_npm/agentic-ui/elements/vue";

const data: KpiTilesData = { title: "MRR", metrics: [{ label: "MRR", value: 1200, format: { style: "currency" }, delta: { value: 3 } }] };
const theme: Theme = { mode: "auto", primary: "#7c3aed", radius: 12 };
const el = document.createElement("div");
const handle = KpiTiles.mount(el, { data, theme, onReady: () => {}, onLinkClick: ({ href }) => (href.startsWith("/") ? undefined : false), labels: { tile: "{label}: {value}" }, classNames: { title: "x" } });
handle.update({ state: { kind: "error", text: "no", retry: () => {} } });
handle.destroy();
applyTheme(document.body, theme)();
const issues: { path: string; message: string }[] = validate("KpiTiles", data);
defineElements();
const tag: HTMLElementTagNameMap["aui-kpi-tiles"] = document.createElement("aui-kpi-tiles");
tag.data = data;
void [issues, tag, ReactKpiTiles, ThemeProvider];

// ./inline: the same components and helpers, plus the nonce for the style element they add on mount.
inline.KpiTiles.mount(el, { data, nonce: "abc" }).update({ data });
inline.Confirm.mount(el, { data: { title: "T", summary: "S" } });
inline.OnboardingCanvas.Card.mount(el, { data: { title: "T", steps: [], current: null }, nonce: "abc" });
const sameHelper: typeof applyTheme = inline.applyTheme;
const inlineData: inline.KpiTilesData = data;
// @ts-expect-error: the nonce is a string
inline.KpiTiles.mount(el, { data, nonce: 1 });
// @ts-expect-error: only ./inline adds a style, so only it takes a nonce
KpiTiles.mount(el, { data, nonce: "abc" });
void [sameHelper, inlineData];

// What a host reads from a component's definition: how each callback counts, and what a canvas is.
import type { CanvasRole, ReportDoc } from "@foldspace_npm/agentic-ui";
const reports: ReportDoc[] = Confirm.def.reports;
const means: "displayed" | "submitted" | "cancelled" | "changed" | undefined = reports[0]?.means;
const role: CanvasRole | undefined = OnboardingCanvas.def.canvas?.role;
void [means, role, OnboardingCanvas.def.owners?.["steps[].done"]];

const buttonProps: ButtonProps = { label: "Save", variant: "primary", icon: "check" };
const cardProps: CardProps = { title: "Hi", body: Button(buttonProps) };
const icon: IconName = "sparkle";
const nodes: Node[] = [Card(cardProps), Icon(icon, 16), Skeleton.lines(2), Toggle({ label: "On", checked: true })];
void [nodes, Sparkline([1, 2, 3])];
// @ts-expect-error: not an icon
const badIcon: IconName = "nope";
void badIcon;

// @ts-expect-error: an unknown part name is a type error
KpiTiles.mount(el, { classNames: { nope: "x" } });

// React 19 JSX for the element (opt-in typings above).
import { createElement } from "react";
void createElement("aui-kpi-tiles", { data, theme });

// Confirm and OnboardingCanvas (and its Card) through the published types.
const confirmData: ConfirmData = { title: "Add 5 seats", summary: "From 20 to 25 seats.", changes: [{ field: "Seats", from: 20, to: 25 }], tone: "default" };
Confirm.mount(el, { data: confirmData, onSubmit: async ({ confirmed }) => (confirmed ? { url: "/billing" } : undefined), onCancel: () => {}, labels: { cancel: "Back" }, classNames: { confirm: "x" } });
const guideData: OnboardingCanvasData = { title: "Set up", current: null, steps: [{ id: "a", title: "Connect", detail: "Link it.", done: false, cta: { label: "Open", href: "/a" } }] };
OnboardingCanvas.mount(el, { defaultData: guideData, onStepClick: ({ step }) => (step.cta?.href ? undefined : false), onFinish: () => {}, onDataChange: ({ data, reason }) => void [data.steps, reason], labels: { progress: (d: number, t: number) => `${d}/${t}` } });
OnboardingCanvas.Card.mount(el, { data: guideData });
// The small card: Open in the chat, "Opened" once the app shows the canvas.
const smallCard = OnboardingCanvas.Card.mount(el, { data: guideData, onOpen: () => smallCard.update({ open: true }) });
// A canvas's card has open and onOpen; the canvas itself has neither.
import { FormCanvas, TableCanvas, type FormCanvasData, type TableCanvasData } from "@foldspace_npm/agentic-ui";
import { FormCanvasCard, TableCanvasCard } from "@foldspace_npm/agentic-ui/react";
const formData: FormCanvasData = { title: "Vendor", sections: [{ id: "a", title: "Company", fields: [{ id: "doc", label: "Contract", type: "file", accept: ".pdf" }] }], values: { doc: [{ id: "file_1", name: "msa.pdf" }] } };
const tableData: TableCanvasData = { title: "Contacts", columns: [{ id: "name", label: "Name" }], rows: [{ id: "r1", name: "Dana" }] };
FormCanvas.Card.mount(el, { data: formData, open: false, onOpen: () => {} }).update({ open: true });
TableCanvas.Card.mount(el, { data: tableData, open: false, onOpen: () => {} }).update({ open: true });
inline.FormCanvas.Card.mount(el, { data: formData, onOpen: () => {}, nonce: "abc" }).update({ open: true });
inline.TableCanvas.Card.mount(el, { data: tableData, onOpen: () => {}, nonce: "abc" }).update({ open: true });
void [createElement(FormCanvasCard, { data: formData, open: true, onOpen: () => {} }), createElement(TableCanvasCard, { data: tableData, open: true, onOpen: () => {} })];
FormCanvas.mount(el, { data: formData, onUpload: async (file, { progress, signal }) => { progress(file.size && !signal.aborted ? 1 : 0); return { id: "file_2" }; } });
// @ts-expect-error: the form doesn't open itself
FormCanvas.mount(el, { data: formData, open: true });
// @ts-expect-error: nor does the table
TableCanvas.mount(el, { data: tableData, open: true });
const confirmTag: HTMLElementTagNameMap["aui-confirm"] = document.createElement("aui-confirm");
// A saved answer, in the four forms: what onSubmit gave fits as it is.
let savedAnswer: { confirmed: boolean } | undefined;
const answeredCard = Confirm.mount(el, { data: confirmData, answer: savedAnswer, onSubmit: (result) => { savedAnswer = result; } });
answeredCard.update({ answer: undefined });
confirmTag.answer = { confirmed: false };
void [createElement(ReactConfirm, { data: confirmData, answer: { confirmed: true } }), createElement("aui-confirm", { answer: { confirmed: true } })];
// @ts-expect-error: an answer is { confirmed: boolean }
Confirm.mount(el, { data: confirmData, answer: { confirmed: "yes" } });
// @ts-expect-error: only Confirm has one
KpiTiles.mount(el, { answer: { confirmed: true } });
const guideTag: HTMLElementTagNameMap["aui-onboarding-canvas"] = document.createElement("aui-onboarding-canvas");
confirmTag.data = confirmData;
guideTag.data = guideData;
const cardTag: HTMLElementTagNameMap["aui-onboarding-canvas-card"] = document.createElement("aui-onboarding-canvas-card");
cardTag.data = guideData;
void [cardTag, createElement("aui-onboarding-canvas-card", { data: guideData })];
// The card under its own name (server components), the same component as .Card; ThemeProvider takes a CSP nonce.
const sameCard: typeof ReactOnboardingCanvas.Card = ReactOnboardingCanvasCard;
const providerProps: ThemeProviderProps = { theme: { primary: "#7c3aed" }, nonce: "abc" };
// @ts-expect-error: the nonce is a string
const badProviderProps: ThemeProviderProps = { nonce: 1 };
void [sameCard, providerProps, badProviderProps, createElement(ThemeProvider, providerProps)];
void [ReactOnboardingCanvas.Card, ReactConfirm, createElement("aui-onboarding-canvas", { data: guideData }), createElement("aui-confirm", { data: confirmData })];
// @ts-expect-error: an unknown part name is a type error
OnboardingCanvas.mount(el, { classNames: { nope: "x" } });

// ./testing: typed examples that spread straight into a component's props.
const kpiExamples: Fixtures<KpiTilesData> = kpiTilesFixtures;
KpiTiles.mount(el, { ...fixtures.KpiTiles.loading, theme: { motion: "none" } });
Confirm.mount(el, { ...fixtures.Confirm.bad });
OnboardingCanvas.mount(el, fixtures.OnboardingCanvas.empty);
const confirmExample: ConfirmData = fixtures.Confirm.default.data;
const onboardingData: OnboardingCanvasData = fixtures.OnboardingCanvas.error.data;
void [kpiExamples, confirmExample, onboardingData];

// Flow events: onTrack and redact on every component, the aui-track detail type, and the opt-in reporter.
import type { TrackDetail } from "@foldspace_npm/agentic-ui";
import { createReporter, type Reporter } from "@foldspace_npm/agentic-ui/reporter";
const onTrack = (d: TrackDetail) => void [d.component, d.flowId, d.event, d.at, d.msSinceShown, d.step, d.outcome, d.values];
Confirm.mount(el, { data: confirmData, onTrack, redact: (d) => (d.event === "shown" ? null : { ...d, values: undefined }) });
OnboardingCanvas.mount(el, { data: guideData, onTrack });
const reporter: Reporter = createReporter({ apiKey: "k", endpoint: "https://collect.example.com/e" });
createReporter({ endpoint: "https://collect.example.com/e", headers: { authorization: "Bearer t" } }).stop();
// @ts-expect-error: endpoint is required
createReporter({ apiKey: "k" });
reporter.stop();

// The cards of ArticleCanvas, CodeCanvas and CustomCanvas take `open` and `onOpen`, which their canvas doesn't have.
import { ArticleCanvas, CodeCanvas, CustomCanvas } from "@foldspace_npm/agentic-ui";
const article = { title: "T", blocks: [] }, code = { title: "T", language: "sql" as const, code: "SELECT 1" }, custom = { title: "T", blocks: [] };
ArticleCanvas.Card.mount(el, { data: article }).update({ open: true });
CodeCanvas.Card.mount(el, { data: code }).update({ open: true });
CustomCanvas.Card.mount(el, { data: custom }).update({ open: true });
ArticleCanvas.Card.mount(el, { data: article, onOpen: () => {} }).update({ open: true });
CodeCanvas.Card.mount(el, { data: code, onOpen: () => {} }).update({ open: true });
CustomCanvas.Card.mount(el, { data: custom, onOpen: () => {} }).update({ open: true });
inline.ArticleCanvas.Card.mount(el, { data: article, onOpen: () => {}, nonce: "abc" }).update({ open: true });
inline.CodeCanvas.Card.mount(el, { data: code, onOpen: () => {}, nonce: "abc" }).update({ open: true });
inline.CustomCanvas.Card.mount(el, { data: custom, onOpen: () => {}, nonce: "abc" }).update({ open: true });
// @ts-expect-error: only the card opens the canvas
ArticleCanvas.mount(el, { data: article, onOpen: () => {} });
// @ts-expect-error: only the card opens the canvas
CodeCanvas.mount(el, { data: code, onOpen: () => {} });
// @ts-expect-error: only the card opens the canvas
CustomCanvas.mount(el, { data: custom, onOpen: () => {} });
