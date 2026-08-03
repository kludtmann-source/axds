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
          value: val.$value,
          /* DTCG-$description: die Design-Entscheidung hinter dem Token.
             Fuer Semantics per Build-Gate erzwungen, nie optional-leer. */
          description: typeof val.$description === "string" ? val.$description : null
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

/* ---------------- Validierung: harter Fail vor Anwendung ----------------
   Dieselbe Fehlerkultur wie der Expander: Ein ungueltiger Wert wird nicht
   "irgendwie" uebernommen, er wird abgelehnt - mit Begruendung. */

const RE_HEX6 = /^#[0-9a-fA-F]{6}$/;
const RE_DIMENSION = /^-?(\d+\.?\d*|\.\d+)(rem|em|px|ch|ex|vw|vh|%)$/;
const RE_NUMBER = /^-?(\d+\.?\d*|\.\d+)$/;

/** null = gueltig, sonst Fehlertext. */
export function validateTokenValue(type, value) {
  const v = String(value).trim();
  if (v === "") return "Wert darf nicht leer sein.";
  if (type === "color") return RE_HEX6.test(v) ? null : "Farbe im Format #RRGGBB erwartet.";
  if (type === "dimension") return RE_DIMENSION.test(v) ? null : "Maß mit Einheit erwartet (z. B. 1rem, 12px, 50%).";
  if (type === "number") return RE_NUMBER.test(v) ? null : "Zahl erwartet (z. B. 1.5).";
  if (type === "shadow") {
    return v === "none" || /^([0-9.]+px\s+){2,3}rgba\([0-9.,\s]+\)$/.test(v)
      ? null : "Schatten erwartet (none oder z. B. 0 0 24px rgba(53,241,195,.35)).";
  }
  return null;
}

/* ---------------- Kontrast: A11y als Daten, eine Schicht tiefer ----------------
   Kontrastverhaeltnisse brauchen KEIN Rendering - sie sind Mathematik ueber
   Token-Werten (WCAG 2.x relative Luminanz). Die Pruef-Paare stehen in
   registry/tokens.json unter "contrast"; dieselbe Funktion laeuft im
   Build-Gate (ohne Overrides) und live im Studio-Token-Editor (mit). */

/** Wert aufloesen, Overrides gewinnen - auch auf der referenzierten Primitive. */
export function resolveWithOverrides(list, entry, overrides) {
  if (overrides && overrides[entry.varName] !== undefined) return overrides[entry.varName];
  const m = /^\{primitive\.(.+)\}$/.exec(String(entry.value));
  if (!m) return entry.value;
  const target = list.find(t => t.layer === "primitive" && t.path.join(".") === m[1]);
  if (!target) return entry.value;
  if (overrides && overrides[target.varName] !== undefined) return overrides[target.varName];
  return target.value;
}

function srgbChannel(byte) {
  const c = byte / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function relativeLuminance(hex) {
  const m = RE_HEX6.exec(String(hex).trim());
  if (!m) return null;
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * srgbChannel((n >> 16) & 255)
       + 0.7152 * srgbChannel((n >> 8) & 255)
       + 0.0722 * srgbChannel(n & 255);
}

export function contrastRatio(hexA, hexB) {
  const la = relativeLuminance(hexA);
  const lb = relativeLuminance(hexB);
  if (la === null || lb === null) return null;
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * pairs: [{ fg, bg, min, context }] mit DTCG-Pfaden.
 * Rueckgabe: Verletzungen [{ fg, bg, min, ratio, context }] - leer = alles ok.
 * Nicht-Farben und unbekannte Pfade werden uebersprungen, nie geraten.
 */
export function checkContrast(list, pairs, overrides) {
  const out = [];
  for (const pair of pairs ?? []) {
    const fgE = list.find(t => t.dtcg === pair.fg);
    const bgE = list.find(t => t.dtcg === pair.bg);
    if (!fgE || !bgE) continue;
    const ratio = contrastRatio(
      resolveWithOverrides(list, fgE, overrides),
      resolveWithOverrides(list, bgE, overrides)
    );
    if (ratio === null) continue;
    if (ratio < pair.min) out.push({ ...pair, ratio: Math.round(ratio * 100) / 100 });
  }
  return out;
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
