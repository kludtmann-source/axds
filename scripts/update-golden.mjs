/** Golden-Files BEWUSST regenerieren: nur ausfuehren, wenn eine Markup-Aenderung
 *  gewollt ist – der Diff der .html-Dateien im Review IST die Aenderungskontrolle.
 *  Der Determinismus-Beweis dazu lebt in test/golden.test.mjs (byte-exakter Vergleich). */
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
