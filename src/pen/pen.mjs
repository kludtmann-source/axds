/**
 * AXDS Pen-Builder – das Designer-Drop-in.
 * Spec -> EIN selbst-enthaltenes HTML-File (CodePen-tauglich: eine Datei,
 * null Dependencies, null Netz) mit drei klar getrennten Zonen:
 *
 *   Zone 1  TOKENS       – die Design-Flaeche. :root-Custom-Properties,
 *                          editierbar. Semantics referenzieren Primitives.
 *   Zone 2  KOMPONENTEN  – Erscheinung, konsumiert NUR Semantics (Lint-Regel).
 *   Zone 3  MARKUP       – generiert vom Expander. READ-ONLY: Struktur- und
 *                          A11y-Wuensche gehen in die Registry, nicht hierhin.
 *
 * Rueckweg eingebaut: Der "Token-Export"-Knopf difft die aktuell wirksamen
 * Werte gegen den Build-Stand und gibt die Aenderungen als DTCG-JSON-Pfade
 * aus – copy-paste-faehig zurueck in registry/tokens.json.
 */
import { expand } from "../expander/expand.mjs";

/** DTCG-Baum -> flache [{ path, value }]-Liste (wie build-css.mjs). */
function collect(node) {
  const out = [];
  (function rec(n, p) {
    for (const [key, val] of Object.entries(n)) {
      if (key.startsWith("$")) continue;
      if (val && typeof val === "object" && "$value" in val) out.push({ path: [...p, key], value: val.$value });
      else if (val && typeof val === "object") rec(val, [...p, key]);
    }
  })(node, []);
  return out;
}

/** var-Name -> DTCG-Pfad, damit der Export im Pen Registry-Sprache spricht. */
function tokenMap(tokens) {
  const map = {};
  for (const t of collect(tokens.primitive)) map[`--ax-p-${t.path.join("-")}`] = `primitive.${t.path.join(".")}`;
  for (const t of collect(tokens.semantic)) map[`--ax-${t.path.join("-")}`] = `semantic.${t.path.join(".")}`;
  return map;
}

export function buildPen(spec, registry, { title = "AXDS Pen", tokensCss, componentsCss, runtimeJs, faviconHref = "" }) {
  const markup = expand(spec, registry);
  const map = tokenMap(registry.tokens);

  return `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeText(title)}</title>${faviconHref ? `\n<link rel="icon" href="${faviconHref}">` : ""}

<!-- ======================================================================
     ZONE 1 · TOKENS — HIER designen.
     Werte aendern, speichern, fertig. Semantics (--ax-…) sind die einzige
     Schicht, die Komponenten konsumieren; Primitives (--ax-p-…) sind ihre
     Palette. Der Export-Knopf unten sammelt deine Aenderungen als
     DTCG-JSON fuer registry/tokens.json ein.
====================================================================== -->
<style id="ax-tokens">
${tokensCss.trim()}
</style>

<!-- ======================================================================
     ZONE 2 · KOMPONENTEN-CSS — Erscheinung jenseits der Tokens.
     Regel (im Repo per Lint erzwungen): nur Semantics konsumieren,
     keine Primitives, keine Roh-Hexwerte.
====================================================================== -->
<style id="ax-components">
${componentsCss.trim()}
</style>

<style id="ax-pen-shell">
  body { margin: 0; font-family: system-ui, sans-serif; background: var(--ax-color-surface-page, #f4f4f5); }
  .pen-stage { max-inline-size: 44rem; margin-inline: auto; padding: 2rem 1rem 6rem; }
  .pen-bar {
    position: fixed; inset-block-end: 0; inset-inline: 0;
    display: flex; gap: 0.75rem; align-items: center;
    padding: 0.6rem 1rem; background: #18181b; color: #fafafa;
    font-size: 0.85rem;
  }
  .pen-bar button { font: inherit; padding: 0.35rem 0.8rem; cursor: pointer; }
  .pen-bar output { opacity: 0.75; }
  #pen-export-dialog { max-inline-size: 40rem; inline-size: 90vw; }
  #pen-export-dialog textarea { inline-size: 100%; block-size: 16rem; font-family: monospace; font-size: 0.8rem; }
</style>
</head>
<body>
<main class="pen-stage">
<h1 style="font-size:1rem;opacity:.6">${escapeText(title)}</h1>

<!-- ======================================================================
     ZONE 3 · KANONISCHES MARKUP — generiert vom AXDS-Expander. READ-ONLY.
     Label-Verdrahtung, aria-describedby, Rollen: alles steht schon drin.
     Wenn du hier etwas umbauen willst, ist das ein Pattern-/Varianten-
     Wunsch an die Registry – nicht an dieses File.
====================================================================== -->
${markup}
</main>

<div class="pen-bar">
  <button type="button" id="pen-export">Token-Export</button>
  <output id="pen-export-state">Aenderungen an Zone 1 hier als DTCG-JSON abholen.</output>
</div>
<dialog id="pen-export-dialog">
  <p>Geaenderte Tokens (DTCG-Pfade fuer <code>registry/tokens.json</code>):</p>
  <textarea readonly id="pen-export-out"></textarea>
  <form method="dialog"><button>Schliessen</button></form>
</dialog>

<script id="ax-runtime">
${runtimeJs.trim()}
</script>
<script id="ax-pen-export">
// Rueckweg Designer -> Registry: Diff der DEKLARATIONEN in Zone 1 gegen den
// Build-Stand – gemeldet wird exakt, was der Designer editiert hat (aendert
// er ein Primitive, erscheint nur das Primitive, nicht jede abhaengige
// Semantic). Ausgabe in DTCG-Pfaden. Kein Netz, kein Tooling noetig.
(function () {
  const ORIGINAL = ${JSON.stringify(originalValues(tokensCss, map), null, 0)};
  const PATHS = ${JSON.stringify(map, null, 0)};
  document.getElementById("pen-export").addEventListener("click", () => {
    const current = {};
    const cssText = document.getElementById("ax-tokens").textContent;
    for (const m of cssText.matchAll(/(--ax-[\\w-]+)\\s*:\\s*([^;]+);/g)) current[m[1]] = m[2].trim();
    const changed = {};
    for (const [varName, path] of Object.entries(PATHS)) {
      const now = current[varName];
      if (now !== undefined && ORIGINAL[varName] !== undefined && now !== ORIGINAL[varName]) {
        // var(--ax-p-x) -> DTCG-Referenz {primitive.x}, Literale bleiben Literale.
        const ref = /^var\\((--ax-p-[\\w-]+)\\)$/.exec(now);
        changed[path] = { "$value": ref && PATHS[ref[1]] ? "{" + PATHS[ref[1]] + "}" : now };
      }
    }
    const out = document.getElementById("pen-export-out");
    const n = Object.keys(changed).length;
    out.value = n ? JSON.stringify(changed, null, 2) : "// Keine Token-Aenderungen gegenueber dem Build-Stand.";
    document.getElementById("pen-export-state").textContent = n ? n + " Token geaendert." : "Keine Aenderungen.";
    const dlg = document.getElementById("pen-export-dialog");
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
  });
})();
</script>
</body>
</html>
`;
}

/** Build-Stand der Token-DEKLARATIONEN aus dem generierten tokens.css –
 *  Vergleichsbasis fuer den Export-Diff (roh, inkl. var()-Aliasse). */
function originalValues(tokensCss, map) {
  const decl = {};
  for (const m of tokensCss.matchAll(/(--ax-[\w-]+)\s*:\s*([^;]+);/g)) decl[m[1]] = m[2].trim();
  const out = {};
  for (const varName of Object.keys(map)) {
    if (decl[varName] !== undefined) out[varName] = decl[varName];
  }
  return out;
}

function escapeText(s) {
  return String(s).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}
