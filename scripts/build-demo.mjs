/** Baut dist/demo.html – standalone Playground: Spec rein, Validierung, Markup, Live-Rendering.
 *  Inlined: tokens.css, components.css, registry.json, Expander, Runtime. Keine Netzabhaengigkeit. */
import { readFileSync, writeFileSync } from "node:fs";

const tokensCss = readFileSync("dist/tokens.css", "utf8");
const componentsCss = readFileSync("src/styles/components.css", "utf8");
const registry = readFileSync("dist/registry.json", "utf8");
const expander = readFileSync("src/expander/expand.mjs", "utf8").replaceAll("export ", "");
const runtime = readFileSync("src/runtime/runtime.js", "utf8");
const exampleSpec = readFileSync("specs/examples/kontakt.json", "utf8");

const invalidSpec = JSON.stringify({
  pattern: "form",
  attrs: { name: "schmuggel" },
  slots: { title: "Formular ohne Regeln", submitLabel: "" },
  children: [
    { pattern: "text-field", attrs: { name: "iban nr", color: "red" }, slots: {} },
    { pattern: "button", slots: { label: "Mitten ins Formular" } },
    { pattern: "alert", attrs: { tone: "laut" }, slots: { content: "…" } }
  ]
}, null, 2);

const html = `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AXDS – Registry + Expander Playground</title>
<style>
${tokensCss}
${componentsCss}

/* ---- Demo-Chrome. Dogfooding: konsumiert dieselben semantischen Tokens. ---- */
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: system-ui, sans-serif;
  font-size: var(--ax-font-size-body);
  line-height: 1.5;
  background: var(--ax-color-surface-page);
  color: var(--ax-color-text-default);
}
header {
  padding: var(--ax-space-inset-region);
  border-block-end: 1px solid var(--ax-color-border-subtle);
  background: var(--ax-color-surface-raised);
}
h1 { margin: 0; font-size: 1.6rem; letter-spacing: 0.01em; }
h1 .ax { color: var(--ax-color-action-secondary-fg-idle); }
header p { margin: 0.35rem 0 0; color: var(--ax-color-text-muted); max-inline-size: 60ch; }
.pipeline {
  display: flex; flex-wrap: wrap; gap: 0.35rem 0.5rem;
  margin-block-start: var(--ax-space-stack-control);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: var(--ax-font-size-label);
  color: var(--ax-color-text-muted);
}
.pipeline b {
  font-weight: 600; color: var(--ax-color-text-default);
  padding: 0.1rem 0.5rem; border: 1px solid var(--ax-color-border-subtle);
  border-radius: var(--ax-radius-control); background: var(--ax-color-surface-page);
}
.pipeline b[data-det="1"] { border-color: var(--ax-color-action-secondary-border-idle); }
main {
  display: grid; gap: var(--ax-space-stack-control);
  padding: var(--ax-space-inset-region);
  max-inline-size: 1200px; margin-inline: auto;
}
@media (min-width: 900px) { main { grid-template-columns: 1fr 1fr; align-items: start; } }
section {
  background: var(--ax-color-surface-raised);
  border: 1px solid var(--ax-color-border-subtle);
  border-radius: var(--ax-radius-region);
  padding: var(--ax-space-inset-control);
}
section > h2 {
  margin: 0 0 var(--ax-space-inline-control);
  font-size: var(--ax-font-size-label);
  font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em;
  color: var(--ax-color-text-muted);
}
.toolbar { display: flex; flex-wrap: wrap; gap: var(--ax-space-inline-control); margin-block-end: var(--ax-space-inline-control); }
textarea {
  inline-size: 100%; min-block-size: 20rem; resize: vertical;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: var(--ax-font-size-label);
  padding: var(--ax-space-inline-control);
  border: 1px solid var(--ax-color-border-strong);
  border-radius: var(--ax-radius-control);
  background: var(--ax-color-surface-page);
  color: var(--ax-color-text-default);
}
textarea:focus-visible { outline: 3px solid var(--ax-color-focus-ring); outline-offset: 1px; }
pre {
  margin: 0; overflow: auto; max-block-size: 24rem;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: var(--ax-font-size-label);
  padding: var(--ax-space-inline-control);
  background: var(--ax-color-surface-page);
  border-radius: var(--ax-radius-control);
  border: 1px solid var(--ax-color-border-subtle);
}
#errors { display: none; }
#errors[data-active] { display: block; }
#errors ul { margin: 0; padding-inline-start: 1.2rem; }
#errors li { margin-block: 0.25rem; }
#errors code { font-size: 0.85em; }
#preview:empty::before { content: "Noch nichts expandiert."; color: var(--ax-color-text-muted); }
footer {
  padding: var(--ax-space-inset-region);
  color: var(--ax-color-text-muted);
  font-size: var(--ax-font-size-label);
  text-align: center;
}
</style>
</head>
<body>
<header>
  <h1><span class="ax">AX</span>DS · Registry + Expander</h1>
  <p>Das LLM schreibt kein Markup. Es schreibt eine Spec – validiert gegen die Registry, deterministisch expandiert, nativ gerendert.</p>
  <div class="pipeline" aria-hidden="true">
    <b>LLM → Spec</b> <span>→</span>
    <b data-det="1">Validierung</b> <span>→</span>
    <b data-det="1">Expander</b> <span>→</span>
    <b data-det="1">Markup</b> <span>→</span>
    <b data-det="1">Runtime</b>
  </div>
</header>
<main>
  <section>
    <h2>Spec (stochastische Schicht endet hier)</h2>
    <div class="toolbar">
      <button ds-button="secondary" type="button" id="load-valid">Beispiel laden</button>
      <button ds-button="ghost" type="button" id="load-invalid">Verstoß laden</button>
      <button ds-button="primary" type="button" id="run">Expandieren</button>
    </div>
    <textarea id="spec" aria-label="Spec als JSON" spellcheck="false"></textarea>
  </section>
  <div style="display:grid; gap: var(--ax-space-stack-control);">
    <section id="errors" aria-live="polite">
      <h2>Validierung – harter Fail vor jedem Rendering</h2>
      <div ds-alert="danger"><div id="error-list"></div></div>
    </section>
    <section>
      <h2>Rendering (Light-DOM-Runtime)</h2>
      <div id="preview"></div>
    </section>
    <section>
      <h2>Kanonisches Markup (deterministisch)</h2>
      <pre><code id="markup"></code></pre>
    </section>
  </div>
</main>
<footer>Registry-Hash <code id="hash"></code> · 10 Patterns · plain semantisches HTML mit ds-Attributen, Custom Element nur als Carve-out · gleiche Spec ⇒ byte-identisches Markup</footer>

<script type="application/json" id="registry-data">${registry}</script>
<script type="application/json" id="spec-valid">${exampleSpec}</script>
<script type="application/json" id="spec-invalid">${invalidSpec}</script>

<script type="module">
/* ---- Expander (identischer Code wie Build-Time) ---- */
${expander}

/* ---- Runtime ---- */
${runtime}

/* ---- Playground ---- */
const registry = JSON.parse(document.getElementById("registry-data").textContent);
document.getElementById("hash").textContent = registry.contentHash;

const ta = document.getElementById("spec");
const errBox = document.getElementById("errors");
const errList = document.getElementById("error-list");
const preview = document.getElementById("preview");
const markup = document.getElementById("markup");

const load = id => { ta.value = document.getElementById(id).textContent.trim(); };
document.getElementById("load-valid").addEventListener("click", () => load("spec-valid"));
document.getElementById("load-invalid").addEventListener("click", () => load("spec-invalid"));

document.getElementById("run").addEventListener("click", () => {
  errBox.removeAttribute("data-active");
  errList.textContent = "";
  preview.textContent = "";
  markup.textContent = "";

  let spec;
  try { spec = JSON.parse(ta.value); }
  catch (e) { showErrors([{ code: "json.parse", path: "$", message: e.message }]); return; }

  const errors = validate(spec, registry);
  if (errors.length) { showErrors(errors); return; }

  const html = expand(spec, registry);
  markup.textContent = html;
  preview.innerHTML = html;   // Kanonisches Markup aus dem eigenen deterministischen Expander, Slot-Texte escaped.
});

function showErrors(errors) {
  const ul = document.createElement("ul");
  for (const e of errors) {
    const li = document.createElement("li");
    const code = document.createElement("code");
    code.textContent = "[" + e.code + "] " + e.path;
    li.append(code, document.createTextNode(" – " + e.message));
    ul.append(li);
  }
  errList.append(ul);
  errBox.setAttribute("data-active", "");
}

document.addEventListener("ds-submit", e => {
  const note = document.createElement("div");
  note.setAttribute("ds-alert", "success");
  note.setAttribute("role", "status");
  const p = document.createElement("p");
  p.textContent = "ds-submit: " + JSON.stringify(e.detail.data);
  note.append(p);
  preview.prepend(note);
});

load("spec-valid");
</script>
</body>
</html>`;

writeFileSync("dist/demo.html", html);
console.log(`demo.html geschrieben (${(html.length / 1024).toFixed(0)} KB, standalone)`);
