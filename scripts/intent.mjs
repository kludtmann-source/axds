/**
 * Intent-Anfrage -> UI, als Kommandozeile:
 *
 *   ANTHROPIC_API_KEY=sk-… node scripts/intent.mjs "Kontaktformular mit Name, E-Mail, Nachricht"
 *
 * Ablauf: Intent -> LLM emittiert Spec gegen dist/spec.schema.json ->
 * validate() (einzige Autoritaet) -> ggf. Repair-Runden mit strukturiertem
 * Fehler-Feedback -> Expander -> dist/pen.html (Designer-Drop-in) +
 * dist/intent-spec.json (die Spec als Artefakt).
 *
 * Modell via AXDS_MODEL (Default: claude-sonnet-4-5). Transport ist fetch,
 * keine SDK-Dependency.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { specFromIntent } from "../src/intent/intent.mjs";
import { buildPen } from "../src/pen/pen.mjs";

const intent = process.argv.slice(2).join(" ").trim();
if (!intent) {
  console.error('Aufruf: node scripts/intent.mjs "<Intent, z. B. Kontaktformular mit Name und E-Mail>"');
  process.exit(1);
}
const apiKey = process.env.ANTHROPIC_API_KEY;
if (!apiKey) {
  console.error("ANTHROPIC_API_KEY fehlt (https://console.anthropic.com).");
  process.exit(1);
}
const model = process.env.AXDS_MODEL || "claude-sonnet-4-5";

const registry = JSON.parse(readFileSync("dist/registry.json", "utf8"));
const schema = JSON.parse(readFileSync("dist/spec.schema.json", "utf8"));

async function llm({ system, user }) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01"
    },
    body: JSON.stringify({
      model,
      max_tokens: 4096,
      system,
      messages: [{ role: "user", content: user }]
    })
  });
  if (!res.ok) throw new Error(`Anthropic API ${res.status}: ${await res.text()}`);
  const data = await res.json();
  return data.content.filter(b => b.type === "text").map(b => b.text).join("\n");
}

console.log(`Intent: ${intent}`);
console.log(`Modell: ${model}\n`);

const result = await specFromIntent(intent, registry, schema, llm, { maxRounds: 3, model });

for (const round of result.history) {
  console.log(`Runde ${round.round}: ${round.errors.length} Validierungsfehler`);
  for (const e of round.errors) console.log(`  - [${e.code}] ${e.path}`);
}

if (!result.ok) {
  console.error(`\nNicht konvergiert nach ${result.rounds} Reparaturrunden. Letzte Fehler oben.`);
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
