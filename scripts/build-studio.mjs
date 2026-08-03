/**
 * AXDS Studio – Designerschnittstelle als Frontend: dist/studio.html.
 *
 * Zwei Flaechen, nichts weiter: CODE links (Monaco: Spec-JSON editierbar,
 * kanonisches Markup read-only) und LIVEVIEW rechts (echter Expander, echte
 * Runtime). Die Designerschnittstelle IST das kanonische Markup – plain
 * semantisches HTML mit ds-*-Attributen, wie ein APG-Beispiel lesbar.
 *
 *   - (+)-Drop-ins im Liveview: omnipraesente Einfuegepunkte, deren Angebot
 *     die Registry-Governance IST (Palette aus `children.allowed`).
 *   - IntelliSense-Palette: Vertraege, native Basis, A11y-Garantien,
 *     ARIA-CARVE-OUT-Warnung – alles Registry-Daten.
 *   - Klick auf ein Element im Liveview springt zur Spec-Zeile im Editor.
 *   - Expander-Fehler werden Monaco-Marker an der richtigen JSON-Zeile.
 *
 * Ein File. Monaco kommt von cdnjs; ohne Netz faellt der Editor auf ein
 * Textarea zurueck (derselbe Pfad, ueber den auch die jsdom-Tests laufen).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { BRAND, wordmarkSvg, faviconDataUri } from "../src/brand/mark.mjs";

const noScriptEnd = s => s.replaceAll("</script", "<\\/script");

const tokensCss = readFileSync("dist/tokens.css", "utf8");
const componentsCss = readFileSync("src/styles/components.css", "utf8");
const registryJson = readFileSync("dist/registry.json", "utf8");
const expander = noScriptEnd(readFileSync("src/expander/expand.mjs", "utf8").replaceAll("export ", ""));
const runtime = noScriptEnd(readFileSync("src/runtime/runtime.js", "utf8"));
const penSource = noScriptEnd(
  readFileSync("src/pen/pen.mjs", "utf8")
    .replace(/^import .*$/m, "")
    .replaceAll("export ", "")
);
/* Intent-Verifikation (docs/intent-verifikation.md): testbare Kerne aus
   src/intent/ werden wie der Expander inline eingebettet – identischer Code
   in Node-Tests und Browser. Fuer den Modell-Pfad kommen die bestehende
   Intent-Pipeline, der Repair-Loop und das exportierte Spec-Schema dazu. */
const demoParserSource = noScriptEnd(readFileSync("src/intent/demo-parser.mjs", "utf8").replaceAll("export ", ""));
const provenanceSource = noScriptEnd(readFileSync("src/intent/provenance.mjs", "utf8").replaceAll("export ", ""));
const readbackSource = noScriptEnd(readFileSync("src/intent/readback.mjs", "utf8").replaceAll("export ", ""));
const repairSource = noScriptEnd(readFileSync("src/repair/repair.mjs", "utf8").replace(/^import .*$/m, "").replaceAll("export ", ""));
const tokenOverridesSource = noScriptEnd(readFileSync("src/tokens/overrides.mjs", "utf8").replaceAll("export ", ""));
/* Marke: Wortmarke wird zur Build-Zeit gerendert (statisches SVG im Header);
   das Modul wird zusaetzlich inline eingebettet, damit der Pen-Export im
   Browser dasselbe Favicon erzeugt. Geist Mono 600 kommt aus assets/fonts/
   (OFL, siehe GEIST-LICENSE) - nur fuer die Glyphen a, d, s der Marke. */
const markSource = noScriptEnd(readFileSync("src/brand/mark.mjs", "utf8").replaceAll("export ", ""));
const geistMono600 = readFileSync("assets/fonts/GeistMono-SemiBold.woff2").toString("base64");
const geistSans = readFileSync("assets/fonts/Geist-Variable.woff2").toString("base64");
const intentSource = noScriptEnd(readFileSync("src/intent/intent.mjs", "utf8").replace(/^import .*$/m, "").replaceAll("export ", ""));
const specSchemaJson = readFileSync("dist/spec.schema.json", "utf8").replaceAll("</", "<\\/");
/* Beispiel-Katalog: Titel, Beschreibung und Reihenfolge sind Daten
   (specs/examples/index.json), keine im Skript gepflegte Liste. Der erste
   Eintrag ist die Startspec – bewusst ein generischer Alltagsfall statt einer
   Fachdomäne, damit das Studio nicht nach Versicherung aussieht. */
const exampleCatalog = JSON.parse(readFileSync("specs/examples/index.json", "utf8")).examples;
const examples = exampleCatalog.map(e => ({
  id: e.id,
  title: e.title,
  description: e.description,
  patterns: e.patterns,
  spec: JSON.parse(readFileSync(e.file, "utf8"))
}));
const examplesJson = JSON.stringify(examples).replaceAll("</", "<\\/");

const html = `<!doctype html>
<html lang="de" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>axds Studio – Code + Liveview</title>
<link rel="icon" href="${faviconDataUri()}">
<style>
@font-face { font-family: "Geist Mono"; font-weight: 600; src: url(data:font/woff2;base64,${geistMono600}) format("woff2"); }
@font-face { font-family: "Geist"; font-weight: 100 900; src: url(data:font/woff2;base64,${geistSans}) format("woff2"); }
${tokensCss}
${componentsCss}

/* ---- Studio-Chrome (Dogfooding: nur semantische Tokens) ---- */
* { box-sizing: border-box; }
body {
  margin: 0; font-family: "Geist", system-ui, sans-serif;
  font-size: var(--ax-font-size-body); line-height: 1.5;
  background: var(--ax-color-surface-page); color: var(--ax-color-text-default);
}
header {
  display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap;
  padding: var(--ax-space-inline-control) var(--ax-space-inset-region);
  border-block-end: 1px solid var(--ax-color-border-subtle);
  background: var(--ax-color-surface-raised);
}
h1 { margin: 0; font-size: 1.1rem; margin-inline-end: 0.5rem; }
h1.brand { display: flex; align-items: center; gap: 0.55rem; }
h1.brand svg { display: block; }
.site-nav { display: flex; gap: 1.1rem; margin-inline-start: 0.6rem;
  font-family: "Geist Mono", ui-monospace, monospace; font-size: 0.78rem; letter-spacing: 0.04em; }
.site-nav a { color: var(--ax-color-text-muted); text-decoration: none; }
.site-nav a:hover, .site-nav a:focus-visible { color: var(--ax-color-focus-ring); }
#status { font-size: var(--ax-font-size-label); color: var(--ax-color-text-muted); }
#status[data-invalid] { color: var(--ax-color-danger-text); font-weight: 600; }
.studio {
  display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr);
  gap: var(--ax-space-stack-control); padding: var(--ax-space-inset-region);
  align-items: start; /* fullwidth: das Werkzeug waechst mit dem Bildschirm */
}
.panel {
  background: var(--ax-color-surface-raised);
  border: 1px solid var(--ax-color-border-subtle);
  border-radius: var(--ax-radius-region); padding: var(--ax-space-inset-control);
}
.panel > h2 {
  margin: 0 0 var(--ax-space-inline-control); font-size: var(--ax-font-size-label);
  font-weight: 600; text-transform: uppercase; letter-spacing: .08em;
  color: var(--ax-color-text-muted);
}

/* Code-Panel */
#code-panel { position: sticky; top: var(--ax-space-inset-region); }
.code-tabs { display: flex; gap: 0.25rem; margin-block-end: var(--ax-space-inline-control); align-items: center; }
.code-tabs button {
  font: inherit; font-size: var(--ax-font-size-label); padding: 0.3rem 0.7rem;
  border: 1px solid var(--ax-color-border-subtle); border-radius: var(--ax-radius-control);
  background: var(--ax-color-surface-page); cursor: pointer; color: var(--ax-color-text-default);
}
.code-tabs button[aria-selected="true"] { background: var(--ax-color-action-primary-bg-idle); color: var(--ax-color-text-onaction); border-color: transparent; }
.code-tabs button:focus-visible { outline: 3px solid var(--ax-color-focus-ring); outline-offset: 1px; }
#editor-state { font-size: var(--ax-font-size-label); color: var(--ax-color-text-muted); margin-inline-start: auto; }
#monaco-host { block-size: 70vh; min-block-size: 24rem; border: 1px solid var(--ax-color-border-strong); border-radius: var(--ax-radius-control); overflow: hidden; display: none; }
#monaco-host[data-active] { display: block; }
#spec-ta {
  inline-size: 100%; block-size: 70vh; min-block-size: 24rem; resize: vertical; display: block;
  font-family: ui-monospace, Menlo, monospace; font-size: var(--ax-font-size-label);
  padding: 0.5rem; border: 1px solid var(--ax-color-border-strong); border-radius: var(--ax-radius-control);
  background: var(--ax-color-surface-page); color: var(--ax-color-text-default);
}
#spec-ta[data-hidden] { display: none; }

/* Liveview */
/* Der Liveview-Inhalt bleibt LIGHT (Paper-Karte auf dunklem Chrome):
   der Designer sieht das Artefakt, wie es ausgeliefert wird. Der Toggle
   schaltet nur das Artefakt (data-theme auf dem Canvas), nie das Chrome. */
#canvas {
  min-block-size: 12rem;
  background: var(--ax-color-surface-page);
  color: var(--ax-color-text-default);
  border: 1px solid var(--ax-color-border-subtle);
  border-radius: var(--ax-radius-region);
  padding: var(--ax-space-inset-control);
}
.lv-bar { display: flex; align-items: center; gap: 0.5rem; justify-content: flex-end; margin-block-end: var(--ax-space-inline-control); }
#canvas [data-ax-path]:hover { outline: 1px dashed var(--ax-color-border-strong); outline-offset: 3px; cursor: pointer; }
#canvas [data-ax-selected] { outline: 2px solid var(--ax-color-focus-ring); outline-offset: 3px; }
.ax-plus {
  display: block; inline-size: 100%; margin-block: 2px;
  border: 1px dashed var(--ax-color-border-subtle); border-radius: var(--ax-radius-control);
  background: transparent; color: var(--ax-color-text-muted);
  font: inherit; font-size: var(--ax-font-size-label); line-height: 1.2;
  padding: 0.1rem; cursor: pointer; opacity: 0.45; transition: opacity .12s;
}
.ax-plus:hover, .ax-plus:focus-visible { opacity: 1; border-color: var(--ax-color-action-secondary-border-idle); color: var(--ax-color-action-secondary-fg-idle); }
.ax-plus:focus-visible { outline: 3px solid var(--ax-color-focus-ring); outline-offset: 1px; }
#stale-note { display: none; margin-block-end: var(--ax-space-inline-control); }
#stale-note[data-active] { display: block; }
#error-panel { display: none; margin-block-start: var(--ax-space-stack-control); }
#error-panel[data-active] { display: block; }
#error-panel ul { margin: 0; padding-inline-start: 1.1rem; }
#error-panel code { font-size: 0.85em; }

/* Palette */
#palette, #examples { max-inline-size: 34rem; inline-size: 92vw; border: 1px solid var(--ax-color-border-strong); border-radius: var(--ax-radius-region); padding: var(--ax-space-inset-control); }
#palette::backdrop, #examples::backdrop { background: rgba(0,0,0,.35); }
#palette input[type="search"] {
  font: inherit; inline-size: 100%; padding: 0.4rem 0.6rem; margin-block-end: var(--ax-space-inline-control);
  border: 1px solid var(--ax-color-border-strong); border-radius: var(--ax-radius-control);
}
.pal-card, .ex-card {
  inline-size: 100%; text-align: start; font: inherit; cursor: pointer;
  border: 1px solid var(--ax-color-border-subtle); border-radius: var(--ax-radius-control);
  background: var(--ax-color-surface-page); padding: 0.55rem 0.7rem; margin-block-end: 0.4rem;
}
.pal-card:hover, .pal-card:focus-visible, .ex-card:hover, .ex-card:focus-visible { border-color: var(--ax-color-action-secondary-border-idle); }
.pal-card b { font-family: ui-monospace, Menlo, monospace; }
.ex-card b { font-size: 1.02em; }
.pal-card .muted, .ex-card .muted { display: block; margin-block-start: 0.2rem; }
.muted { color: var(--ax-color-text-muted); font-size: var(--ax-font-size-label); }
.badge {
  display: inline-block; font-size: 0.72em; font-weight: 700; letter-spacing: .04em;
  padding: 0.05rem 0.4rem; border-radius: var(--ax-radius-control); margin-inline-start: 0.4rem;
  background: var(--ax-color-feedback-info-bg); color: var(--ax-color-feedback-info-fg);
}
.badge.carve { background: var(--ax-color-feedback-warning-bg); color: var(--ax-color-feedback-warning-fg); }

/* ---- Intent-Leiste + Verifikation (NN/g: Readback, Annahmen, Gate) ---- */
#intent-panel {
  padding: var(--ax-space-inline-control) var(--ax-space-inset-region) 0;
}
.intent-row { display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap; }
#intent-input {
  flex: 1; min-inline-size: 16rem; font: inherit;
  padding: var(--ax-space-inline-control) var(--ax-space-inset-control);
  border: 1px solid var(--ax-color-border-strong); border-radius: var(--ax-radius-control);
  background: var(--ax-color-surface-raised); color: var(--ax-color-text-default);
  /* Textarea, die eingeklappt wie ein Einzeiler wirkt - und in place waechst */
  display: block; resize: none; overflow: hidden;
  block-size: 2.75rem; line-height: 1.5;
}
#intent-input:focus-visible { outline: 3px solid var(--ax-color-focus-ring); outline-offset: 1px; }
@media (prefers-reduced-motion: no-preference) {
  #intent-input { transition: block-size 0.22s ease, font-size 0.22s ease; }
}
#key-details { font-size: var(--ax-font-size-label); color: var(--ax-color-text-muted); }
#key-details summary { cursor: pointer; }
#key-details input { font: inherit; font-size: var(--ax-font-size-label); padding: 0.25rem 0.4rem; border: 1px solid var(--ax-color-border-subtle); border-radius: var(--ax-radius-control); }
#intent-help[hidden], #verify-panel[hidden] { display: none; }
#intent-help { margin-block-start: var(--ax-space-inline-control); }
.ex-intent {
  font: inherit; font-size: var(--ax-font-size-label); cursor: pointer;
  border: 1px dashed var(--ax-color-border-subtle); border-radius: var(--ax-radius-control);
  background: var(--ax-color-surface-raised); padding: 0.2rem 0.55rem; margin: 0.15rem 0.25rem 0 0;
}
.ex-intent:hover, .ex-intent:focus-visible { border-color: var(--ax-color-action-secondary-border-idle); color: var(--ax-color-action-secondary-fg-idle); }
#verify-panel {
  margin-block-start: var(--ax-space-inline-control);
  background: var(--ax-color-surface-raised);
  border: 1px solid var(--ax-color-border-subtle);
  border-radius: var(--ax-radius-region); padding: var(--ax-space-inset-control);
}
#verify-panel h2 { margin: 0 0 var(--ax-space-inline-control); font-size: var(--ax-font-size-label); font-weight: 600; text-transform: uppercase; letter-spacing: .08em; color: var(--ax-color-text-muted); }
#verify-cols { display: grid; grid-template-columns: minmax(0,1fr) minmax(0,1fr); gap: var(--ax-space-stack-control); align-items: start; }
@media (max-width: 60rem) { #verify-cols { grid-template-columns: minmax(0,1fr); } }
#readback-list, #assumption-list, #repair-log { list-style: none; margin: 0; padding: 0; }
.rb-row { padding: 0.3rem 0.1rem; border-block-end: 1px solid var(--ax-color-border-subtle); font-size: var(--ax-font-size-label); }
.rb-row:last-child { border-block-end: 0; }
.rb-row[data-assumed] { background: var(--ax-color-feedback-warning-bg); }
.as-row { display: flex; gap: 0.5rem; align-items: start; padding: 0.3rem 0.1rem; font-size: var(--ax-font-size-label); }
.as-row input { inline-size: 1.05em; block-size: 1.05em; margin-block-start: 0.15em; accent-color: var(--ax-color-action-primary-bg-idle); }
.as-row input:focus-visible { outline: 3px solid var(--ax-color-focus-ring); outline-offset: 2px; }
.as-row .muted { display: block; }
#gate-note { margin: var(--ax-space-inline-control) 0 0; font-size: var(--ax-font-size-label); font-weight: 600; }
#gate-note[data-locked] { color: var(--ax-color-feedback-warning-fg); }
#gate-note:not([data-locked]) { color: var(--ax-color-feedback-success-fg); }
#repair-details { margin-block-start: var(--ax-space-inline-control); font-size: var(--ax-font-size-label); }
#repair-details summary { cursor: pointer; color: var(--ax-color-text-muted); }
#repair-log code { font-size: 0.9em; }
button[disabled][id^="btn-export"] { opacity: 0.45; cursor: not-allowed; }

/* ---- Token-Editor (Tokens · DTCG) ---- */
#token-editor[hidden] { display: none; }
#token-editor { block-size: 70vh; min-block-size: 24rem; overflow: auto; border: 1px solid var(--ax-color-border-strong); border-radius: var(--ax-radius-control); padding: var(--ax-space-inline-control); background: var(--ax-color-surface-page); }
.tok-bar { display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap; margin-block-end: var(--ax-space-inline-control); }
#token-groups > details { margin-block-end: var(--ax-space-inline-control); }
#token-groups summary { cursor: pointer; font-size: var(--ax-font-size-label); font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--ax-color-text-muted); padding-block: 0.3rem; }
.tok-row { display: flex; gap: 0.6rem; align-items: center; padding: 0.22rem 0.2rem; border-block-end: 1px solid var(--ax-color-border-subtle); font-size: var(--ax-font-size-label); }
.tok-row:last-child { border-block-end: 0; }
.tok-row[data-modified] { background: var(--ax-color-feedback-warning-bg); }
.tok-path { flex: 1; font-family: ui-monospace, Menlo, monospace; overflow-wrap: anywhere; }
.tok-alias { color: var(--ax-color-text-muted); }
.tok-row input[type="text"] { font: inherit; font-family: ui-monospace, Menlo, monospace; inline-size: 9rem; padding: 0.15rem 0.35rem; border: 1px solid var(--ax-color-border-subtle); border-radius: var(--ax-radius-control); background: var(--ax-color-surface-raised); color: var(--ax-color-text-default); }
.tok-row input[type="color"] { inline-size: 2.4rem; block-size: 1.6rem; padding: 0; border: 1px solid var(--ax-color-border-subtle); border-radius: var(--ax-radius-control); background: var(--ax-color-surface-raised); cursor: pointer; }
.tok-row input:focus-visible { outline: 3px solid var(--ax-color-focus-ring); outline-offset: 1px; }
.tok-row[data-invalid] { background: var(--ax-color-feedback-danger-bg); }
.tok-info {
  font: inherit; font-size: 0.72rem; font-weight: 700;
  inline-size: 1.35rem; block-size: 1.35rem; flex: none;
  border: 1px solid var(--ax-color-border-subtle); border-radius: 50%;
  background: var(--ax-color-surface-raised); color: var(--ax-color-text-accent);
  cursor: pointer;
}
.tok-info:hover, .tok-info[aria-expanded="true"] { border-color: var(--ax-color-action-secondary-border-idle); background: var(--ax-color-surface-tint); }
.tok-info:focus-visible { outline: 3px solid var(--ax-color-focus-ring); outline-offset: 1px; }
.tok-desc {
  margin: 0; padding: 0.35rem 0.5rem 0.5rem 0.7rem;
  border-inline-start: 3px solid var(--ax-color-border-accent);
  background: var(--ax-color-surface-raised);
  font-size: var(--ax-font-size-label); line-height: 1.5;
  color: var(--ax-color-text-muted);
}
.tok-desc[hidden] { display: none; }
.tok-row input[aria-invalid="true"] { border-color: var(--ax-color-danger-text); }
#token-contrast[hidden] { display: none; }
#token-contrast { margin-block-end: var(--ax-space-inline-control); }
#token-contrast ul { margin: 0.3rem 0 0; padding-inline-start: 1.1rem; font-size: var(--ax-font-size-label); }

/* ---- Verifikation AM Prototyp: der erfundene Inhalt selbst ist markiert
        und traegt den Bestaetigungs-Knopf - nicht nur eine Checkbox daneben. */
#canvas [data-ax-unverified] {
  outline: 2px dashed var(--ax-color-feedback-warning-fg);
  outline-offset: 4px;
}
#canvas [data-ax-assume] {
  background: var(--ax-color-feedback-warning-bg);
  box-shadow: 0 0 0 4px var(--ax-color-feedback-warning-bg);
  border-radius: 2px;
}
/* Interaktive Anker (Submit-Button, Select) nicht toenen - das frisst den
   Kontrast des Controls. Kontur statt Flaeche. */
#canvas [data-ax-assume-ctl] {
  outline: 2px dashed var(--ax-color-feedback-warning-fg);
  outline-offset: 3px;
}
#canvas [data-ax-hint] {
  outline: 3px solid var(--ax-color-feedback-warning-fg);
  outline-offset: 4px;
}
.ax-assume-btn {
  margin-inline-start: 0.5rem;
  padding: 0.16rem 0.55rem 0.2rem;
  font-family: inherit; font-size: 0.68rem; font-weight: 700; letter-spacing: 0.02em; line-height: 1;
  border: 1.5px dashed var(--ax-color-feedback-warning-fg);
  border-radius: 999px;
  background: var(--ax-color-surface-page);
  color: var(--ax-color-feedback-warning-fg);
  cursor: pointer;
  vertical-align: middle;
  inline-size: fit-content;
  justify-self: start;
  align-self: center;
}
.ax-assume-btn:hover, .ax-assume-btn:focus-visible {
  background: var(--ax-color-feedback-warning-fg);
  color: var(--ax-color-surface-page);
  border-style: solid;
}
#canvas [data-ax-settled] { animation: ax-settle 0.9s ease-out; }
@keyframes ax-settle {
  from { background-color: var(--ax-color-feedback-success-bg); box-shadow: 0 0 0 4px var(--ax-color-feedback-success-bg); }
}

/* ---- Intent-Expansion: die Leiste selbst morpht zum grossen Gespraechsfeld.
        Dialog-Pattern in place - Backdrop dimmt den Rest, aber der Fokus
        bleibt, wo er schon war: im selben Feld. Kein Modal, kein Teleport. ---- */
#intent-backdrop {
  position: fixed; inset: 0; z-index: 40;
  background: rgb(14 26 21 / 0.55);
}
#intent-backdrop[hidden] { display: none; }
#intent-panel { position: relative; }
/* Expandiert liegt die Buehne UEBER der Seite (kein Layout-Shift): der
   Surface-Wrapper wird absolut, ::before reserviert exakt die eingeklappte
   Hoehe im Fluss - darunter bewegt sich nichts. */
#intent-panel[data-expanded]::before,
#intent-panel[data-collapsing]::before {
  content: ""; display: block; block-size: var(--intent-reserve, 3.4rem);
}
/* data-collapsing: die Buehne bleibt waehrend der Schrumpf-Transition absolut
   (sonst schiebt die noch grosse Textarea den Hintergrund) - aber ohne
   Karten-Optik, damit sie schon wie die eingeklappte Leiste aussieht. */
#intent-panel[data-expanded] #intent-surface,
#intent-panel[data-collapsing] #intent-surface {
  position: absolute; inset-inline: 0; inset-block-start: 0; z-index: 50;
}
#intent-panel[data-expanded] #intent-surface {
  background: var(--ax-color-surface-raised);
  border: 1px solid var(--ax-color-border-subtle);
  border-radius: var(--ax-radius-region);
  padding: var(--ax-space-inset-region);
  max-block-size: calc(100vh - 6rem); overflow: auto;
}
#intent-panel[data-expanded] #intent-input {
  flex-basis: 100%;
  block-size: clamp(9rem, 26vh, 15rem);
  font-size: var(--ax-font-size-lede);
  overflow: auto; resize: vertical;
}
#intent-extras[hidden] { display: none; }
#intent-extras { margin-block-start: var(--ax-space-inline-control); }
#intent-extras > p { margin: 0 0 var(--ax-space-inline-control); max-inline-size: var(--ax-font-measure-prose); }
.extras-row {
  display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap;
  margin-block-start: var(--ax-space-inline-control);
}
/* Sinnstiftende Einstiegspunkte: Registry nach Zweck, gross und lesbar */
#pattern-entry { margin-block-start: var(--ax-space-stack-control); }
#pattern-entry > h3 { margin: 0 0 0.2rem; font-size: var(--ax-font-size-title); }
#pattern-entry > p { margin: 0 0 var(--ax-space-inline-control); max-inline-size: 52rem; }
.pat-grid {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(19rem, 1fr));
  gap: var(--ax-space-inline-control); align-items: start;
}
.pat-cat {
  border: 1px solid var(--ax-color-border-subtle); border-radius: var(--ax-radius-region);
  background: var(--ax-color-surface-page); padding: var(--ax-space-inset-control);
}
.pat-cat > h4 { margin: 0 0 0.15rem; font-size: var(--ax-font-size-body); }
.pat-cat > p { margin: 0 0 0.5rem; }
.pat-chip {
  font: inherit; font-size: var(--ax-font-size-label); cursor: pointer;
  border: 1px dashed var(--ax-color-border-subtle); border-radius: var(--ax-radius-control);
  background: var(--ax-color-surface-raised); padding: 0.25rem 0.55rem; margin: 0 0.3rem 0.3rem 0;
  display: inline-flex; align-items: baseline; gap: 0.4rem;
}
.pat-chip:hover, .pat-chip:focus-visible { border-color: var(--ax-color-action-secondary-border-idle); color: var(--ax-color-action-secondary-fg-idle); }
.pat-chip:focus-visible { outline: 3px solid var(--ax-color-focus-ring); outline-offset: 1px; }
.pat-chip b { font-weight: 600; }
.pat-chip .badge { font-size: 0.62rem; }

/* ---- APG-Anker ---- */
#apg-anchor { margin: 0 0 var(--ax-space-inline-control); }
#apg-anchor a { color: var(--ax-color-text-accent); }
#canvas ds-combobox::after {
  content: "W3C APG";
  position: absolute;
  inset-block-start: -0.5rem;
  inset-inline-end: 0;
  font-size: 0.62rem; font-weight: 700; letter-spacing: 0.05em;
  padding: 0.05rem 0.35rem;
  border-radius: var(--ax-radius-control);
  background: var(--ax-color-feedback-warning-bg);
  color: var(--ax-color-feedback-warning-fg);
}
</style>
</head>
<body>
<header>
  <h1 class="brand">${wordmarkSvg({ height: 26, coral: BRAND.coralNeon, teal: BRAND.tealNeon, ink: BRAND.inkOnDark })}<span>Studio</span></h1>
  <nav class="site-nav" aria-label="Bereiche">
    <a href="./index.html">landing</a>
    <a href="./components.html">komponenten</a>
    <a href="./tokens.html">tokens · dtcg</a>
  </nav>
  <span id="status" role="status">bereit</span>
  <span style="flex:1"></span>
  <button ds-button="ghost" type="button" id="btn-new">Neu</button>
  <button ds-button="ghost" type="button" id="btn-example">Beispiele</button>
  <button ds-button="secondary" type="button" id="btn-export-spec">Spec ↓</button>
  <button ds-button="secondary" type="button" id="btn-export-markup">Markup ↓</button>
  <button ds-button="primary" type="button" id="btn-export-pen">Pen ↓</button>
</header>

<div id="intent-backdrop" hidden></div>
<section id="intent-panel" aria-label="Intent">
  <div id="intent-surface">
  <div class="intent-row">
    <label for="intent-input" class="muted">Intent</label>
    <textarea id="intent-input" rows="1" placeholder="z. B. Kontaktformular mit Name, E-Mail und Nachricht"></textarea>
    <button ds-button="primary" type="button" id="btn-intent">Verstehen</button>
    <span id="intent-mode" class="muted" role="status">Demo-Parser · deterministisch, kein Modell</span>
    <details id="key-details">
      <summary>Echtes Modell verwenden</summary>
      <label>Anthropic-Key <input id="api-key" type="password" autocomplete="off" placeholder="sk-ant-…"></label>
      <span class="muted">Bleibt nur im Speicher dieser Seite – kein Storage, kein Cookie.</span>
    </details>
  </div>
  <div id="intent-extras" hidden>
    <p class="muted">Beschreib in deinen Worten, was entstehen soll – mehrzeilig, so ausführlich du magst. Das System liest zurück, was es verstanden hat; du bestätigst seine Annahmen direkt in der Vorschau. Strg/⌘+Enter versteht, Escape schließt.</p>
    <div id="new-examples"></div>
    <div id="pattern-entry">
      <h3>Oder gezielt zu einem Pattern</h3>
      <p class="muted">Die ganze Registry, nach Zweck gruppiert. Jede Karte startet das Pattern in gültigem Kontext – die Governance-Kette (wer darf worin stehen) wird automatisch mitgebaut. Das Fundament steht an jedem Chip: natives HTML oder W3C-APG-Carve-out.</p>
      <div class="pat-grid" id="pattern-categories"></div>
    </div>
    <div class="extras-row">
      <span style="flex:1"></span>
      <button ds-button="ghost" type="button" id="btn-new-empty">Leer starten</button>
    </div>
  </div>
  </div>
  <div id="intent-help" hidden>
    <div ds-alert="info"><p ds-title>Nicht verstanden – und zwar ehrlich</p><p>Der Demo-Parser rät nicht. Beispiele zum Anklicken:</p></div>
    <div id="intent-examples"></div>
  </div>
  <div id="verify-panel" hidden aria-label="Verifikation">
    <div id="verify-cols">
      <div>
        <h2>Was ich verstanden habe</h2>
        <ul id="readback-list"></ul>
      </div>
      <div>
        <h2>Annahmen – prüfe sie in der Vorschau</h2>
        <ul id="assumption-list"></ul>
        <p id="gate-note" role="status"></p>
        <details id="repair-details" hidden>
          <summary>Reparatur-Protokoll</summary>
          <ul id="repair-log"></ul>
        </details>
      </div>
    </div>
  </div>
</section>

<div class="studio">
  <section class="panel" id="code-panel">
    <div class="code-tabs" role="tablist" aria-label="Code-Ansichten">
      <button role="tab" id="ctab-spec" aria-selected="true" aria-controls="monaco-host">Spec · JSON</button>
      <button role="tab" id="ctab-markup" aria-selected="false" aria-controls="monaco-host">Markup · HTML</button>
      <button role="tab" id="ctab-tokens" aria-selected="false" aria-controls="token-editor">Tokens · DTCG</button>
      <span id="editor-state">Editor lädt…</span>
    </div>
    <div id="monaco-host"></div>
    <textarea id="spec-ta" aria-label="Spec als JSON" spellcheck="false"></textarea>
    <div id="token-editor" hidden>
      <div class="tok-bar">
        <button ds-button="secondary" type="button" id="btn-token-export">DTCG-Diff ↓</button>
        <button ds-button="ghost" type="button" id="btn-token-desc" aria-pressed="false">Beschreibungen</button>
        <button ds-button="ghost" type="button" id="btn-token-reset">Zurücksetzen</button>
        <span id="token-state" class="muted" role="status"></span>
      </div>
      <div id="token-contrast" hidden aria-live="polite"></div>
      <div id="token-groups"></div>
    </div>
    <div style="margin-block-start:0.5rem; display:flex; gap:0.5rem; align-items:center;">
      <button ds-button="secondary" type="button" id="btn-apply-spec">Übernehmen</button>
      <span class="muted">Markup-Tab zeigt das plain-HTML, das Designer und Browser wirklich bekommen.</span>
    </div>
  </section>

  <section class="panel">
    <h2>Liveview – klick springt zur Spec-Zeile, (+) fügt ein</h2>
    <p id="apg-anchor" class="muted">Klick auf ein Element zeigt sein Fundament: natives HTML oder W3C-APG-Pattern (Carve-out). Weitere APG-Kandidaten – Tree, Grid, Tabs – folgen demselben Mechanismus.</p>
    <div id="stale-note"><div ds-alert="warning"><p>Spec aktuell ungültig – der Liveview zeigt den letzten gültigen Stand. Details unten.</p></div></div>
    <div class="lv-bar">
      <span class="muted">Artefakt-Theme:</span>
      <button ds-button="ghost" type="button" id="btn-artifact-theme" aria-pressed="false">dark ansehen</button>
    </div>
    <div id="canvas" data-theme="light" aria-label="Vorschau"></div>
    <div class="panel" id="error-panel" aria-live="polite">
      <h2>Validierung – harter Fail vor jedem Rendering</h2>
      <div ds-alert="danger"><div id="error-list"></div></div>
    </div>
  </section>
</div>

<dialog id="palette" aria-label="Pattern einfügen">
  <h2 style="margin:0 0 0.5rem; font-size:1rem;">Einfügen <span class="muted" id="palette-where"></span></h2>
  <input type="search" id="palette-search" placeholder="Pattern suchen…" aria-label="Pattern suchen">
  <div id="palette-cards"></div>
  <form method="dialog" style="margin-block-start:0.5rem"><button ds-button="ghost">Abbrechen</button></form>
</dialog>

<dialog id="examples" aria-label="Beispiel laden">
  <h2 style="margin:0 0 0.5rem; font-size:1rem;">Beispiel laden <span class="muted">– ersetzt die aktuelle Spec</span></h2>
  <div id="example-cards"></div>
  <form method="dialog" style="margin-block-start:0.5rem"><button ds-button="ghost">Abbrechen</button></form>
</dialog>

<script type="application/json" id="registry-data">${registryJson}</script>
<script type="application/json" id="examples-data">${examplesJson}</script>
<script type="application/json" id="schema-data">${specSchemaJson}</script>

<script>
/* ================= Expander (identischer Code wie Build-Time) ================= */
${expander}

/* ================= Intent-Verifikation: dieselben Module wie in den Tests ================= */
${demoParserSource}
${provenanceSource}
${readbackSource}
${repairSource}
${intentSource}
${tokenOverridesSource}
${markSource}

/* ================= Runtime (Delegation + ds-combobox-Carve-out) ================= */
${runtime}

/* ================= Pen-Builder (fuer den Pen-Export) ================= */
${penSource}

/* ================= Studio ================= */
(function () {
"use strict";
const registry = JSON.parse(document.getElementById("registry-data").textContent);
const PATTERN_NAMES = Object.keys(registry.patterns);
const TOKENS_CSS = ${JSON.stringify(tokensCss)};
const COMPONENTS_CSS = ${JSON.stringify(componentsCss)};
const RUNTIME_JS = ${JSON.stringify(runtime)};

const $ = id => document.getElementById(id);
const SPEC_SCHEMA = JSON.parse(document.getElementById("schema-data").textContent);
const EXAMPLES = JSON.parse(document.getElementById("examples-data").textContent);
/* Tiefe Kopie ohne structuredClone: das Studio laeuft auch in jsdom (Tests)
   und in aelteren Browsern – JSON reicht, Specs sind reine Daten. */
const cloneSpec = s => JSON.parse(JSON.stringify(s));
const state = {
  spec: cloneSpec(EXAMPLES[0].spec),
  lastGoodHtml: "",
  /* Intent-Sitzung (docs/intent-verifikation.md): null = kein Gate. Sonst
     { text, assumptions: [{ path, segs, text, reason, verified, baseline }] }.
     baseline ist der Spec-Wert zum Zeitpunkt der Interpretation – weicht der
     aktuelle Wert ab, hat der Intentgeber den Pfad angefasst (touch = verify). */
  intent: null
};

/* ---------- Spec-Navigation ---------- */
const getNode = path => path.reduce((n, i) => n.children[i], state.spec);
const walkSpec = (node, path, out) => {
  out.push({ node, path });
  (node.children ?? []).forEach((c, i) => walkSpec(c, [...path, i], out));
  return out;
};
const pathToJsonPath = path => "$" + path.map(i => ".children[" + i + "]").join("");

/* ---------- Kontrakt-getriebene Sample-Specs ---------- */
function usedNames() {
  const names = new Set();
  for (const { node } of walkSpec(state.spec, [], [])) if (node.attrs && node.attrs.name) names.add(node.attrs.name);
  return names;
}
function freshName(base) {
  const names = usedNames();
  if (!names.has(base)) return base;
  let i = 2; while (names.has(base + "-" + i)) i++;
  return base + "-" + i;
}
function sampleSpecFor(pattern) {
  const def = registry.patterns[pattern];
  const spec = { pattern };
  const attrs = {};
  for (const [name, aDef] of Object.entries(def.spec.attrs ?? {})) {
    if (!aDef.required) continue;
    attrs[name] = aDef.enum ? (aDef.default ?? aDef.enum[0])
      : aDef.type === "boolean" ? false
      : name === "name" ? freshName("feld")
      : aDef.sample !== undefined ? aDef.sample : "text";
  }
  if (Object.keys(attrs).length) spec.attrs = attrs;
  const slots = {};
  for (const [name, sDef] of Object.entries(def.spec.slots ?? {})) {
    if (!sDef.required) continue;
    slots[name] = sDef.type === "options"
      ? Array.from({ length: Math.max(sDef.min ?? 1, 2) }, (_, i) => ({ value: "option-" + (i + 1), label: "Option " + (i + 1) }))
      : name === "label" ? "Neues Feld" : name === "title" ? "Neuer Abschnitt" : name === "submitLabel" ? "Absenden" : name === "content" ? "Hinweistext." : "Text";
  }
  if (Object.keys(slots).length) spec.slots = slots;
  const childDef = def.spec.children;
  if (childDef && childDef.allowed !== false && (childDef.min ?? 0) > 0) {
    const child = childDef.allowed.includes("*") ? "alert" : childDef.allowed[0];
    spec.children = [sampleSpecFor(child)];
  }
  return spec;
}

/* ---------- Code-Panel: Monaco (cdnjs) mit Textarea-Fallback ---------- */
function serializeWithMap(root) {
  const out = [];
  const lineOf = {};
  function ser(v, path, indent, keyPrefix) {
    const pad = " ".repeat(indent);
    lineOf[path] = out.length + 1;
    if (Array.isArray(v)) {
      if (!v.length) { out.push(pad + keyPrefix + "[]"); return; }
      out.push(pad + keyPrefix + "[");
      v.forEach((item, i) => {
        ser(item, path + "[" + i + "]", indent + 2, "");
        if (i < v.length - 1) out[out.length - 1] += ",";
      });
      out.push(pad + "]");
    } else if (v && typeof v === "object") {
      const keys = Object.keys(v);
      if (!keys.length) { out.push(pad + keyPrefix + "{}"); return; }
      out.push(pad + keyPrefix + "{");
      keys.forEach((k, i) => {
        ser(v[k], path + "." + k, indent + 2, JSON.stringify(k) + ": ");
        if (i < keys.length - 1) out[out.length - 1] += ",";
      });
      out.push(pad + "}");
    } else {
      out.push(pad + keyPrefix + JSON.stringify(v));
    }
  }
  ser(root, "$", 0, "");
  return { text: out.join("\\n"), lineOf };
}

const editor = { monaco: null, ed: null, model: null, markupModel: null, view: "spec", syncing: false, markupText: "", taStash: null, lineOf: null };

function specTextFromEditor() {
  if (editor.monaco) return editor.model.getValue();
  return editor.view === "markup" ? (editor.taStash ?? "") : $("spec-ta").value;
}
function nearestLine(lineOf, path) {
  let p = path;
  while (p && p !== "$" && !(p in lineOf)) {
    const m = /^(.*)(\\.[\\w-]+|\\[\\d+\\])$/.exec(p);
    p = m ? m[1] : "$";
  }
  return lineOf[p] ?? lineOf["$"] ?? 1;
}
function setMarkers(errors, exact) {
  if (!editor.monaco) return;
  editor.monaco.editor.setModelMarkers(editor.model, "axds", errors.map(e => {
    const line = exact && editor.lineOf ? nearestLine(editor.lineOf, e.path) : 1;
    return {
      severity: editor.monaco.MarkerSeverity.Error,
      message: "[" + e.code + "] " + e.path + " – " + e.message,
      startLineNumber: line, startColumn: 1, endLineNumber: line, endColumn: 300
    };
  }));
}
function syncSpecEditor(errors) {
  const { text, lineOf } = serializeWithMap(state.spec);
  editor.lineOf = lineOf;
  const current = specTextFromEditor();
  let sameSpec = false;
  try { sameSpec = JSON.stringify(JSON.parse(current)) === JSON.stringify(state.spec); } catch {}
  if (!sameSpec) {
    editor.syncing = true;
    if (editor.monaco) editor.model.setValue(text);
    else if (editor.view === "markup") editor.taStash = text;
    else $("spec-ta").value = text;
    editor.syncing = false;
  }
  setMarkers(errors, !sameSpec || current === text);
}
function syncMarkupEditor(html) {
  editor.markupText = html;
  if (editor.monaco) editor.markupModel.setValue(html);
  else if (editor.view === "markup") $("spec-ta").value = html;
}
function applySpecText(text) {
  try {
    state.spec = JSON.parse(text);
    render();
  } catch (e) {
    showErrors([{ code: "json.parse", path: "$", message: e.message }]);
    if (editor.monaco) setMarkers([{ code: "json.parse", path: "$", message: e.message }], false);
  }
}
function revealPath(path) {
  const jsonPath = pathToJsonPath(path);
  selectCodeTab("spec");
  if (editor.monaco && editor.lineOf) {
    const line = nearestLine(editor.lineOf, jsonPath);
    editor.ed.revealLineInCenter(line);
    editor.ed.setPosition({ lineNumber: line, column: 1 });
    editor.ed.focus();
  }
}
function selectCodeTab(which) {
  editor.view = which;
  for (const t of ["spec", "markup", "tokens"]) $("ctab-" + t).setAttribute("aria-selected", String(which === t));
  const tokensActive = which === "tokens";
  $("token-editor").hidden = !tokensActive;
  if (tokensActive) {
    if (editor.monaco) $("monaco-host").removeAttribute("data-active");
    $("spec-ta").setAttribute("data-hidden", "");
    renderTokenEditor();
    return;
  }
  if (editor.monaco) {
    $("monaco-host").setAttribute("data-active", "");
    $("spec-ta").setAttribute("data-hidden", "");
    editor.ed.setModel(which === "spec" ? editor.model : editor.markupModel);
    editor.ed.updateOptions({ readOnly: which === "markup" });
  } else {
    const ta = $("spec-ta");
    ta.removeAttribute("data-hidden");
    if (which === "markup") { if (editor.taStash === null) editor.taStash = ta.value; ta.value = editor.markupText; ta.readOnly = true; }
    else { if (editor.taStash !== null) ta.value = editor.taStash; editor.taStash = null; ta.readOnly = false; }
  }
}
$("ctab-spec").addEventListener("click", () => selectCodeTab("spec"));
$("ctab-markup").addEventListener("click", () => selectCodeTab("markup"));
$("ctab-tokens").addEventListener("click", () => selectCodeTab("tokens"));

const MONACO_BASE = "https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.45.0/min";
(function bootMonaco() {
  const s = document.createElement("script");
  s.src = MONACO_BASE + "/vs/loader.min.js";
  s.onload = () => {
    window.require.config({ paths: { vs: MONACO_BASE + "/vs" } });
    window.MonacoEnvironment = {
      getWorkerUrl: () => URL.createObjectURL(new Blob(
        ["self.MonacoEnvironment={baseUrl:'" + MONACO_BASE + "/'};importScripts('" + MONACO_BASE + "/vs/base/worker/workerMain.js');"],
        { type: "text/javascript" }
      ))
    };
    window.require(["vs/editor/editor.main"], () => {
      editor.monaco = window.monaco;
      $("monaco-host").setAttribute("data-active", "");
      $("spec-ta").setAttribute("data-hidden", "");
      editor.model = window.monaco.editor.createModel($("spec-ta").value, "json");
      editor.markupModel = window.monaco.editor.createModel(editor.markupText, "html");
      /* Monaco-Theme aus den dark.-Semantics des Dokuments - per
         getComputedStyle gelesen, nie als Roh-Hex im Chrome. */
      const cssVar = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim().replace("#", "");
      window.monaco.editor.defineTheme("axds-dark", {
        base: "vs-dark", inherit: true,
        rules: [
          { token: "string", foreground: cssVar("--ax-p-color-coral-300") },
          { token: "key", foreground: cssVar("--ax-p-color-teal-neon") },
          { token: "type", foreground: cssVar("--ax-p-color-teal-neon") },
          { token: "number", foreground: cssVar("--ax-p-color-teal-300") }
        ],
        colors: {
          "editor.background": "#" + cssVar("--ax-color-surface-code"),
          "editor.foreground": "#" + cssVar("--ax-color-text-oncode"),
          "editorLineNumber.foreground": "#" + cssVar("--ax-p-color-neutral-500")
        }
      });
      editor.ed = window.monaco.editor.create($("monaco-host"), {
        model: editor.model, minimap: { enabled: false }, automaticLayout: true,
        fontSize: 12, scrollBeyondLastLine: false, fixedOverflowWidgets: true,
        theme: "axds-dark"
      });
      let debounce = null;
      editor.model.onDidChangeContent(() => {
        if (editor.syncing) return;
        clearTimeout(debounce);
        debounce = setTimeout(() => applySpecText(editor.model.getValue()), 400);
      });
      $("editor-state").textContent = "Monaco · Fehler als Marker";
      render();
    });
  };
  s.onerror = () => { $("editor-state").textContent = "Fallback-Editor (Monaco-CDN nicht erreichbar)"; };
  document.head.append(s);
  setTimeout(() => { if (!editor.monaco) $("editor-state").textContent = "Fallback-Editor"; }, 4000);
})();

/* ---------- Liveview: Rendering + Dekoration ---------- */
function render() {
  const errors = validate(state.spec, registry);
  showErrors(errors);
  syncSpecEditor(errors);
  syncVerification();
  if (errors.length) {
    $("stale-note").setAttribute("data-active", "");
    $("status").setAttribute("data-invalid", "");
    $("status").textContent = errors.length + " Validierungsfehler";
    return;
  }
  $("stale-note").removeAttribute("data-active");
  $("status").removeAttribute("data-invalid");
  const html = expand(state.spec, registry);
  state.lastGoodHtml = html;
  syncMarkupEditor(html);
  $("status").textContent = "gültig · " + PATTERN_NAMES.length + " Patterns · Hash " + registry.contentHash;
  const canvas = $("canvas");
  canvas.innerHTML = html;
  decorate(canvas);
  applyVerificationMarks();
}

/* Kanonische Elemente in DFS-Reihenfolge = Spec-DFS. Marker ist das
   ds-<pattern>-ATTRIBUT auf nativem HTML (bzw. <ds-combobox> als Carve-out).
   Einzige Template-Ausnahme: der form-eigene Submit ([ds-button] im form). */
function patternOf(el) {
  const tag = el.tagName.toLowerCase();
  for (const p of PATTERN_NAMES) {
    if (tag === "ds-" + p) return p;
    if (el.hasAttribute && el.hasAttribute("ds-" + p)) return p;
  }
  return null;
}
function specElements(canvas) {
  return [...canvas.querySelectorAll("*")].filter(el => {
    const p = patternOf(el);
    if (!p) return false;
    if (p === "button" && el.closest("form[ds-form]")) return false;
    return true;
  });
}

function decorate(canvas) {
  const flat = walkSpec(state.spec, [], []);
  const els = specElements(canvas);
  els.forEach((el, i) => {
    if (!flat[i]) return;
    el.dataset.axPath = JSON.stringify(flat[i].path);
    el.dataset.axPattern = flat[i].node.pattern;
    el.addEventListener("click", e => {
      if (e.target.closest(".ax-plus")) return;
      e.stopPropagation(); e.preventDefault();
      for (const other of canvas.querySelectorAll("[data-ax-selected]")) other.removeAttribute("data-ax-selected");
      el.setAttribute("data-ax-selected", "");
      showApgAnchor(el.dataset.axPattern);
      revealPath(JSON.parse(el.dataset.axPath));
    });
  });
  flat.forEach(({ node, path }, i) => {
    const def = registry.patterns[node.pattern];
    const childDef = def.spec.children;
    if (!childDef || childDef.allowed === false) return;
    const el = els[i];
    if (!el) return;
    const kids = node.children ?? [];
    const kidEls = kids.map((_, k) => els[flat.findIndex(f => JSON.stringify(f.path) === JSON.stringify([...path, k]))]);
    kidEls.forEach((kidEl, k) => { if (kidEl) kidEl.insertAdjacentElement("beforebegin", plusButton(path, k)); });
    const last = kidEls[kidEls.length - 1];
    if (last) last.insertAdjacentElement("afterend", plusButton(path, kids.length));
    else {
      const submit = el.querySelector(":scope > [ds-button]");
      el.insertBefore(plusButton(path, 0), submit ?? null);
    }
  });
}

function plusButton(parentPath, index) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "ax-plus";
  b.textContent = "+";
  b.setAttribute("aria-label", "Einfügen in " + getNode(parentPath).pattern + " an Position " + (index + 1));
  b.addEventListener("click", e => { e.stopPropagation(); e.preventDefault(); openPalette(parentPath, index); });
  return b;
}

/* ---------- Palette: Governance = Angebot, Vertraege = IntelliSense ---------- */
let paletteTarget = null;
function allowedAt(parentPath) {
  const def = registry.patterns[getNode(parentPath).pattern];
  const allowed = def.spec.children.allowed;
  return allowed.includes("*") ? PATTERN_NAMES : allowed;
}
function openPalette(parentPath, index) {
  paletteTarget = { parentPath, index };
  $("palette-where").textContent = "in \\u201E" + getNode(parentPath).pattern + "\\u201C · nur was die Registry hier erlaubt";
  $("palette-search").value = "";
  renderPaletteCards("");
  const dlg = $("palette");
  if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
}
function renderPaletteCards(query) {
  const box = $("palette-cards");
  box.textContent = "";
  const q = query.trim().toLowerCase();
  for (const name of allowedAt(paletteTarget.parentPath)) {
    const def = registry.patterns[name];
    if (q && !(name + " " + def.description).toLowerCase().includes(q)) continue;
    const card = document.createElement("button");
    card.type = "button";
    card.className = "pal-card";
    card.dataset.pattern = name;
    const b = document.createElement("b"); b.textContent = name;
    card.append(b);
    if (def.a11y && def.a11y.carveOut) {
      const badge = document.createElement("span"); badge.className = "badge carve"; badge.textContent = "ARIA-CARVE-OUT";
      card.append(badge);
    } else if (def.a11y && def.a11y.native) {
      const badge = document.createElement("span"); badge.className = "badge"; badge.textContent = "nativ: " + def.a11y.native;
      card.append(badge);
    }
    const desc = document.createElement("span"); desc.className = "muted"; desc.textContent = def.description;
    card.append(desc);
    const guarantees = ((def.a11y && def.a11y.constraints) || []).map(c => c.message);
    if (guarantees.length) {
      const g = document.createElement("span"); g.className = "muted";
      g.textContent = "Erzwingt: " + guarantees.join(" · ");
      card.append(g);
    }
    card.addEventListener("click", () => {
      const parent = getNode(paletteTarget.parentPath);
      parent.children = parent.children ?? [];
      parent.children.splice(paletteTarget.index, 0, sampleSpecFor(name));
      const dlg = $("palette");
      if (dlg.close) dlg.close(); else dlg.removeAttribute("open");
      render();
      revealPath([...paletteTarget.parentPath, paletteTarget.index]);
    });
    box.append(card);
  }
  if (!box.children.length) {
    const p = document.createElement("p"); p.className = "muted"; p.textContent = "Kein Treffer.";
    box.append(p);
  }
}
$("palette-search").addEventListener("input", e => renderPaletteCards(e.target.value));

/* ---------- Validierung ---------- */
function showErrors(errors) {
  const panel = $("error-panel");
  const listBox = $("error-list");
  listBox.textContent = "";
  if (!errors.length) { panel.removeAttribute("data-active"); return; }
  const ul = document.createElement("ul");
  for (const e of errors) {
    const li = document.createElement("li");
    const code = document.createElement("code"); code.textContent = "[" + e.code + "] " + e.path;
    li.append(code, document.createTextNode(" – " + e.message));
    ul.append(li);
  }
  listBox.append(ul);
  panel.setAttribute("data-active", "");
}

/* ---------- APG-Anker: das Fundament jedes Elements, sichtbar ---------- */
const APG_DEFAULT = "Klick auf ein Element zeigt sein Fundament: natives HTML oder W3C-APG-Pattern (Carve-out). Weitere APG-Kandidaten – Tree, Grid, Tabs – folgen demselben Mechanismus.";
function showApgAnchor(pattern) {
  const anchor = $("apg-anchor");
  anchor.textContent = "";
  const def = registry.patterns[pattern];
  if (!def) { anchor.textContent = APG_DEFAULT; return; }
  const strong = document.createElement("strong");
  if (def.a11y && def.a11y.carveOut) {
    strong.textContent = "„" + pattern + "“ · ARIA-CARVE-OUT nach ";
    anchor.appendChild(strong);
    const apg = def.a11y.carveOut.apg;
    if (apg && apg.url) {
      const a = document.createElement("a");
      a.href = apg.url;
      a.target = "_blank";
      a.rel = "noreferrer";
      a.textContent = "W3C APG: " + apg.name;
      anchor.appendChild(a);
    } else {
      anchor.appendChild(document.createTextNode("W3C APG"));
    }
    const managed = (def.a11y.carveOut.runtimeManaged || []).slice(0, 4).join(", ");
    anchor.appendChild(document.createTextNode(" – Runtime managt: " + managed + ". Ohne JS: " + (def.a11y.carveOut.noJsFallback || "")));
  } else {
    strong.textContent = "„" + pattern + "“ · natives Fundament: ";
    anchor.appendChild(strong);
    anchor.appendChild(document.createTextNode((def.a11y && def.a11y.native ? def.a11y.native : "?") + " – Semantik kommt vom Element, kein ARIA-Pattern nötig."));
  }
}

/* ---------- Intent-Flow: Readback, Annahmen, Export-Gate ---------- */

function setExportLock(open) {
  const locked = open > 0;
  for (const id of ["btn-export-spec", "btn-export-markup", "btn-export-pen"]) $(id).disabled = locked;
  const note = $("gate-note");
  if (!state.intent) { note.textContent = ""; note.removeAttribute("data-locked"); return; }
  if (locked) {
    note.setAttribute("data-locked", "");
    note.textContent = open + " Annahme(n) unbestätigt – Exporte gesperrt. Jede ist in der Vorschau markiert: »stimmt so« direkt am Element bestätigt sie.";
  } else {
    note.removeAttribute("data-locked");
    note.textContent = "Alle Annahmen bestätigt – Exporte frei.";
  }
}

function exportsLocked() {
  return !!(state.intent && state.intent.assumptions.some(a => !a.verified));
}

/* Annahme-Segs -> Element-Pfad im Canvas (nur children-Indizes). */
function nodePathFromSegs(segs) {
  const out = [];
  for (let i = 0; i < segs.length; i++) {
    if (segs[i] === "children" && typeof segs[i + 1] === "number") out.push(segs[++i]);
  }
  return out;
}
function canvasElementFor(nodePath) {
  return $("canvas").querySelector("[data-ax-path='" + JSON.stringify(nodePath) + "']");
}

/* Wo genau sitzt eine Annahme im Prototyp? Nicht (nur) das Element - der
   konkrete ERFUNDENE INHALT: der geratene Titel ist die h2, das geratene
   Submit-Label der Button, die vermutete Pflicht das Label des Felds.
   Damit haben auch Wurzel-Annahmen (Titel, Submit) einen sichtbaren Ort. */
function assumptionAnchor(a) {
  const host = canvasElementFor(nodePathFromSegs(a.segs));
  if (!host) return null;
  const tail = a.segs[a.segs.length - 1];
  if (tail === "title") return host.querySelector(":scope > h2") || host;
  if (tail === "submitLabel") return host.querySelector(":scope > [ds-button]") || host;
  if (tail === "required") return host.querySelector("label") || host;
  if (tail === "options") return host.querySelector("select, fieldset") || host;
  return host;
}

/**
 * Die Quittung passiert AM Prototyp (NN/g: verify at the point of the
 * element): Der erfundene Inhalt ist markiert und traegt einen
 * "stimmt so"-Knopf. Bestaetigen veraendert sichtbar genau diese Stelle -
 * Markierung weg, kurzes Aufleuchten, ein Schloss weniger am Export.
 * Bewusst NICHT ausgeblendet - verifizieren kann man nur, was man sieht.
 * Die Checkbox-Liste bleibt als Inventar; beide Wege teilen denselben Zustand.
 */
function applyVerificationMarks() {
  const canvas = $("canvas");
  for (const el of canvas.querySelectorAll("[data-ax-unverified]")) el.removeAttribute("data-ax-unverified");
  for (const el of canvas.querySelectorAll("[data-ax-assume]")) el.removeAttribute("data-ax-assume");
  for (const el of canvas.querySelectorAll("[data-ax-assume-ctl]")) el.removeAttribute("data-ax-assume-ctl");
  for (const b of canvas.querySelectorAll(".ax-assume-btn")) b.remove();
  if (!state.intent) return;
  for (const a of state.intent.assumptions) {
    if (a.verified) continue;
    const np = nodePathFromSegs(a.segs);
    if (np.length) {
      const el = canvasElementFor(np);
      if (el) el.setAttribute("data-ax-unverified", "");
    }
    const anchor = assumptionAnchor(a);
    if (!anchor) continue;
    const interactive = /^(BUTTON|SELECT|INPUT|TEXTAREA)$/.test(anchor.tagName);
    anchor.setAttribute(interactive ? "data-ax-assume-ctl" : "data-ax-assume", "");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "ax-assume-btn";
    btn.textContent = "stimmt so";
    btn.title = a.text + " – " + a.reason;
    btn.setAttribute("aria-label", "Annahme bestätigen: " + a.text + " (" + a.reason + ")");
    btn.addEventListener("click", e => {
      e.preventDefault(); e.stopPropagation();
      a.verified = true;
      anchor.setAttribute("data-ax-settled", "");
      anchor.addEventListener("animationend", () => anchor.removeAttribute("data-ax-settled"), { once: true });
      syncVerification(); applyVerificationMarks();
    });
    /* Kein Knopf IM Knopf: an interaktiven Ankern haengt der Chip daneben. */
    if (interactive) anchor.insertAdjacentElement("afterend", btn);
    else anchor.appendChild(btn);
  }
}

/** Nach jedem Render: touch = verify, dann Readback + Annahmen + Gate neu zeichnen. */
function syncVerification() {
  const s = state.intent;
  if (!s) { $("verify-panel").hidden = true; setExportLock(0); return; }

  for (const a of s.assumptions) {
    if (!a.verified && JSON.stringify(getAtSegs(state.spec, a.segs)) !== a.baseline) a.verified = true;
  }

  $("verify-panel").hidden = false;
  const openPaths = s.assumptions.filter(a => !a.verified).map(a => a.path);

  const list = $("readback-list");
  list.textContent = "";
  for (const r of readbackRows(state.spec, registry)) {
    const li = document.createElement("li");
    li.className = "rb-row";
    if (openPaths.some(p => p === r.path || p.startsWith(r.path + "."))) li.setAttribute("data-assumed", "");
    li.textContent = r.text + " ";
    for (const f of r.flags) {
      const b = document.createElement("span");
      b.className = "badge" + (f === "Carve-out" ? " carve" : "");
      b.textContent = f;
      li.appendChild(b);
    }
    list.appendChild(li);
  }

  const al = $("assumption-list");
  al.textContent = "";
  for (const a of s.assumptions) {
    const li = document.createElement("li");
    li.className = "as-row";
    const label = document.createElement("label");
    label.style.display = "flex"; label.style.gap = "0.5rem"; label.style.alignItems = "start";
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = a.verified;
    cb.dataset.asPath = a.path;
    cb.addEventListener("click", () => { a.verified = cb.checked; syncVerification(); applyVerificationMarks(); });
    /* Annahme <-> Vorschau verdrahtet: Hover/Fokus auf der Zeile markiert den
       ANKER des erfundenen Inhalts - man sieht, WORUEBER man gerade urteilt.
       Das gilt auch fuer Wurzel-Annahmen (Titel, Submit). */
    const hint = on => {
      const el = assumptionAnchor(a);
      if (el) el.toggleAttribute("data-ax-hint", on);
    };
    li.addEventListener("mouseenter", () => hint(true));
    li.addEventListener("mouseleave", () => hint(false));
    cb.addEventListener("focus", () => hint(true));
    cb.addEventListener("blur", () => hint(false));
    const span = document.createElement("span");
    span.appendChild(document.createTextNode(a.text + " "));
    const why = document.createElement("span");
    why.className = "muted";
    why.textContent = a.reason;
    span.appendChild(why);
    label.appendChild(cb); label.appendChild(span);
    li.appendChild(label);
    al.appendChild(li);
  }

  setExportLock(openPaths.length);
}

function renderRepairLog(history) {
  const details = $("repair-details");
  const log = $("repair-log");
  log.textContent = "";
  if (!history || !history.length) { details.hidden = true; details.open = false; return; }
  details.hidden = false;
  details.open = false;
  for (const round of history) {
    for (const e of round.errors) {
      const li = document.createElement("li");
      li.appendChild(document.createTextNode("Runde " + (round.round + 1) + ": "));
      const code = document.createElement("code");
      code.textContent = "[" + e.code + "] " + e.path;
      li.appendChild(code);
      li.appendChild(document.createTextNode(" – " + e.message));
      log.appendChild(li);
    }
  }
}

function beginIntentSession(text, spec, history) {
  state.spec = spec;
  state.intent = {
    text,
    assumptions: annotateAssumptions(text, spec).map(a => ({
      ...a, verified: false, baseline: JSON.stringify(getAtSegs(spec, a.segs))
    }))
  };
  renderRepairLog(history);
  render();
}

function endIntentSession() {
  state.intent = null;
  $("verify-panel").hidden = true;
  $("intent-help").hidden = true;
  renderRepairLog(null);
  setExportLock(0);
}

async function anthropicLLM(key, m) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true"
    },
    body: JSON.stringify({ model: "claude-sonnet-4-5", max_tokens: 4096, system: m.system, messages: [{ role: "user", content: m.user }] })
  });
  if (!res.ok) throw new Error("Anthropic API " + res.status + ": " + (await res.text()).slice(0, 200));
  const data = await res.json();
  return data.content.filter(b => b.type === "text").map(b => b.text).join("\\n");
}

async function runIntent() {
  const text = $("intent-input").value.trim();
  if (!text) return;
  collapseIntent();
  $("intent-help").hidden = true;
  const key = $("api-key").value.trim();

  if (!key) {
    /* Ehrliches Label: deterministisch, kein Modell. Nichtverstehen ist null,
       nie eine Halluzination – dann helfen Beispiel-Intents weiter. */
    $("intent-mode").textContent = "Demo-Parser · deterministisch, kein Modell";
    const spec = parseIntentDemo(text);
    if (!spec) { $("intent-help").hidden = false; $("verify-panel").hidden = true; return; }
    beginIntentSession(text, spec, []);
    return;
  }

  $("intent-mode").textContent = "Modell: claude-sonnet-4-5 · denkt…";
  $("btn-intent").disabled = true;
  try {
    const result = await specFromIntent(text, registry, SPEC_SCHEMA, m => anthropicLLM(key, m), { maxRounds: 3 });
    if (!result.ok) {
      /* Nicht konvergiert: KEIN leeres Readback vortaeuschen. Eine ehrliche
         Zeile, leere Annahmen, Protokoll aufgeklappt, Vorschau friert auf dem
         letzten gueltigen Stand – exakt die Fehlerkultur des Expanders. */
      $("intent-mode").textContent = "Modell: nicht konvergiert nach " + result.rounds + " Reparaturrunden";
      state.intent = null;
      $("verify-panel").hidden = false;
      $("readback-list").textContent = "";
      const li = document.createElement("li");
      li.className = "rb-row";
      li.setAttribute("data-assumed", "");
      li.textContent = "Keine gültige Interpretation – der Expander hat jede Runde abgelehnt. Das Protokoll zeigt woran; die Vorschau zeigt den letzten gültigen Stand.";
      $("readback-list").appendChild(li);
      $("assumption-list").textContent = "";
      setExportLock(0);
      renderRepairLog(result.history);
      $("repair-details").open = true;
      return;
    }
    $("intent-mode").textContent = "Modell: claude-sonnet-4-5 · " + result.rounds + " Reparaturrunde(n)";
    beginIntentSession(text, result.spec, result.history);
  } catch (e) {
    $("intent-mode").textContent = "Modell-Fehler: " + e.message;
  } finally {
    $("btn-intent").disabled = false;
  }
}

(function initIntentUi() {
  const host = $("intent-examples");
  for (const ex of DEMO_EXAMPLES) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "ex-intent";
    b.textContent = ex;
    b.addEventListener("click", () => { $("intent-input").value = ex; runIntent(); });
    host.appendChild(b);
  }
  $("btn-intent").addEventListener("click", runIntent);
  /* Eingeklappt verhaelt sich das Feld wie ein Einzeiler (Enter versteht);
     expandiert ist Enter eine neue Zeile - Strg/Cmd+Enter versteht. */
  $("intent-input").addEventListener("keydown", e => {
    if (e.key !== "Enter") return;
    const expanded = $("intent-panel").hasAttribute("data-expanded");
    if (!expanded || e.metaKey || e.ctrlKey) { e.preventDefault(); runIntent(); }
  });
})();

/* ---------- Token-Editor: sehen, editieren, lokal persistieren ----------
   Wahrheit bleibt registry/tokens.json. Hier entstehen nur OVERRIDES von
   Custom Properties: live als :root-Block nach tokens.css (gewinnt per
   Kaskade, wirkt sofort auf Liveview UND Studio-Chrome), persistiert im
   localStorage dieses Browsers. Der Rueckweg in die Registry ist der
   DTCG-Diff-Export - Copy-Paste, keine zweite Wahrheit. */
const TOKEN_LIST = collectTokenList(registry.tokens);
const TOKEN_STORE_KEY = "axds-token-overrides";
function tokenStoreGet() {
  try { return JSON.parse(localStorage.getItem(TOKEN_STORE_KEY)) || {}; } catch (e) { return {}; }
}
function tokenStoreSet(o) {
  try {
    if (Object.keys(o).length) localStorage.setItem(TOKEN_STORE_KEY, JSON.stringify(o));
    else localStorage.removeItem(TOKEN_STORE_KEY);
  } catch (e) { /* Storage gesperrt (z. B. Private Mode) - Overrides gelten nur fuer diese Sitzung */ }
}
let tokenOverrides = tokenStoreGet();

function applyTokenOverrides() {
  let st = document.getElementById("token-overrides");
  if (!st) {
    st = document.createElement("style");
    st.id = "token-overrides";
    document.head.appendChild(st);
  }
  st.textContent = overridesToCss(tokenOverrides);
}
applyTokenOverrides();

function tokenOverrideSuffix() {
  if (!Object.keys(tokenOverrides).length) return "";
  return "\\n/* Studio-Token-Overrides (aus localStorage) */\\n" + overridesToCss(tokenOverrides);
}

function updateTokenState() {
  const n = Object.keys(tokenOverrides).length;
  $("token-state").textContent = n
    ? n + " Token überschrieben · gespeichert im localStorage dieses Browsers"
    : "Build-Stand aus registry/tokens.json – Änderungen wirken sofort und bleiben lokal";
}

function tokenRow(t) {
  const item = document.createElement("div");
  item.className = "tok-item";
  const row = document.createElement("div");
  row.className = "tok-row";
  row.dataset.var = t.varName;
  if (tokenOverrides[t.varName] !== undefined) row.setAttribute("data-modified", "");

  const label = document.createElement("span");
  label.className = "tok-path";
  label.textContent = t.path.join(".");
  if (/^\{primitive\./.test(String(t.value))) {
    const alias = document.createElement("span");
    alias.className = "tok-alias";
    alias.textContent = " → " + String(t.value).slice(1, -1);
    label.appendChild(alias);
  }
  row.appendChild(label);

  const current = tokenOverrides[t.varName] !== undefined
    ? tokenOverrides[t.varName]
    : resolveTokenValue(TOKEN_LIST, t);
  const input = document.createElement("input");
  const isHexColor = t.type === "color" && /^#[0-9a-fA-F]{6}$/.test(String(current));
  input.type = isHexColor ? "color" : "text";
  input.value = String(current);
  input.setAttribute("aria-label", t.dtcg);
  input.addEventListener("input", () => {
    /* Harter Fail vor Anwendung - dieselbe Fehlerkultur wie der Expander:
       Ein ungueltiger Wert wird markiert und NICHT uebernommen. */
    const err = validateTokenValue(t.type, input.value);
    row.toggleAttribute("data-invalid", !!err);
    input.setAttribute("aria-invalid", err ? "true" : "false");
    if (err) {
      $("token-state").textContent = "Ungültig, nicht übernommen: " + t.dtcg + " – " + err;
      return;
    }
    const base = String(resolveTokenValue(TOKEN_LIST, t));
    if (input.value === base) delete tokenOverrides[t.varName];
    else tokenOverrides[t.varName] = input.value;
    tokenStoreSet(tokenOverrides);
    applyTokenOverrides();
    row.toggleAttribute("data-modified", tokenOverrides[t.varName] !== undefined);
    updateTokenState();
    updateContrastPanel();
  });
  row.appendChild(input);
  item.appendChild(row);

  /* DTCG-$description: die Design-Entscheidung hinter dem Token, lesbar am
     Ort der Entscheidung. Fuer Semantics per Build-Gate erzwungen - der
     Info-Knopf kann also nie ins Leere zeigen. */
  if (t.description) {
    const desc = document.createElement("p");
    desc.className = "tok-desc";
    desc.hidden = !state.tokenDescOpen;
    desc.id = "desc-" + t.varName.slice(2);
    desc.textContent = t.description;
    const info = document.createElement("button");
    info.type = "button";
    info.className = "tok-info";
    info.textContent = "i";
    info.setAttribute("aria-label", "Design-Entscheidung zu " + t.dtcg);
    info.setAttribute("aria-expanded", String(!desc.hidden));
    info.setAttribute("aria-controls", desc.id);
    info.addEventListener("click", () => {
      desc.hidden = !desc.hidden;
      info.setAttribute("aria-expanded", String(!desc.hidden));
    });
    row.insertBefore(info, row.firstChild);
    item.appendChild(desc);
  }
  return item;
}

function renderTokenEditor() {
  const host = $("token-groups");
  host.textContent = "";
  const groups = [
    ["semantic", "Semantics – die Design-Fläche (einzige Konsum-Schicht)", true],
    ["primitive", "Primitives – Rohwerte, nur von Semantics referenziert", false]
  ];
  for (const [layer, title, open] of groups) {
    const det = document.createElement("details");
    if (open) det.setAttribute("open", "");
    const sum = document.createElement("summary");
    sum.textContent = title;
    det.appendChild(sum);
    for (const t of TOKEN_LIST.filter(x => x.layer === layer)) det.appendChild(tokenRow(t));
    host.appendChild(det);
  }
  updateTokenState();
}

/* Kontrast live: dieselben Paare, dieselbe Funktion wie das Build-Gate -
   nur eben MIT den aktuellen Overrides. Warnt laut, blockiert das Erkunden
   nicht; die harte Grenze bleibt das Gate im Build. */
function updateContrastPanel() {
  const pairs = registry.tokens.contrast || [];
  const violations = checkContrast(TOKEN_LIST, pairs, tokenOverrides);
  const host = $("token-contrast");
  host.textContent = "";
  host.hidden = violations.length === 0;
  if (!violations.length) return;
  const box = document.createElement("div");
  box.setAttribute("ds-alert", "danger");
  const title = document.createElement("p");
  title.setAttribute("ds-title", "");
  title.textContent = violations.length + " Kontrast-Verletzung(en) – das Build-Gate würde diesen Stand ablehnen";
  box.appendChild(title);
  const ul = document.createElement("ul");
  for (const v of violations) {
    const li = document.createElement("li");
    li.textContent = v.fg.replace("semantic.color.", "") + " auf " + v.bg.replace("semantic.color.", "") + ": " + v.ratio + " < " + v.min + " (" + v.context + ")";
    ul.appendChild(li);
  }
  box.appendChild(ul);
  host.appendChild(box);
}

/* Lese-Modus: alle Design-Entscheidungen auf einmal - der Token-Editor wird
   zur lesbaren Begruendung des Systems, nicht nur zur Stellschraube. */
state.tokenDescOpen = false;
$("btn-token-desc").addEventListener("click", () => {
  state.tokenDescOpen = !state.tokenDescOpen;
  $("btn-token-desc").setAttribute("aria-pressed", String(state.tokenDescOpen));
  for (const desc of document.querySelectorAll(".tok-desc")) {
    desc.hidden = !state.tokenDescOpen;
    const info = document.querySelector('[aria-controls="' + desc.id + '"]');
    if (info) info.setAttribute("aria-expanded", String(state.tokenDescOpen));
  }
});

$("btn-token-reset").addEventListener("click", () => {
  tokenOverrides = {};
  tokenStoreSet(tokenOverrides);
  applyTokenOverrides();
  renderTokenEditor();
  updateContrastPanel();
});
$("btn-token-export").addEventListener("click", () => {
  const diff = dtcgDiff(tokenOverrides, TOKEN_LIST);
  if (!Object.keys(diff).length) {
    $("token-state").textContent = "Kein Diff – alle Werte entsprechen dem Build-Stand.";
    return;
  }
  download("tokens-diff.json", JSON.stringify(diff, null, 2), "application/json");
});

/* ---------- Toolbar + Exporte ---------- */
$("btn-apply-spec").addEventListener("click", () => applySpecText(specTextFromEditor()));
/* "Neu" ist kein Reset-Knopf mehr, sondern der Gespraechseinstieg - und der
   passiert IN PLACE: die Intent-Leiste selbst morpht zum grossen mehrzeiligen
   Feld (Dialog-Pattern mit Backdrop, aber ohne Modal und ohne Fokus-Teleport;
   der Fokus bleibt im selben Feld). Dieselbe Pipeline wie immer - runIntent. */
const intentPanel = $("intent-panel");
function expandIntent() {
  if (intentPanel.hasAttribute("data-expanded")) return;
  /* Exakte Platzreservierung: die eingeklappte Hoehe bleibt im Fluss stehen,
     die Buehne legt sich als Overlay darueber - nichts darunter bewegt sich. */
  if (intentPanel.hasAttribute("data-collapsing")) {
    intentPanel.removeAttribute("data-collapsing");
  } else {
    const h = $("intent-surface").offsetHeight;
    if (h) intentPanel.style.setProperty("--intent-reserve", h + "px");
  }
  intentPanel.setAttribute("data-expanded", "");
  $("intent-backdrop").hidden = false;
  $("intent-extras").hidden = false;
}
function collapseIntent() {
  if (!intentPanel.hasAttribute("data-expanded")) return;
  intentPanel.removeAttribute("data-expanded");
  $("intent-backdrop").hidden = true;
  $("intent-extras").hidden = true;
  /* Zweiphasig: absolut bleiben, bis die Textarea fertig geschrumpft ist -
     erst dann zurueck in den Fluss. Die Rueckkehr ist dann hoehengleich mit
     der Reservierung: nichts bewegt sich, beim Zuklappen wie beim Aufklappen. */
  intentPanel.setAttribute("data-collapsing", "");
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    intentPanel.removeAttribute("data-collapsing");
  };
  $("intent-input").addEventListener("transitionend", finish, { once: true });
  setTimeout(finish, 300); /* Fallback: reduced motion oder ohne Transition */
}
$("btn-new").addEventListener("click", () => { expandIntent(); $("intent-input").focus(); });
/* Artefakt-Theme: der Liveview zeigt das Artefakt wie ausgeliefert (light);
   der Toggle prueft es im Dark-Mapping - das Chrome bleibt unberuehrt. */
$("btn-artifact-theme").addEventListener("click", () => {
  const canvas = $("canvas");
  const dark = canvas.getAttribute("data-theme") === "dark";
  canvas.setAttribute("data-theme", dark ? "light" : "dark");
  $("btn-artifact-theme").setAttribute("aria-pressed", String(!dark));
  $("btn-artifact-theme").textContent = dark ? "dark ansehen" : "light ansehen";
});
$("intent-input").addEventListener("focus", expandIntent);
$("intent-backdrop").addEventListener("click", collapseIntent);
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && intentPanel.hasAttribute("data-expanded")) collapseIntent();
});
$("btn-new-empty").addEventListener("click", () => {
  collapseIntent();
  endIntentSession();
  state.spec = { pattern: "stack", attrs: { gap: "section" }, children: [ { pattern: "alert", slots: { content: "Leerer Stack – über die (+)-Punkte füllen." } } ] };
  render();
});
/* Gespraechsstarter: dieselben Beispiel-Intents wie die Nichtverstehen-Hilfe -
   Klick fuellt das Feld, gestartet wird bewusst erst nach dem Lesen. */
for (const ex of DEMO_EXAMPLES) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "ex-intent";
  b.textContent = ex;
  b.addEventListener("click", () => { $("intent-input").value = ex; $("intent-input").focus(); });
  $("new-examples").appendChild(b);
}

/* ---------- Sinnstiftende Einstiegspunkte: Registry nach Zweck ----------
   Der zweite Weg neben dem Satz: gezielt ein Pattern waehlen. Jede Karte
   startet das Pattern in GUELTIGEM Kontext - wrapInContext laeuft die
   Governance-Kette (spec.parent) hoch, bis ein wurzelfaehiges Pattern
   erreicht ist. Reziprozitaet ist im Build-Gate bewiesen, deshalb darf
   jeder Elternkandidat das Kind auch wirklich enthalten. */
const PATTERN_CATEGORIES = [
  { title: "Seite & Struktur", why: "Das Gerüst, bevor Inhalt kommt: Seiten, Abschnitte, Spalten, Rhythmus.", patterns: ["page", "section", "stack", "split"] },
  { title: "Eingeben & Absenden", why: "Alles, was Daten entgegennimmt – Labels, Fehlerpfade und Submit erzwungen.", patterns: ["form", "text-field", "textarea", "select", "radio-group", "checkbox", "combobox", "actions", "button"] },
  { title: "Erzählen & Überzeugen", why: "Landing-Bausteine: Aussagen, Belege, Kennzahlen, Bildwelt.", patterns: ["hero", "statement", "aside", "prose", "feature-grid", "feature", "step-flow", "step", "stat-row", "stat", "illustration", "illustration-spark", "illustration-mark"] },
  { title: "Hinweisen & Verweisen", why: "Status, Code-Beispiele, Wege weiter.", patterns: ["alert", "code-sample", "link", "icon"] }
];
function wrapInContext(name) {
  let spec = sampleSpecFor(name);
  let cur = name;
  let guard = 0;
  while (guard++ < 6) {
    const parents = (registry.patterns[cur].spec || {}).parent;
    if (!parents || !parents.length) break;
    const p = parents[0];
    const wrapper = sampleSpecFor(p);
    const min = ((registry.patterns[p].spec || {}).children || {}).min || 0;
    const kids = [spec];
    while (kids.length < min) kids.push(sampleSpecFor(cur));
    wrapper.children = kids;
    spec = wrapper;
    cur = p;
  }
  return spec;
}
(function renderPatternEntry() {
  const host = $("pattern-categories");
  for (const cat of PATTERN_CATEGORIES) {
    const card = document.createElement("div");
    card.className = "pat-cat";
    const h = document.createElement("h4"); h.textContent = cat.title;
    const why = document.createElement("p"); why.className = "muted"; why.textContent = cat.why;
    card.append(h, why);
    for (const name of cat.patterns) {
      const def = registry.patterns[name];
      if (!def) continue;
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "pat-chip";
      chip.dataset.pattern = name;
      chip.title = def.description;
      const b = document.createElement("b"); b.textContent = name;
      chip.append(b);
      const badge = document.createElement("span");
      if (def.a11y && def.a11y.carveOut) { badge.className = "badge carve"; badge.textContent = "W3C APG"; }
      else { badge.className = "badge"; badge.textContent = "nativ: " + ((def.a11y && def.a11y.native) || "html"); }
      chip.append(badge);
      chip.addEventListener("click", () => {
        endIntentSession();
        state.spec = wrapInContext(name);
        collapseIntent();
        render();
      });
      card.append(chip);
    }
    host.append(card);
  }
})();
/* Beispiel-Auswahl: dieselbe Kartenoptik wie die Palette. Jede Karte nennt die
   Patterns, die der Fall abdeckt – das Angebot ist damit auch ein Inhalts-
   verzeichnis der Registry, nicht nur eine Liste von Demos. */
function renderExampleCards() {
  const host = $("example-cards");
  host.textContent = "";
  for (const ex of EXAMPLES) {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "ex-card";
    card.dataset.example = ex.id;
    const b = document.createElement("b");
    b.textContent = ex.title;
    card.appendChild(b);
    const desc = document.createElement("span");
    desc.className = "muted";
    desc.textContent = ex.description;
    card.appendChild(desc);
    const pat = document.createElement("span");
    pat.className = "muted";
    pat.textContent = "Patterns: " + ex.patterns;
    card.appendChild(pat);
    card.addEventListener("click", () => {
      endIntentSession();
      state.spec = cloneSpec(ex.spec);
      const dlg = $("examples");
      if (dlg.close) dlg.close(); else dlg.removeAttribute("open");
      render();
    });
    host.appendChild(card);
  }
}
renderExampleCards();

$("btn-example").addEventListener("click", () => {
  const dlg = $("examples");
  if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
  const first = dlg.querySelector(".ex-card");
  if (first) first.focus();
});
function download(filename, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}
$("btn-export-spec").addEventListener("click", () => {
  if (exportsLocked()) return;
  download("spec.json", JSON.stringify(state.spec, null, 2), "application/json");
});
$("btn-export-markup").addEventListener("click", () => {
  if (exportsLocked()) return;
  if (validate(state.spec, registry).length) { selectCodeTab("spec"); return; }
  download("markup.html", expand(state.spec, registry), "text/html");
});
$("btn-export-pen").addEventListener("click", () => {
  if (exportsLocked()) return;
  if (validate(state.spec, registry).length) { selectCodeTab("spec"); return; }
  download("pen.html", buildPen(state.spec, registry, {
    title: "AXDS Pen – aus dem Studio",
    tokensCss: TOKENS_CSS + tokenOverrideSuffix(), componentsCss: COMPONENTS_CSS, runtimeJs: RUNTIME_JS,
    faviconHref: faviconDataUri()
  }), "text/html");
});

render();
})();
</script>
</body>
</html>`;

writeFileSync("dist/studio.html", html);
console.log(`studio.html geschrieben (${(html.length / 1024).toFixed(0)} KB, Splitscreen: Code links, Liveview rechts, plain-HTML-Markup)`);
