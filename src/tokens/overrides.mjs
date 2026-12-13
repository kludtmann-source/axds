/**
 * Token overrides: the testable core of the studio token editor.
 *
 * The truth about tokens stays in registry/tokens.json (DTCG). The editor
 * only produces OVERRIDES of CSS custom properties - ephemeral in the browser
 * (localStorage), never a second source of truth. The return path into the
 * registry is the DTCG diff export: exactly the changed paths, copy-paste-ready.
 *
 * The var naming rules are deliberately the same as in scripts/build-css.mjs
 * (--ax-p-<path> for primitives, --ax-<path> for semantics); a test keeps
 * both in sync so editor and build do not drift apart.
 * No imports: runs identically in Node (tests) and the browser (studio).
 */

/** Both layers flattened: [{ layer, path, dtcg, varName, type, value }] */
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
          /* DTCG $description: the design decision behind the token.
             Enforced for semantics by a build gate, never optionally empty. */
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

/** Resolve the concrete display value: semantics reference primitives via {primitive.*}. */
export function resolveTokenValue(list, entry) {
  const m = /^\{primitive\.(.+)\}$/.exec(String(entry.value));
  if (!m) return entry.value;
  const target = list.find(t => t.layer === "primitive" && t.path.join(".") === m[1]);
  return target ? target.value : entry.value;
}

/** Overrides ({varName: value}) as a :root block - comes AFTER tokens.css and wins. */
export function overridesToCss(overrides) {
  const entries = Object.entries(overrides);
  if (!entries.length) return "";
  return ":root {\n" + entries.map(([k, v]) => `  ${k}: ${v};`).join("\n") + "\n}";
}

/* ---------------- Validation: hard fail before applying ----------------
   The same error culture as the expander: an invalid value is not
   "somehow" accepted, it is rejected - with a reason. */

const RE_HEX6 = /^#[0-9a-fA-F]{6}$/;
const RE_DIMENSION = /^-?(\d+\.?\d*|\.\d+)(rem|em|px|ch|ex|vw|vh|%)$/;
const RE_NUMBER = /^-?(\d+\.?\d*|\.\d+)$/;

/** null = valid, otherwise an error message. */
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

/* ---------------- Contrast: a11y as data, one layer deeper ----------------
   Contrast ratios need NO rendering - they are math over token values
   (WCAG 2.x relative luminance). The check pairs live in
   registry/tokens.json under "contrast"; the same function runs in the
   build gate (without overrides) and live in the studio token editor (with). */

/** Resolve the value, overrides win - also on the referenced primitive. */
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
 * pairs: [{ fg, bg, min, context }] with DTCG paths.
 * Returns: violations [{ fg, bg, min, ratio, context }] - empty = all ok.
 * Non-colors and unknown paths are skipped, never guessed.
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
 * DTCG diff: exactly the changed tokens as path -> { $value }.
 * Unknown varNames are ignored (no guessing), identical values
 * are dropped - the diff is minimal, as a review needs it.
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
