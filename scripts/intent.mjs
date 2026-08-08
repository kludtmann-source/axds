/**
 * Intent-Anfrage -> UI, als Kommandozeile:
 *
 *   ANTHROPIC_API_KEY=sk-… node scripts/intent.mjs "Kontaktformular mit Name, E-Mail, Nachricht"
 *   node scripts/intent.mjs --provider=offline "Kontaktformular"   # deterministisch, ohne Key
 *
 * Ablauf: Intent -> Provider emittiert Spec gegen dist/spec.schema.json ->
 * validate() (einzige Autoritaet) -> ggf. Repair-Runden mit strukturiertem
 * Fehler-Feedback -> Expander -> dist/pen.html (Designer-Drop-in) +
 * dist/intent-spec.json (die Spec als Artefakt).
 *
 * Die Enhancement-Leiter ist Konfiguration (src/intent/providers.mjs):
 * on-device (nur Browser, s. dist/eval-nano.html) -> anthropic (AXDS_MODEL,
 * Default claude-sonnet-4-5) -> offline (Demo-Parser).
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createProvider } from "../src/intent/providers.mjs";
import { buildPen } from "../src/pen/pen.mjs";

const args = process.argv.slice(2);
const providerArg = args.find(a => a.startsWith("--provider="))?.slice("--provider=".length);
const intent = args.filter(a => !a.startsWith("--")).join(" ").trim();
if (!intent) {
  console.error('Aufruf: node scripts/intent.mjs [--provider=anthropic|offline] "<Intent>"');
  process.exit(1);
}

const kind = providerArg ?? "anthropic";
const model = process.env.AXDS_MODEL || "claude-sonnet-4-5";
const registry = JSON.parse(readFileSync("dist/registry.json", "utf8"));
const schema = JSON.parse(readFileSync("dist/spec.schema.json", "utf8"));

let provider;
if (kind === "anthropic") {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    console.error("ANTHROPIC_API_KEY fehlt (https://console.anthropic.com). Offline: --provider=offline");
    process.exit(1);
  }
  provider = createProvider("anthropic", { registry, schema, apiKey, model });
} else {
  provider = createProvider(kind, { registry, schema });
}

console.log(`Intent:   ${intent}`);
console.log(`Provider: ${provider.name}${provider.name === "anthropic" ? ` (${model})` : ""}\n`);

const result = await provider.produce(intent);

for (const round of result.history ?? []) {
  console.log(`Runde ${round.round}: ${round.errors.length} Validierungsfehler`);
  for (const e of round.errors) console.log(`  - [${e.code}] ${e.path}`);
}

if (!result.ok) {
  console.error(`\nNicht konvergiert${result.rounds ? ` nach ${result.rounds} Reparaturrunden` : ""}.${result.reason ? ` Grund: ${result.reason}` : " Letzte Fehler oben."}`);
  process.exit(1);
}

mkdirSync("dist", { recursive: true });
writeFileSync("dist/intent-spec.json", JSON.stringify(result.spec, null, 2) + "\n");

const html = buildPen(result.spec, registry, {
  title: `AXDS Pen – ${intent.slice(0, 60)}`,
  tokensCss: readFileSync("dist/tokens.css", "utf8"),
  componentsCss: readFileSync("src/styles/components.css", "utf8"),
  runtimeJs: readFileSync("src/runtime/runtime.js", "utf8")
});
writeFileSync("dist/pen.html", html);

console.log(`\nSpec gueltig nach ${result.rounds} Reparaturrunde(n).`);
console.log("dist/intent-spec.json geschrieben (die Spec).");
console.log(`dist/pen.html geschrieben (${Math.round(html.length / 1024)} KB) – oeffnen oder in CodePen pasten.`);
