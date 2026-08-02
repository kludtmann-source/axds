/**
 * Token-Overrides: der testbare Kern des Studio-Token-Editors.
 *
 * Die Wahrheit ueber Tokens bleibt registry/tokens.json (DTCG). Der Editor
 * erzeugt nur OVERRIDES von CSS-Custom-Properties - fluechtig im Browser
 * (localStorage), niemals eine zweite Wahrheit. Der Rueckweg in die Registry
 * ist der DTCG-Diff-Export: genau die geaenderten Pfade, Copy-Paste-faehig.
 *
 * Die var-Namensregeln sind bewusst dieselben wie in scripts/build-css.mjs
 * (--ax-p-<pfad> fuer Primitives, --ax-<pfad> fuer Semantics); ein Test haelt
 * beide deckungsgleich, damit Editor und Build nicht auseinanderlaufen.
 * Keine Imports: laeuft identisch in Node (Tests) und Browser (Studio).
 */

/** Beide Schichten flach: [{ layer, path, dtcg, varName, type, value }] */
export function collectTokenList(tokens) {
  const out = [];
  const walk = (node, layer, path) => {
    for (const [key, val] of Object.entries(node)) {
      if (key.startsWith("$")) continue;
      if (val && typeof val === "object" && "$value" in val) {
        const p = [...path, key];
        out.push({
          layer,
          path: p,
          dtcg: layer + "." + p.join("."),
          varName: (layer === "primitive" ? "--ax-p-" : "--ax-") + p.join("-"),
          type: val.$type ?? "unknown",
          value: val.$value
        });
      } else if (val && typeof val === "object") {
        walk(val, layer, [...path, key]);
      }
    }
  };
  walk(tokens.primitive ?? {}, "primitive", []);
  walk(tokens.semantic ?? {}, "semantic", []);
  return out;
}

/** Konkreten Anzeigewert aufloesen: Semantics referenzieren Primitives per {primitive.*}. */
export function resolveTokenValue(list, entry) {
  const m = /^\{primitive\.(.+)\}$/.exec(String(entry.value));
  if (!m) return entry.value;
  const target = list.find(t => t.layer === "primitive" && t.path.join(".") === m[1]);
  return target ? target.value : entry.value;
}

/** Overrides ({varName: wert}) als :root-Block - kommt NACH tokens.css und gewinnt. */
export function overridesToCss(overrides) {
  const entries = Object.entries(overrides);
  if (!entries.length) return "";
  return ":root {\n" + entries.map(([k, v]) => `  ${k}: ${v};`).join("\n") + "\n}";
}

/**
 * DTCG-Diff: genau die geaenderten Tokens als Pfad -> { $value }.
 * Unbekannte varNames werden ignoriert (kein Raten), identische Werte
 * fliegen raus - der Diff ist minimal, wie ein Review es braucht.
 */
export function dtcgDiff(overrides, list) {
  const out = {};
  for (const [varName, value] of Object.entries(overrides)) {
    const entry = list.find(t => t.varName === varName);
    if (!entry) continue;
    if (String(value) === String(resolveTokenValue(list, entry))) continue;
    out[entry.dtcg] = { $value: value };
  }
  return out;
}
