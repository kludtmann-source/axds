/**
 * Intent-Eval: aus der Anekdote eine Metrik machen.
 *
 *   npm run eval:intent            echtes Modell (braucht ANTHROPIC_API_KEY/.env)
 *   npm run eval:intent -- --demo  Demo-Parser offline (Smoke, auch fuer CI denkbar)
 *
 * Metriken pro Intent: konvergiert?, Reparaturrunden, Annahmen (Provenienz),
 * benutzte Patterns. Aggregiert: Konvergenzrate, Runden-Verteilung,
 * Annahmen-Schnitt. Report: dist/intent-eval.json + Konsolen-Tabelle.
 * Der Eval failt bewusst NICHT bei schlechten Werten - er MISST. Grenzwerte
 * festzulegen ist eine Produktentscheidung, keine Skriptentscheidung.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { specFromIntent } from "../src/intent/intent.mjs";
import { parseIntentDemo } from "../src/intent/demo-parser.mjs";
import { annotateAssumptions } from "../src/intent/provenance.mjs";
import { validate } from "../src/expander/expand.mjs";

const demoMode = process.argv.includes("--demo");
const registry = JSON.parse(readFileSync("dist/registry.json", "utf8"));
const schema = JSON.parse(readFileSync("dist/spec.schema.json", "utf8"));
const { intents } = JSON.parse(readFileSync("specs/eval/intents.json", "utf8"));

const apiKey = process.env.ANTHROPIC_API_KEY;
if (!demoMode && !apiKey) {
  console.error("ANTHROPIC_API_KEY fehlt. Fuer den Offline-Smoke: npm run eval:intent -- --demo");
  process.exit(1);
}
const model = process.env.AXDS_MODEL || "claude-sonnet-4-5";

async function llm({ system, user }) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model, max_tokens: 4096, system, messages: [{ role: "user", content: user }] })
  });
  if (!res.ok) throw new Error(`Anthropic API ${res.status}: ${await res.text()}`);
  const data = await res.json();
  return data.content.filter(b => b.type === "text").map(b => b.text).join("\n");
}

function usedPatterns(spec) {
  const out = new Set();
  (function walk(n) {
    if (!n || typeof n !== "object") return;
    if (n.pattern) out.add(n.pattern);
    for (const c of n.children ?? []) walk(c);
  })(spec);
  return [...out].sort();
}

const results = [];
for (const item of intents) {
  const started = { id: item.id, mode: demoMode ? "demo" : model };
  try {
    if (demoMode) {
      const spec = parseIntentDemo(item.text);
      if (!spec) {
        results.push({ ...started, ok: false, reason: "nicht verstanden (ehrliches null)" });
      } else {
        const errs = validate(spec, registry);
        results.push({
          ...started,
          ok: errs.length === 0,
          rounds: 0,
          assumptions: annotateAssumptions(item.text, spec).length,
          patterns: usedPatterns(spec)
        });
      }
    } else {
      const r = await specFromIntent(item.text, registry, schema, llm, { maxRounds: 3, model });
      // Warnung, kein Fail: LLM-erzeugte Specs sollen ihre Herkunft tragen (Audit).
      if (r.ok && !r.spec.provenance) console.warn(`  warn ${item.id}: konvergierte Spec ohne provenance`);
      results.push({
        ...started,
        ok: r.ok,
        rounds: r.rounds,
        assumptions: r.ok ? annotateAssumptions(item.text, r.spec).length : null,
        patterns: r.ok ? usedPatterns(r.spec) : null,
        lastErrors: r.ok ? undefined : r.history.at(-1)?.errors.map(e => `[${e.code}] ${e.path}`)
      });
    }
  } catch (e) {
    results.push({ ...started, ok: false, reason: String(e.message).slice(0, 160) });
  }
  const last = results.at(-1);
  console.log(
    (last.ok ? "ok  " : "FAIL") + ` ${item.id.padEnd(22)}` +
    (last.rounds !== undefined ? ` Runden: ${last.rounds}` : "") +
    (last.assumptions != null ? `  Annahmen: ${last.assumptions}` : "") +
    (last.reason ? `  (${last.reason})` : "")
  );
}

const okResults = results.filter(r => r.ok);
const summary = {
  mode: demoMode ? "demo-parser" : model,
  total: results.length,
  konvergenzrate: Math.round((okResults.length / results.length) * 100) / 100,
  rundenVerteilung: okResults.reduce((acc, r) => { const k = "runde" + r.rounds; acc[k] = (acc[k] ?? 0) + 1; return acc; }, {}),
  annahmenSchnitt: okResults.length
    ? Math.round(okResults.reduce((s, r) => s + (r.assumptions ?? 0), 0) / okResults.length * 10) / 10
    : null
};

mkdirSync("dist", { recursive: true });
writeFileSync("dist/intent-eval.json", JSON.stringify({ summary, results }, null, 2) + "\n");

console.log("\n=== Zusammenfassung ===");
console.log(`Modus:          ${summary.mode}`);
console.log(`Konvergenzrate: ${okResults.length}/${results.length} (${summary.konvergenzrate * 100}%)`);
console.log(`Runden:         ${JSON.stringify(summary.rundenVerteilung)}`);
console.log(`Ø Annahmen:     ${summary.annahmenSchnitt}`);
console.log("Report: dist/intent-eval.json");
if (demoMode) console.log("\nHinweis: Demo-Modus misst den deterministischen Parser, nicht das Modell. Der Modell-Lauf ist die eigentliche Eval.");
