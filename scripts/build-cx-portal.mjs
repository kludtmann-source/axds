/**
 * CX-Labs-Sandbox: fiktives Kundenportal -> dist/cx-portal.html.
 *
 * Die Demo, die der Vertrag (dist/cx-labs.html) verspricht - aber als
 * ECHTES SZENARIO statt Labor: ein Kundenportal der fiktiven "Nordwind
 * Versicherung" mit vier Bereichen (Uebersicht, Vertraege, Erstattung,
 * Hilfe). Im Portal selbst faellt kein Wort ueber CX, Detektoren oder
 * Specs - die Reibung entsteht aus den Aufgaben, und wer nicht
 * feststeckt, sieht nichts. Der CX-Monitor ist das Beobachtungsfenster:
 * standardmaessig eingeklappt (schmale Leiste unten), aufklappbar fuer
 * den Blick hinter die Scheibe - Sandbox mit Einwegspiegel.
 *
 * Architektur wie ueberall: Das Artefakt in <main> ist reiner
 * Expander-Output (Spec: specs/cx-portal.json). Die Interventionen sind
 * ebenfalls Expander-Output - zur Build-Zeit aus specs/cx-demo/*.json in
 * inerte <template>-Elemente expandiert; die Runtime klont sie nur.
 * Das Portal ist EIN Dokument mit Hash-Bereichen: echte Back/Forward-
 * Navigation, aber der Ereignis-Strom bleibt in-memory und "Reload setzt
 * alles zurueck" gilt ohne Storage.
 *
 * BEGRUENDETE AUSNAHME (Praezedenz: Studio-Panels): Monitor, Masthead und
 * Fusszeile sind Instrumentierungs-/Portal-Chrome ausserhalb von <main>,
 * duerfen Klassen tragen und werden von Hand geschrieben. Styling
 * ausschliesslich ueber semantische Tokens; Zustand als data-Attribute.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { expand, validate, escapeHtml } from "../src/expander/expand.mjs";
import { DEFAULT_CONFIG } from "../src/cx/detectors.mjs";
import { faviconDataUri } from "../src/brand/mark.mjs";

const registry = JSON.parse(readFileSync("dist/registry.json", "utf8"));
const tokensCss = readFileSync("dist/tokens.css", "utf8");
const componentsCss = readFileSync("src/styles/components.css", "utf8");
const geistSans = readFileSync("assets/fonts/Geist-Variable.woff2").toString("base64");
const geistMono600 = readFileSync("assets/fonts/GeistMono-SemiBold.woff2").toString("base64");

const TITLE = "Nordwind Versicherung — Kundenportal · axds cx-labs-Sandbox";
const DESCRIPTION =
  "Fiktives Kundenportal als CX-Labs-Sandbox von AXDS: Struggle-Detektoren lesen den " +
  "Ereignis-Strom des Portals. Enger Anker → Hilfe inline im Formularflow, diffuses Signal → " +
  "Orientierung im Aside. Der eingeklappte CX-Monitor ist das Beobachtungsfenster — und wer " +
  "nicht feststeckt, sieht nichts.";

const AREAS = ["uebersicht", "vertraege", "erstattung", "hilfe"];
const AREA_LABELS = { uebersicht: "übersicht", vertraege: "verträge", erstattung: "erstattung", hilfe: "hilfe" };

/* ---------- Artefakt: Spec validieren + expandieren ---------- */

function expandSpecFile(path) {
  const spec = JSON.parse(readFileSync(path, "utf8"));
  const errors = validate(spec, registry);
  if (errors.length) {
    console.error(`Spec ${path} ungueltig – kein Rendering:`);
    for (const e of errors) console.error(`  - [${e.code}] ${e.path}: ${e.message}`);
    process.exit(1);
  }
  return expand(spec, registry);
}

const markup = expandSpecFile("specs/cx-portal.json");

/* ---------- Interventionen: build-time expandiert, inert als <template> ---------- */

const INTERVENTIONS = {
  "fall-a": "specs/cx-demo/fall-a-hint.json",
  "fall-b": "specs/cx-demo/fall-b-orientierung.json",
  "fall-b-dismiss": "specs/cx-demo/fall-b-dismiss.json",
};

const templates = Object.entries(INTERVENTIONS).map(([key, path]) => {
  const fragment = expandSpecFile(path);
  // ID-Kollisionswache: die Fragmente werden zur Laufzeit in eine Seite
  // geklont, deren IDs bereits vergeben sind.
  if (fragment.includes(' id="')) {
    console.error(`Interventions-Fragment ${path} emittiert id-Attribute – Kollisionsgefahr, Abbruch.`);
    process.exit(1);
  }
  return `<template id="cx-tpl-${key}">\n${fragment}\n</template>`;
}).join("\n");

/* ---------- CX-Monitor: eine Zeile pro Detektor ---------- */

const NNG = {
  "error-loop":
    "NN/g-Prinzip (Fehlermeldungen & kontextuelle Hilfe): Wirksame Hilfe steht neben dem Problem " +
    "und sagt konkret, wie es besser geht — nicht dieselbe Meldung, nur lauter. Deshalb erscheint " +
    "der Hinweis direkt unter dem Feld, im Lesefluss: kein Overlay, kein Dialog, kein gestohlener " +
    "Fokus. Assistive Technologien werden über role=\"status\" höflich informiert.",
  "pogo":
    "NN/g-Prinzip (Hilfe neben dem Inhalt, Sidebar-Muster): Hilfe, die niemand angefordert hat, " +
    "gehört neben den Inhalt, nicht darüber. Das Aside beansprucht Layout-Raum statt Inhalt zu " +
    "überdecken, stiehlt keinen Fokus und ist mit einem Klick geschlossen.",
  "dwell":
    "NN/g-Prinzip (Hilfe neben dem Inhalt, Sidebar-Muster): Wie beim Pogo — das Signal hat keinen " +
    "Ort, also bekommt die Antwort eine Fläche neben dem Inhalt: Orientierung statt Korrektur, " +
    "ohne Overlay, ohne Fokus-Diebstahl, ein Klick schließt.",
};

const ROWS = [
  {
    detector: "error-loop", name: "Error-Loop",
    signature: "Derselbe Validierungsfehler wiederholt sich — die Meldung hilft offenbar nicht.",
    kind: "Fall A · enger Anker → inline", spec: INTERVENTIONS["fall-a"],
  },
  {
    detector: "pogo", name: "Pogo",
    signature: "Springen zwischen den Bereichen, ohne je ein Feld zu berühren — etwas wird gesucht.",
    kind: "Fall B · diffuses Signal → Aside", spec: INTERVENTIONS["fall-b"],
  },
  {
    detector: "dwell", name: "Dwell",
    signature: "Langes Verweilen ohne Feldfokus — Orientierung fehlt, nicht ein Feldwert.",
    kind: "Fall B · diffuses Signal → Aside", spec: INTERVENTIONS["fall-b"],
  },
];

const monitorRows = ROWS.map(row => `
    <div class="cx-row" data-detector="${row.detector}" data-state="beobachtet">
      <p class="cx-head">
        <span class="cx-name">${row.name}</span>
        <span class="cx-badge" data-role="state">beobachtet</span>
        <span class="cx-evidence" data-role="evidence">–</span>
      </p>
      <p class="cx-signature">${row.signature}</p>
      <details class="cx-detail">
        <summary>Warum, Spec &amp; Prinzip — ${escapeHtml(row.kind)}</summary>
        <p class="cx-reason" data-role="reason">Noch nicht ausgelöst.</p>
        <p class="cx-spec-caption">Die Spec der Ausprägung (<code>${row.spec}</code>) — der Expander macht daraus das Markup, die Runtime klont es nur:</p>
        <pre class="cx-spec"><code>${escapeHtml(readFileSync(row.spec, "utf8").trim())}</code></pre>
        <p class="cx-nng">${NNG[row.detector]}</p>
      </details>
    </div>`).join("\n");

const monitor = `
<aside class="cx-monitor" data-open="false" aria-label="CX-Monitor">
  <p class="cx-status" role="status"></p>
  <button type="button" class="cx-toggle" aria-expanded="false" aria-controls="cx-body">CX-Monitor — Blick hinter die Scheibe</button>
  <div id="cx-body">
    <p class="cx-intro">Dieses Portal ist eine Sandbox: Drei Detektoren lesen den Ereignis-Strom
    der Seite (nur Ereignistypen, Feldnamen, Längen und Zeitpunkte — nie Eingabewerte). Unten
    siehst du live, was sie gerade sehen. Ein Reload setzt die Session zurück.</p>
${monitorRows}
    <p class="cx-note">Gegenprobe: Wer nicht feststeckt, sieht nichts. Proaktive Hilfe hat Kosten — jede
    Unterbrechung zahlt, wer gar nicht feststeckt (das Clippy-Problem). Deshalb feuern die Detektoren
    erst auf wiederholte Signale, höchstens einmal pro Session.</p>
  </div>
</aside>`;

/* ---------- Runtime: import-freie Module inline (Studio-Idiom) ---------- */

const noScriptEnd = s => s.replaceAll("</script", "<\\/script");
const inlineModule = path => noScriptEnd(
  readFileSync(path, "utf8").replace(/^import .*$/gm, "").replaceAll("export ", ""),
);

const runtimeJs = [
  noScriptEnd(readFileSync("src/runtime/runtime.js", "utf8")),
  inlineModule("src/cx/recorder.mjs"),
  inlineModule("src/cx/detectors.mjs"),
  inlineModule("src/cx/monitor.mjs"),
  inlineModule("src/cx/demo-app.mjs"),
  "window.__cxDemo = initCxDemo(document);",
].join("\n");

const configJson = JSON.stringify({ config: DEFAULT_CONFIG, areas: AREAS })
  .replaceAll("</", "<\\/");

/* ---------- Dokument-Shell: Portal-Chrome ---------- */

const shellCss = `
*, *::before, *::after { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body {
  margin: 0;
  font-family: "Geist", system-ui, -apple-system, "Segoe UI", sans-serif;
  background: var(--ax-color-surface-page);
  color: var(--ax-color-text-default);
  font-size: var(--ax-font-size-body);
  line-height: var(--ax-font-leading-normal);
  -moz-osx-font-smoothing: grayscale;
  -webkit-font-smoothing: antialiased;
}
main { display: block; }
.masthead {
  position: sticky; inset-block-start: 0; z-index: 30;
  display: grid; align-items: center; column-gap: var(--ax-space-gap-grid);
  grid-template-columns: 1fr min(var(--ax-font-measure-page), calc(100% - 2 * var(--ax-space-inset-region))) 1fr;
  padding-block: 0.65rem;
  background: rgba(7, 14, 11, 0.88);
  -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px);
  border-block-end: 1px solid var(--ax-color-border-subtle);
}
.masthead .brand {
  grid-column: 2; grid-row: 1; margin: 0;
  font-family: "Geist Mono", ui-monospace, monospace; font-weight: 600; font-size: 1rem;
  letter-spacing: 0.06em; color: var(--ax-color-text-default);
}
.masthead .brand span { color: var(--ax-color-text-muted); font-size: 0.8125rem; }
.masthead nav {
  grid-column: 2; grid-row: 1; justify-self: end;
  display: flex; gap: 1.4rem;
  font-family: "Geist Mono", ui-monospace, monospace; font-size: 0.8125rem; letter-spacing: 0.04em;
}
.masthead nav a { color: var(--ax-color-text-muted); text-decoration: none; }
.masthead nav a[aria-current="true"], .masthead nav a:hover, .masthead nav a:focus-visible { color: var(--ax-color-focus-ring); }
:focus-visible { outline-color: var(--ax-color-focus-ring); }

.demo-note {
  border-block-start: 1px solid var(--ax-color-border-subtle);
  padding: 1.2rem var(--ax-space-inset-region);
  font-family: "Geist Mono", ui-monospace, monospace; font-size: 0.75rem;
  color: var(--ax-color-text-muted);
}
.demo-note a { color: var(--ax-color-text-accent); }

/* Fall B: der Dismiss-Stack gehoert optisch zum Aside in die Seitenspur. */
[ds-section] > [ds-stack][data-cx-dismiss] { grid-column: side; justify-self: start; }

/* ---- CX-Monitor (Instrumentierung, ausserhalb <main>, s. Skript-Header) ---- */
.cx-monitor {
  position: fixed; inset-inline: 0; inset-block-end: 0; z-index: 40;
  background: var(--ax-color-surface-raised);
  border-block-start: 1px solid var(--ax-color-border-accent);
  font-size: var(--ax-font-size-label);
}
/* Headroom = #cx-body-Maximum plus Toggle- und Statuszeile des Drawers. */
body:has(.cx-monitor[data-open="true"]) { padding-block-end: calc(min(45vh, 22rem) + 6rem); }
body:has(.cx-monitor[data-open="false"]) { padding-block-end: 5.5rem; }
.cx-monitor[data-open="false"] #cx-body { display: none; }
.cx-toggle {
  display: block; inline-size: 100%; text-align: start; cursor: pointer;
  font: inherit; font-family: "Geist Mono", ui-monospace, monospace; letter-spacing: 0.06em;
  color: var(--ax-color-text-accent); background: transparent; border: 0;
  padding: 0.6rem var(--ax-space-inset-region);
}
/* Nach einer Intervention macht die Leiste auf sich aufmerksam - auch eingeklappt. */
.cx-monitor[data-fired] .cx-toggle { color: var(--ax-color-focus-ring); font-weight: 700; }
.cx-status {
  margin: 0; padding: 0 var(--ax-space-inset-region);
  color: var(--ax-color-feedback-success-fg); font-weight: 600;
}
.cx-status:empty { display: none; }
#cx-body {
  max-block-size: min(45vh, 22rem); overflow: auto;
  padding: 0 var(--ax-space-inset-region) var(--ax-space-inset-card);
  display: grid; gap: 0.5rem;
}
.cx-intro { margin: 0.4rem 0 0; color: var(--ax-color-text-muted); max-inline-size: var(--ax-font-measure-prose); }
.cx-row {
  border: 1px solid var(--ax-color-border-subtle);
  border-radius: var(--ax-radius-control);
  padding: 0.5rem 0.75rem;
}
.cx-row[data-state="signal"] { border-color: var(--ax-color-feedback-warning-fg); background: var(--ax-color-feedback-warning-bg); }
.cx-row[data-state="ausgeloest"] { border-color: var(--ax-color-feedback-success-fg); background: var(--ax-color-feedback-success-bg); }
.cx-row[data-state="stumm"] { opacity: 0.6; }
.cx-head { margin: 0; display: flex; align-items: baseline; gap: 0.75rem; flex-wrap: wrap; }
.cx-name { font-family: "Geist Mono", ui-monospace, monospace; font-weight: 600; letter-spacing: 0.06em; }
.cx-badge {
  font-size: 0.72em; font-weight: 700; letter-spacing: 0.04em;
  padding: 0.05rem 0.4rem; border-radius: var(--ax-radius-control);
  background: var(--ax-color-feedback-info-bg); color: var(--ax-color-feedback-info-fg);
}
.cx-row[data-state="signal"] .cx-badge { background: var(--ax-color-feedback-warning-bg); color: var(--ax-color-feedback-warning-fg); }
.cx-row[data-state="ausgeloest"] .cx-badge { background: var(--ax-color-feedback-success-bg); color: var(--ax-color-feedback-success-fg); }
.cx-evidence { margin-inline-start: auto; font-family: "Geist Mono", ui-monospace, monospace; color: var(--ax-color-text-muted); }
.cx-signature { margin: 0.25rem 0 0; color: var(--ax-color-text-muted); }
.cx-detail { margin-block-start: 0.4rem; }
.cx-detail summary { cursor: pointer; color: var(--ax-color-text-accent); }
.cx-reason { font-weight: 600; }
.cx-spec-caption { color: var(--ax-color-text-muted); }
.cx-spec {
  margin: 0.4rem 0; padding: 0.6rem 0.8rem; overflow: auto;
  background: var(--ax-color-surface-code); color: var(--ax-color-text-oncode);
  border: 1px solid var(--ax-color-border-subtle); border-radius: var(--ax-radius-control);
  font-family: "Geist Mono", ui-monospace, monospace; font-size: 0.9em; line-height: 1.55;
}
.cx-nng { max-inline-size: var(--ax-font-measure-prose); }

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }
}
`;

const areaNav = AREAS
  .map(area => `<a href="#${area}">${AREA_LABELS[area]}</a>`)
  .join("\n    ");

const html = `<!doctype html>
<html lang="de" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${TITLE}</title>
<meta name="description" content="${DESCRIPTION}">
<meta name="color-scheme" content="dark light">
<link rel="icon" href="${faviconDataUri()}">
<style>
@font-face { font-family: "Geist"; font-weight: 100 900; src: url(data:font/woff2;base64,${geistSans}) format("woff2"); }
@font-face { font-family: "Geist Mono"; font-weight: 600; src: url(data:font/woff2;base64,${geistMono600}) format("woff2"); }
${tokensCss}
${componentsCss}
${shellCss}
</style>
</head>
<body>
<header class="masthead">
  <p class="brand">nordwind <span>· Kundenportal</span></p>
  <nav aria-label="Portal-Bereiche">
    ${areaNav}
  </nav>
</header>
<main>
${markup}
</main>
<footer class="demo-note">
  <p>Fiktives Demo-Portal der „Nordwind Versicherung“ — eine Sandbox aus
  <a href="./cx-labs.html">axds · cx labs</a>. Keine echten Daten, kein Tracking:
  Der Ereignis-Strom kennt nur Typen, Feldnamen, Längen und Zeitpunkte.</p>
</footer>
${monitor}
${templates}
<script type="application/json" id="cx-config">${configJson}</script>
<script>
${runtimeJs}
</script>
</body>
</html>
`;

mkdirSync("dist", { recursive: true });
writeFileSync("dist/cx-portal.html", html);
console.log(`cx-portal.html geschrieben (${(html.length / 1024).toFixed(0)} KB)`);
