/**
 * DTCG-Seite -> dist/tokens.html.
 *
 * ALLES auf dieser Seite ist aus registry/tokens.json GENERIERT, nichts
 * abgetippt: die Ramps (@ramps), die Dark-Semantics-Tabelle (@semantics),
 * die Kontrast-Karten (@contrast) und der DTCG-Block. Die Kontrast-Ratios
 * rechnet DIESELBE Funktion wie check:contrast - die Seite kann nie etwas
 * anderes behaupten als das Gate. Neue Tokens markiert der Generator ueber
 * $extensions.axds.since.
 *
 * Ehrliche Einordnung: Dies ist eine Werkzeug-Seite wie das Studio - ihr
 * Chrome konsumiert ausschliesslich semantische Tokens (Dogfooding), aber
 * Swatches und Tabellen sind Shell-Markup, keine Registry-Patterns. Die
 * Registry kennt bewusst keine Datenvisualisierungs-Patterns; sollte sie
 * es eines Tages, wandert diese Seite in eine Spec.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { contrastRatio } from "../src/tokens/overrides.mjs";
import { BRAND, faviconDataUri, wordmarkSvg } from "../src/brand/mark.mjs";

const registry = JSON.parse(readFileSync("dist/registry.json", "utf8"));
const tokens = registry.tokens;
const tokensCss = readFileSync("dist/tokens.css", "utf8");
const componentsCss = readFileSync("src/styles/components.css", "utf8");
const geistSans = readFileSync("assets/fonts/Geist-Variable.woff2").toString("base64");
const geistMono600 = readFileSync("assets/fonts/GeistMono-SemiBold.woff2").toString("base64");

const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/* ---------- Aufloesung: identische Logik wie check:contrast ---------- */
function resolvePath(path) {
  let cur = tokens;
  for (const seg of path.split(".")) cur = cur?.[seg];
  return cur;
}
function resolveValue(raw) {
  const m = /^\{(primitive\..+)\}$/.exec(String(raw));
  if (!m) return raw;
  return resolvePath(m[1])?.$value ?? raw;
}

/* ---------- @ramps:primitive.color ---------- */
function ramps() {
  const fams = tokens.primitive.color;
  let out = "";
  for (const [fam, levels] of Object.entries(fams)) {
    let sw = "";
    for (const [level, def] of Object.entries(levels)) {
      if (level.startsWith("$")) continue;
      const neu = def.$extensions?.axds?.since ? " data-neu" : "";
      sw += `<figure class="swatch"${neu}><div class="chip" style="background:${def.$value}"></div><figcaption><b>${esc(level)}</b><code>${esc(def.$value)}</code>${neu ? '<span class="neu">✦ NEU</span>' : ""}</figcaption></figure>\n`;
    }
    out += `<div class="ramp"><h3>${esc(fam)}</h3><div class="ramp-row">${sw}</div></div>\n`;
  }
  return out;
}

/* ---------- @semantics:semantic.color.dark ---------- */
function darkSemantics() {
  const rows = [];
  (function walk(node, path) {
    for (const [k, v] of Object.entries(node)) {
      if (k.startsWith("$")) continue;
      if (v && typeof v === "object" && "$value" in v) rows.push({ path: [...path, k], def: v });
      else if (v && typeof v === "object") walk(v, [...path, k]);
    }
  })(tokens.semantic.color.dark, []);
  let out = "";
  for (const { path, def } of rows) {
    const resolved = resolveValue(def.$value);
    out += `<tr>
  <th scope="row"><code>color.${esc(path.join("."))}</code></th>
  <td><code>${esc(def.$value)}</code></td>
  <td>${esc(def.$description)}</td>
  <td><span class="mini" style="background:${resolved}"></span><code>${esc(resolved)}</code></td>
</tr>\n`;
  }
  return { html: out, count: rows.length };
}

/* ---------- @contrast:dark ---------- */
function contrastCards() {
  const pairs = (tokens.contrast ?? []).filter(p => p.fg.includes(".dark."));
  let out = "";
  for (const p of pairs) {
    const fg = resolveValue(resolvePath(p.fg)?.$value);
    const bg = resolveValue(resolvePath(p.bg)?.$value);
    const ratio = Math.round(contrastRatio(fg, bg) * 100) / 100;
    const ok = ratio >= p.min;
    out += `<article class="ck"${ok ? "" : " data-fail"}>
  <div class="ck-sample" style="background:${bg};color:${fg}">Aa — ${esc(p.context)}</div>
  <div class="ck-verdict"><code>${esc(String(ratio))}:1</code> <span class="chip-verdict">${ok ? "≥ " + p.min + " ✓" : "unter " + p.min + " ✗"}</span></div>
</article>\n`;
  }
  return { html: out, count: pairs.length };
}

const sem = darkSemantics();
const con = contrastCards();
const darkJson = JSON.stringify({ semantic: { color: { dark: tokens.semantic.color.dark } } }, null, 2);

const TITLE = "axds — Tokens · DTCG";

const shellCss = `
*, *::before, *::after { box-sizing: border-box; }
body {
  margin: 0; font-family: "Geist", system-ui, sans-serif;
  background: var(--ax-color-surface-page); color: var(--ax-color-text-default);
  font-size: var(--ax-font-size-body); line-height: var(--ax-font-leading-normal);
}
.masthead {
  position: sticky; inset-block-start: 0; z-index: 30;
  display: grid; align-items: center;
  grid-template-columns: 1fr min(var(--ax-font-measure-page), calc(100% - 2 * var(--ax-space-inset-region))) 1fr;
  padding-block: 0.65rem;
  background: rgba(7, 14, 11, 0.88);
  -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px);
  border-block-end: 1px solid var(--ax-color-border-subtle);
}
.masthead svg { grid-column: 2; grid-row: 1; display: block; }
.masthead nav { grid-column: 2; grid-row: 1; justify-self: end; display: flex; gap: 1.4rem;
  font-family: "Geist Mono", ui-monospace, monospace; font-size: 0.8125rem; letter-spacing: 0.04em; }
.masthead nav a { color: var(--ax-color-text-muted); text-decoration: none; }
.masthead nav a[aria-current="page"], .masthead nav a:hover, .masthead nav a:focus-visible { color: var(--ax-color-focus-ring); }
main {
  max-inline-size: var(--ax-font-measure-page); margin-inline: auto;
  padding: var(--ax-space-stack-section) var(--ax-space-inset-region) var(--ax-space-stack-band);
}
h1 { font-size: var(--ax-font-size-headline); line-height: var(--ax-font-leading-tight); margin: 0 0 0.3rem; }
.lede { color: var(--ax-color-text-muted); max-inline-size: var(--ax-font-measure-prose); margin: 0 0 var(--ax-space-stack-section); }
section { margin-block-end: var(--ax-space-stack-band); }
h2 { font-size: var(--ax-font-size-title); margin: 0 0 var(--ax-space-inline-control); }
.ramp h3 { font-family: "Geist Mono", monospace; font-size: var(--ax-font-size-label); text-transform: uppercase; letter-spacing: 0.08em; color: var(--ax-color-text-muted); margin: var(--ax-space-stack-control) 0 0.4rem; }
.ramp-row { display: flex; flex-wrap: wrap; gap: 0.5rem; }
.swatch { margin: 0; }
.swatch .chip { inline-size: 5.4rem; block-size: 72px; border-radius: var(--ax-radius-control); border: 1px solid var(--ax-color-border-subtle); }
.swatch[data-neu] { margin-inline-start: 12px; }
.swatch[data-neu] .chip { border: 1px dashed var(--ax-color-focus-ring); box-shadow: var(--ax-effect-glow-action); }
.swatch figcaption { font-family: "Geist Mono", monospace; font-size: 0.72rem; display: grid; gap: 0.1rem; padding-block-start: 0.3rem; }
.neu { color: var(--ax-color-focus-ring); font-weight: 700; }
table { border-collapse: collapse; inline-size: 100%; font-size: var(--ax-font-size-label); }
th, td { text-align: start; vertical-align: top; padding: 0.55rem 0.7rem; border-block-end: 1px solid var(--ax-color-border-subtle); }
th[scope="col"] { font-family: "Geist Mono", monospace; text-transform: uppercase; letter-spacing: 0.08em; font-size: 0.72rem; color: var(--ax-color-text-muted); }
.mini { display: inline-block; inline-size: 1rem; block-size: 1rem; border-radius: 3px; border: 1px solid var(--ax-color-border-subtle); vertical-align: -0.2rem; margin-inline-end: 0.4rem; }
.ck-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(17rem, 1fr)); gap: var(--ax-space-inline-control); }
.ck { border: 1px solid var(--ax-color-border-subtle); border-radius: var(--ax-radius-region); overflow: hidden; }
.ck-sample { padding: var(--ax-space-inset-control); font-weight: 600; min-block-size: 4.4rem; }
.ck-verdict { display: flex; justify-content: space-between; align-items: center; padding: 0.5rem var(--ax-space-inset-control); background: var(--ax-color-surface-raised); font-family: "Geist Mono", monospace; font-size: 0.8rem; }
.chip-verdict { background: var(--ax-color-action-primary-bg-idle); color: var(--ax-color-text-onaction); border-radius: 999px; padding: 0.15rem 0.6rem; font-weight: 700; font-size: 0.72rem; }
.ck[data-fail] .chip-verdict { background: var(--ax-color-danger-text); }
pre.dtcg {
  background: var(--ax-color-surface-code); color: var(--ax-color-text-oncode);
  padding: var(--ax-space-inset-card); border-radius: var(--ax-radius-card);
  overflow: auto; font-size: 0.8rem; line-height: 1.6;
}
:focus-visible { outline-color: var(--ax-color-focus-ring); }
`;

const html = `<!doctype html>
<html lang="de" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${TITLE}</title>
<meta name="description" content="Die AXDS-Tokens als DTCG: Ramps, das Dark-Mapping mit Begründungen, kontrast-gated — generiert aus der Registry.">
<meta name="color-scheme" content="dark">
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
  ${wordmarkSvg({ height: 42, coral: BRAND.coralNeon, teal: BRAND.tealNeon, ink: BRAND.inkOnDark })}
  <nav aria-label="Bereiche">
    <a href="./components.html">komponenten</a>
    <a href="./tokens.html" aria-current="page">tokens · dtcg</a>
    <a href="./studio.html">studio</a>
  </nav>
</header>
<main>
<h1>Tokens · DTCG</h1>
<p class="lede">Alles auf dieser Seite ist aus <code>registry/tokens.json</code> generiert — die Kontrast-Ratios rechnet dieselbe Funktion wie das Build-Gate. Diese Seite kann nie etwas anderes behaupten als <code>check:contrast</code>.</p>

<section aria-labelledby="h-ramps">
  <h2 id="h-ramps">Primitives — die Ramps</h2>
  ${ramps()}
</section>

<section aria-labelledby="h-sem">
  <h2 id="h-sem">Das Dark-Mapping — ${sem.count} Semantics mit Begründung</h2>
  <table>
    <thead><tr><th scope="col">Token</th><th scope="col">Alias</th><th scope="col">Entscheidung</th><th scope="col">Wert</th></tr></thead>
    <tbody>
${sem.html}
    </tbody>
  </table>
</section>

<section aria-labelledby="h-con">
  <h2 id="h-con">Kontrast — ${con.count} Dark-Paare, gated</h2>
  <div class="ck-grid">
${con.html}
  </div>
</section>

<section aria-labelledby="h-dtcg">
  <h2 id="h-dtcg">Das Dark-Mapping als DTCG — Copy &amp; Paste</h2>
  <pre class="dtcg"><code>${esc(darkJson)}</code></pre>
</section>
</main>
</body>
</html>
`;

mkdirSync("dist", { recursive: true });
writeFileSync("dist/tokens.html", html);
console.log(`tokens.html geschrieben (${sem.count} Dark-Semantics, ${con.count} Kontrast-Karten)`);
