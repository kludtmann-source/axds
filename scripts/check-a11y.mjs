/**
 * A11y-Gate (Phase-2-Haertung): axe-core ueber dem EXPANDIERTEN Markup.
 * Damit wird "A11y-first" von einer Architektur-Behauptung zu einem geprueften
 * Invariant: Violations failen den Build, wie jede andere Governance-Verletzung.
 *
 * Geprueft werden:
 *   1. Deterministisch aus den Registry-VERTRAEGEN generierte Sample-Specs –
 *      pro Pattern alle Slots belegt (inkl. error-Zweig => aria-invalid-Pfad).
 *      Ein neues Pattern ist damit AUTOMATISCH im A11y-Gate, ohne Testpflege.
 *   2. Die Golden-Fixtures (schaden-melden, kitchen-sink) als realistische Baeume.
 *
 * Grenze (bewusst): jsdom rendert nicht – Farbkontrast & Co. brauchen echtes
 * Layout und sind hier deaktiviert. Das waere der Playwright-Ausbau.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { JSDOM } from "jsdom";
import { expand } from "../src/expander/expand.mjs";
import { GOLDEN_FIXTURES } from "../test/fixtures/fixtures.mjs";

const require = createRequire(import.meta.url);
const axeSource = readFileSync(require.resolve("axe-core"), "utf8");
const registry = JSON.parse(readFileSync("dist/registry.json", "utf8"));

/* ---- Sample-Spec deterministisch aus dem Vertrag ---- */

function sampleAttrValue(name, aDef) {
  // Der Vertrag darf ein Beispiel mitliefern – Pflicht, sobald eine pattern-Constraint
  // am Attribut haengt (erzwungen im Meta-Schema). Damit muss dieser Generator nie raten.
  if (aDef.sample !== undefined) return aDef.sample;
  if (aDef.enum) return aDef.default ?? aDef.enum[0];
  if (aDef.type === "boolean") return true;
  return `sample-${name}`; // erfuellt ^[A-Za-z][A-Za-z0-9_-]*$
}

function sampleSpec(patternName, depth = 0) {
  const def = registry.patterns[patternName];
  const spec = { pattern: patternName };

  const attrs = {};
  for (const [name, aDef] of Object.entries(def.spec.attrs ?? {})) {
    attrs[name] = sampleAttrValue(name, aDef);
  }
  if (Object.keys(attrs).length) spec.attrs = attrs;

  const slots = {};
  for (const [name, sDef] of Object.entries(def.spec.slots ?? {})) {
    // ALLE Slots belegen: auch description/error-Zweige (aria-invalid-Pfad) pruefen.
    slots[name] = sDef.type === "options"
      ? Array.from({ length: Math.max(sDef.min ?? 1, 2) }, (_, i) => ({ value: `wert-${i}`, label: `Beispiel-Option ${i + 1}` }))
      : `Beispiel ${name}`;
  }
  if (Object.keys(slots).length) spec.slots = slots;

  const childDef = def.spec.children;
  if (childDef && childDef.allowed !== false && depth < 2) {
    const childPattern = childDef.allowed.includes("*") ? "alert" : childDef.allowed[0];
    spec.children = [sampleSpec(childPattern, depth + 1)];
  }
  return spec;
}

/* ---- axe in jsdom ---- */

const css = readFileSync("dist/tokens.css", "utf8") + readFileSync("src/styles/components.css", "utf8");

async function runAxe(name, markup) {
  // Seiten-Shell ist Test-Harness (lang, title, h1, main als Landmark) –
  // geprueft wird das Expander-Fragment darin.
  const page = `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>AXDS A11y-Check</title><style>${css}</style></head><body><main><h1>A11y-Check: ${name}</h1>${markup}</main></body></html>`;
  const dom = new JSDOM(page, { runScripts: "outside-only", pretendToBeVisual: true });
  dom.window.eval(axeSource);
  const results = await dom.window.axe.run(dom.window.document.documentElement, {
    rules: { "color-contrast": { enabled: false } } // jsdom hat kein Layout/Rendering
  });
  return results.violations;
}

/* ---- Durchlauf ---- */

/**
 * Patterns mit `spec.parent` sind nur in ihrem Kontext gueltiges HTML – ein
 * <li ds-feature> ohne <ul> waere eine axe-Violation, die nichts ueber das
 * Pattern aussagt, sondern ueber den Testaufbau. Der Kontext kommt deshalb
 * aus dem Vertrag: Das Sample wird in sein deklariertes Eltern-Pattern
 * eingesetzt, statt den Verstoss im Gate zu unterdruecken.
 */
function sampleInContext(patternName) {
  const parents = registry.patterns[patternName].spec?.parent;
  if (!parents?.length) return sampleSpec(patternName);
  return { ...sampleSpec(parents[0]), children: [sampleSpec(patternName)] };
}

const targets = [
  ...Object.keys(registry.patterns).map(p => ({ name: `pattern:${p}`, spec: sampleInContext(p) })),
  ...GOLDEN_FIXTURES.map(({ name, specPath }) => ({ name: `fixture:${name}`, spec: JSON.parse(readFileSync(specPath, "utf8")) }))
];

let failed = 0;
for (const { name, spec } of targets) {
  const violations = await runAxe(name, expand(spec, registry));
  if (violations.length) {
    failed++;
    console.error(`FAIL ${name}: ${violations.length} axe-Violation(s)`);
    for (const v of violations) {
      console.error(`  - [${v.id}] ${v.impact}: ${v.help}`);
      for (const n of v.nodes.slice(0, 3)) console.error(`      ${n.html.slice(0, 120)}`);
    }
  } else {
    console.log(`ok   ${name}`);
  }
}

if (failed) {
  console.error(`\n${failed}/${targets.length} Ziele mit axe-Violations – Build failt.`);
  process.exit(1);
}
console.log(`\n${targets.length} Ziele axe-sauber (WCAG-Regelwerk, ohne Rendering-Regeln).`);
