/** Regenerate golden files DELIBERATELY: only run when a markup change
 *  is wanted – the diff of the .html files in review IS the change control.
 *  The determinism proof for it lives in test/golden.test.mjs (byte-exact comparison). */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { expand } from "../src/expander/expand.mjs";
import { GOLDEN_FIXTURES } from "../test/fixtures/fixtures.mjs";

const registry = JSON.parse(readFileSync("dist/registry.json", "utf8"));
mkdirSync("test/golden", { recursive: true });
for (const { name, specPath } of GOLDEN_FIXTURES) {
  const spec = JSON.parse(readFileSync(specPath, "utf8"));
  writeFileSync(`test/golden/${name}.html`, expand(spec, registry) + "\n");
  console.log(`test/golden/${name}.html geschrieben`);
}
