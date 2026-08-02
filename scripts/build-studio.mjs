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
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AXDS Studio – Code + Liveview</title>
<style>
${tokensCss}
${componentsCss}

/* ---- Studio-Chrome (Dogfooding: nur semantische Tokens) ---- */
* { box-sizing: border-box; }
body {
  margin: 0; font-family: system-ui, sans-serif;
  font-size: var(--ax-font-size-body); line-height: 1.5;
  background: var(--ax-color-surface-page); color: var(--ax-color-text-default);
}
header {
  display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap;
  padding: var(--ax-space-inline-control) var(--ax-space-inset-region);
  border-block-end: 1px solid var(--ax-color-border-subtle);
  background: var(--ax-color-surface-raised);
}
h1 { margin: 0; font-size: 1.1rem; margin-inline-end: 0.5rem; } h1 .ax { color: var(--ax-color-action-secondary-fg-idle); }
#status { font-size: var(--ax-font-size-label); color: var(--ax-color-text-muted); }
#status[data-invalid] { color: var(--ax-color-danger-text); font-weight: 600; }
.studio {
  display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: var(--ax-space-stack-control); padding: var(--ax-space-inset-region);
  max-inline-size: 1700px; margin-inline: auto; align-items: start;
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
#canvas { min-block-size: 12rem; }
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
</style>
</head>
<body>
<header>
  <h1><span class="ax">AX</span>DS Studio</h1>
  <span id="status" role="status">bereit</span>
  <span style="flex:1"></span>
  <button ds-button="ghost" type="button" id="btn-new">Neu</button>
  <button ds-button="ghost" type="button" id="btn-example">Beispiele</button>
  <button ds-button="secondary" type="button" id="btn-export-spec">Spec ↓</button>
  <button ds-button="secondary" type="button" id="btn-export-markup">Markup ↓</button>
  <button ds-button="primary" type="button" id="btn-export-pen">Pen ↓</button>
</header>

<div class="studio">
  <section class="panel" id="code-panel">
    <div class="code-tabs" role="tablist" aria-label="Code-Ansichten">
      <button role="tab" id="ctab-spec" aria-selected="true" aria-controls="monaco-host">Spec · JSON</button>
      <button role="tab" id="ctab-markup" aria-selected="false" aria-controls="monaco-host">Markup · HTML</button>
      <span id="editor-state">Editor lädt…</span>
    </div>
    <div id="monaco-host"></div>
    <textarea id="spec-ta" aria-label="Spec als JSON" spellcheck="false"></textarea>
    <div style="margin-block-start:0.5rem; display:flex; gap:0.5rem; align-items:center;">
      <button ds-button="secondary" type="button" id="btn-apply-spec">Übernehmen</button>
      <span class="muted">Markup-Tab zeigt das plain-HTML, das Designer und Browser wirklich bekommen.</span>
    </div>
  </section>

  <section class="panel">
    <h2>Liveview – klick springt zur Spec-Zeile, (+) fügt ein</h2>
    <div id="stale-note"><div ds-alert="warning"><p>Spec aktuell ungültig – der Liveview zeigt den letzten gültigen Stand. Details unten.</p></div></div>
    <div id="canvas" aria-label="Vorschau"></div>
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

<script>
/* ================= Expander (identischer Code wie Build-Time) ================= */
${expander}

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
const EXAMPLES = JSON.parse(document.getElementById("examples-data").textContent);
/* Tiefe Kopie ohne structuredClone: das Studio laeuft auch in jsdom (Tests)
   und in aelteren Browsern – JSON reicht, Specs sind reine Daten. */
const cloneSpec = s => JSON.parse(JSON.stringify(s));
const state = {
  spec: cloneSpec(EXAMPLES[0].spec),
  lastGoodHtml: ""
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
  $("ctab-spec").setAttribute("aria-selected", String(which === "spec"));
  $("ctab-markup").setAttribute("aria-selected", String(which === "markup"));
  if (editor.monaco) {
    editor.ed.setModel(which === "spec" ? editor.model : editor.markupModel);
    editor.ed.updateOptions({ readOnly: which === "markup" });
  } else {
    const ta = $("spec-ta");
    if (which === "markup") { if (editor.taStash === null) editor.taStash = ta.value; ta.value = editor.markupText; ta.readOnly = true; }
    else { if (editor.taStash !== null) ta.value = editor.taStash; editor.taStash = null; ta.readOnly = false; }
  }
}
$("ctab-spec").addEventListener("click", () => selectCodeTab("spec"));
$("ctab-markup").addEventListener("click", () => selectCodeTab("markup"));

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
      editor.ed = window.monaco.editor.create($("monaco-host"), {
        model: editor.model, minimap: { enabled: false }, automaticLayout: true,
        fontSize: 12, scrollBeyondLastLine: false, fixedOverflowWidgets: true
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
    el.addEventListener("click", e => {
      if (e.target.closest(".ax-plus")) return;
      e.stopPropagation(); e.preventDefault();
      for (const other of canvas.querySelectorAll("[data-ax-selected]")) other.removeAttribute("data-ax-selected");
      el.setAttribute("data-ax-selected", "");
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

/* ---------- Toolbar + Exporte ---------- */
$("btn-apply-spec").addEventListener("click", () => applySpecText(specTextFromEditor()));
$("btn-new").addEventListener("click", () => {
  state.spec = { pattern: "stack", attrs: { gap: "section" }, children: [ { pattern: "alert", slots: { content: "Leerer Stack – über die (+)-Punkte füllen." } } ] };
  render();
});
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
$("btn-export-spec").addEventListener("click", () => download("spec.json", JSON.stringify(state.spec, null, 2), "application/json"));
$("btn-export-markup").addEventListener("click", () => {
  if (validate(state.spec, registry).length) { selectCodeTab("spec"); return; }
  download("markup.html", expand(state.spec, registry), "text/html");
});
$("btn-export-pen").addEventListener("click", () => {
  if (validate(state.spec, registry).length) { selectCodeTab("spec"); return; }
  download("pen.html", buildPen(state.spec, registry, {
    title: "AXDS Pen – aus dem Studio",
    tokensCss: TOKENS_CSS, componentsCss: COMPONENTS_CSS, runtimeJs: RUNTIME_JS
  }), "text/html");
});

render();
})();
</script>
</body>
</html>`;

writeFileSync("dist/studio.html", html);
console.log(`studio.html geschrieben (${(html.length / 1024).toFixed(0)} KB, Splitscreen: Code links, Liveview rechts, plain-HTML-Markup)`);
