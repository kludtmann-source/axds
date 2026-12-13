/**
 * A11y gate (phase-2 hardening): axe-core over the EXPANDED markup.
 * This turns "a11y-first" from an architectural claim into a checked
 * invariant: violations fail the build, like any other governance violation.
 *
 * What is checked:
 *   1. Sample specs generated deterministically from the registry CONTRACTS –
 *      per pattern all slots filled (incl. error branch => aria-invalid path).
 *      A new pattern is thus AUTOMATICALLY in the a11y gate, without test upkeep.
 *   2. The golden fixtures (schaden-melden, kitchen-sink) as realistic trees.
 *
 * Boundary (deliberate): jsdom does not render – color contrast & co. need real
 * layout and are disabled here. That would be the Playwright extension.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { JSDOM } from "jsdom";
import { expand } from "../src/expander/expand.mjs";
import { GOLDEN_FIXTURES } from "../test/fixtures/fixtures.mjs";

const require = createRequire(import.meta.url);
const axeSource = readFileSync(require.resolve("axe-core"), "utf8");
const registry = JSON.parse(readFileSync("dist/registry.json", "utf8"));

/* ---- Sample spec deterministically from the contract ---- */

function sampleAttrValue(name, aDef) {
  // The contract may supply an example – mandatory as soon as a pattern constraint
  // hangs off the attribute (enforced in the meta-schema). This generator thus never has to guess.
  if (aDef.sample !== undefined) return aDef.sample;
  if (aDef.enum) return aDef.default ?? aDef.enum[0];
  if (aDef.type === "boolean") return true;
  return `sample-${name}`; // satisfies ^[A-Za-z][A-Za-z0-9_-]*$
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
    // Fill ALL slots: check description/error branches too (aria-invalid path).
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
  // Page shell is a test harness (lang, title, h1, main as landmark) –
  // what is checked is the expander fragment inside it.
  const page = `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>AXDS A11y-Check</title><style>${css}</style></head><body><main><h1>A11y-Check: ${name}</h1>${markup}</main></body></html>`;
  const dom = new JSDOM(page, { runScripts: "outside-only", pretendToBeVisual: true });
  dom.window.eval(axeSource);
  const results = await dom.window.axe.run(dom.window.document.documentElement, {
    rules: { "color-contrast": { enabled: false } } // jsdom has no layout/rendering
  });
  return results.violations;
}

/* ---- Run ---- */

/**
 * Patterns with `spec.parent` are valid HTML only in their context – a
 * <li ds-feature> without a <ul> would be an axe violation that says nothing about the
 * pattern, but about the test setup. The context therefore comes
 * from the contract: the sample is placed into its declared parent pattern,
 * instead of suppressing the violation in the gate.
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
