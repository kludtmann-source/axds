/**
 * On-Device-Eval-Harness -> dist/eval-nano.html (AP 9.4).
 *
 * Dritte Messreihe des Intent-Evals: Gemini Nano ueber die Chrome Prompt
 * API, Constrained Decoding mit dem exportierten Registry-Schema als
 * responseConstraint. Dieselben 18 Intents, dieselben Metriken, dasselbe
 * Report-Format wie scripts/eval-intent.mjs - nur der Produzent ist die
 * Stufe 1 der Enhancement-Leiter (src/intent/providers.mjs).
 *
 * Die Seite ist ein MESS-Werkzeug, keine Portfolio-Seite: eigenes Chrome,
 * Klassen erlaubt, nicht in der build-Kette (npm run build:eval-nano).
 * Anleitung und Einordnung: docs/eval-ondevice.md. Der Eval failt bewusst
 * nicht bei schlechten Werten - er misst; auch ein Misserfolg kalibriert
 * die Leiter (Repair-Runden on-device vs. Server ist die interessante Zahl).
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const registryJson = readFileSync("dist/registry.json", "utf8");
const schemaJson = readFileSync("dist/spec.schema.json", "utf8");
const intentsJson = readFileSync("specs/eval/intents.json", "utf8");
const tokensCss = readFileSync("dist/tokens.css", "utf8");

const noScriptEnd = s => s.replaceAll("</script", "<\\/script");
const inlineModule = path => noScriptEnd(
  readFileSync(path, "utf8").replace(/^import .*$/gm, "").replaceAll("export ", ""),
);

const modules = [
  "src/expander/expand.mjs",
  "src/repair/repair.mjs",
  "src/intent/demo-parser.mjs",
  "src/intent/provenance.mjs",
  "src/intent/intent.mjs",
  "src/intent/providers.mjs",
].map(inlineModule).join("\n");

const appJs = `
const registry = JSON.parse(document.getElementById("data-registry").textContent);
const schema = JSON.parse(document.getElementById("data-schema").textContent);
const { intents } = JSON.parse(document.getElementById("data-intents").textContent);

const provider = onDeviceProvider({ registry, schema });
const statusEl = document.getElementById("status");
const tbody = document.getElementById("rows");
const summaryEl = document.getElementById("summary");
const runBtn = document.getElementById("run");
const dlLink = document.getElementById("download");

function usedPatterns(spec) {
  const out = new Set();
  (function walk(n) {
    if (!n || typeof n !== "object") return;
    if (n.pattern) out.add(n.pattern);
    for (const c of n.children ?? []) walk(c);
  })(spec);
  return [...out].sort();
}

async function refreshAvailability() {
  const state = await provider.availability();
  statusEl.textContent = "Prompt API: " + state;
  statusEl.dataset.state = state;
  runBtn.disabled = state !== "available";
  if (state === "unavailable" && !("LanguageModel" in window)) {
    statusEl.textContent += " — kein LanguageModel-Global. Anleitung: docs/eval-ondevice.md";
  }
  if (state === "downloadable" || state === "downloading") {
    statusEl.textContent += " — Modellstatus unter chrome://on-device-internals";
  }
}
refreshAvailability();

runBtn.addEventListener("click", async () => {
  runBtn.disabled = true;
  tbody.textContent = "";
  summaryEl.textContent = "";
  const results = [];
  for (const item of intents) {
    const row = document.createElement("tr");
    row.innerHTML = "<td>" + item.id + "</td><td>läuft…</td><td></td><td></td>";
    tbody.append(row);
    const started = { id: item.id, mode: "gemini-nano (prompt-api)" };
    let entry;
    try {
      const r = await provider.produce(item.text);
      entry = {
        ...started,
        ok: r.ok,
        rounds: r.rounds,
        assumptions: r.ok ? annotateAssumptions(item.text, r.spec).length : null,
        patterns: r.ok ? usedPatterns(r.spec) : null,
        reason: r.ok ? undefined : r.reason,
        lastErrors: r.ok || !r.history ? undefined : r.history.at(-1)?.errors.map(e => "[" + e.code + "] " + e.path),
      };
    } catch (e) {
      entry = { ...started, ok: false, reason: String(e && e.message || e).slice(0, 160) };
    }
    results.push(entry);
    row.innerHTML =
      "<td>" + item.id + "</td>" +
      "<td data-ok='" + entry.ok + "'>" + (entry.ok ? "ok" : "FAIL") + "</td>" +
      "<td>" + (entry.rounds ?? "–") + "</td>" +
      "<td>" + (entry.assumptions ?? entry.reason ?? "–") + "</td>";
  }

  const okResults = results.filter(r => r.ok);
  const summary = {
    mode: "gemini-nano (prompt-api)",
    total: results.length,
    konvergenzrate: Math.round((okResults.length / results.length) * 100) / 100,
    rundenVerteilung: okResults.reduce((acc, r) => { const k = "runde" + r.rounds; acc[k] = (acc[k] ?? 0) + 1; return acc; }, {}),
    annahmenSchnitt: okResults.length
      ? Math.round(okResults.reduce((s, r) => s + (r.assumptions ?? 0), 0) / okResults.length * 10) / 10
      : null,
  };
  summaryEl.textContent =
    "Konvergenzrate: " + okResults.length + "/" + results.length +
    " (" + summary.konvergenzrate * 100 + "%) · Runden: " + JSON.stringify(summary.rundenVerteilung) +
    " · Ø Annahmen: " + summary.annahmenSchnitt;

  if (typeof URL.createObjectURL === "function") {
    const blob = new Blob([JSON.stringify({ summary, results }, null, 2) + "\\n"], { type: "application/json" });
    dlLink.href = URL.createObjectURL(blob);
    dlLink.hidden = false;
  }
  runBtn.disabled = false;
});
`;

const html = `<!doctype html>
<html lang="de" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>axds — Intent-Eval on-device (Gemini Nano, Prompt API)</title>
<meta name="color-scheme" content="dark light">
<style>
${tokensCss}
*, *::before, *::after { box-sizing: border-box; }
body {
  margin: 0; padding: 2rem clamp(1rem, 6vw, 4rem);
  font-family: system-ui, sans-serif;
  background: var(--ax-color-surface-page); color: var(--ax-color-text-default);
  line-height: 1.6;
}
h1 { font-size: 1.4rem; }
code, #status { font-family: ui-monospace, monospace; }
#status { color: var(--ax-color-text-accent); }
#status[data-state="available"] { color: var(--ax-color-feedback-success-fg); }
#status[data-state="unavailable"] { color: var(--ax-color-feedback-danger-fg); }
button {
  font: inherit; padding: 0.5rem 1.2rem; border-radius: 6px; cursor: pointer;
  background: var(--ax-color-action-primary-bg-idle); color: var(--ax-color-text-onaction); border: 0;
}
button:disabled { opacity: 0.45; cursor: not-allowed; }
table { border-collapse: collapse; margin-block: 1.5rem; inline-size: 100%; max-inline-size: 60rem; }
td, th { text-align: start; padding: 0.35rem 0.8rem; border-block-end: 1px solid var(--ax-color-border-subtle); font-size: 0.9rem; }
td[data-ok="true"] { color: var(--ax-color-feedback-success-fg); }
td[data-ok="false"] { color: var(--ax-color-feedback-danger-fg); }
#summary { font-weight: 600; }
a { color: var(--ax-color-text-accent); }
p.note { color: var(--ax-color-text-muted); max-inline-size: 60ch; }
</style>
</head>
<body>
<h1>Intent-Eval on-device — Gemini Nano über die Chrome Prompt API</h1>
<p class="note">Dieselben 18 Intents, dasselbe Schema (<code>responseConstraint</code>), dieselben
Metriken wie <code>npm run eval:intent</code> — nur der Produzent ist Stufe 1 der
Enhancement-Leiter. Der Repair-Loop bleibt aktiv; die Runden-Differenz zur
Server-Messreihe ist die interessante Zahl. Anleitung: <code>docs/eval-ondevice.md</code>.</p>
<p id="status">Prompt API: prüfe…</p>
<p>
  <button id="run" type="button" disabled>Messlauf starten (18 Intents)</button>
  <a id="download" download="intent-eval-nano.json" hidden>intent-eval-nano.json herunterladen</a>
</p>
<table>
  <thead><tr><th>Intent</th><th>Status</th><th>Runden</th><th>Annahmen / Grund</th></tr></thead>
  <tbody id="rows"></tbody>
</table>
<p id="summary" role="status"></p>
<script type="application/json" id="data-registry">${noScriptEnd(registryJson)}</script>
<script type="application/json" id="data-schema">${noScriptEnd(schemaJson)}</script>
<script type="application/json" id="data-intents">${noScriptEnd(intentsJson)}</script>
<script>
${modules}
${appJs}
</script>
</body>
</html>
`;

mkdirSync("dist", { recursive: true });
writeFileSync("dist/eval-nano.html", html);
console.log(`eval-nano.html geschrieben (${(html.length / 1024).toFixed(0)} KB)`);
