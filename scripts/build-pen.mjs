/** Designer-Drop-in: Spec -> dist/pen.html (ein File, CodePen-tauglich).
 *    node scripts/build-pen.mjs [spec.json] [out.html] [Titel]
 *  Default: specs/examples/kontakt.json (generischer Alltagsfall) -> dist/pen.html */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { buildPen } from "../src/pen/pen.mjs";
import { faviconDataUri } from "../src/brand/mark.mjs";

const [specPath = "specs/examples/kontakt.json", outPath = "dist/pen.html", title] = process.argv.slice(2);

const registry = JSON.parse(readFileSync("dist/registry.json", "utf8"));
const spec = JSON.parse(readFileSync(specPath, "utf8"));

const html = buildPen(spec, registry, {
  faviconHref: faviconDataUri(),
  title: title ?? `AXDS Pen – ${specPath}`,
  tokensCss: readFileSync("dist/tokens.css", "utf8"),
  componentsCss: readFileSync("src/styles/components.css", "utf8"),
  runtimeJs: readFileSync("src/runtime/runtime.js", "utf8")
});

mkdirSync("dist", { recursive: true });
writeFileSync(outPath, html);
console.log(`${outPath} geschrieben (${Math.round(html.length / 1024)} KB, selbst-enthalten: Tokens editierbar, Markup read-only, Token-Export eingebaut)`);
