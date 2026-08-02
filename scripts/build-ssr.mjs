/** Beweist die SSR/No-JS-Behauptung konkret: der Expander laeuft hier serverseitig
 *  (Build-Zeit, Node) und schreibt dist/ssr.html – eine statische Seite OHNE Runtime-JS.
 *  Das kanonische Markup besteht aus nativen Elementen (form/label/input/button) und ist
 *  damit ohne JavaScript bedien- und absendbar; die Runtime waere reines Enhancement. */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { expand } from "../src/expander/expand.mjs";
import { faviconDataUri } from "../src/brand/mark.mjs";

const registry = JSON.parse(readFileSync("dist/registry.json", "utf8"));
const spec = JSON.parse(readFileSync("specs/examples/kontakt.json", "utf8"));
const tokensCss = readFileSync("dist/tokens.css", "utf8");
const componentsCss = readFileSync("src/styles/components.css", "utf8");

const markup = expand(spec, registry);

const html = `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AXDS – SSR / No-JS Beweis</title>
<link rel="icon" href="${faviconDataUri()}">
<style>
${tokensCss}
${componentsCss}
body {
  margin: 0; font-family: "Geist", system-ui, sans-serif;
  background: var(--ax-color-surface-page); color: var(--ax-color-text-default);
  padding: var(--ax-space-inset-region);
}
main { max-inline-size: 40rem; margin-inline: auto; }
</style>
</head>
<body>
<main>
${markup}
</main>
<!-- Bewusst ohne eingebettetes Skript: die Runtime ist Progressive Enhancement, nicht Voraussetzung. -->
</body>
</html>
`;

mkdirSync("dist", { recursive: true });
writeFileSync("dist/ssr.html", html);
const kb = Math.round(Buffer.byteLength(html) / 1024);
console.log(`ssr.html geschrieben (${kb} KB, serverseitig expandiert, ohne Runtime-JS bedienbar)`);
