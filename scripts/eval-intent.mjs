/**
 * Intent eval: turn the anecdote into a metric.
 *
 *   npm run eval:intent                        real model (needs ANTHROPIC_API_KEY/.env)
 *   npm run eval:intent -- --provider=offline  demo parser offline (alias: --demo)
 *
 * The third measurement series (Gemini Nano, Prompt API) runs in the browser
 * harness: npm run build:eval-nano -> dist/eval-nano.html (see docs/eval-ondevice.md) —
 * the same intents, the same schema, the same metrics.
 *
 * Metrics per intent: converged?, repair rounds, assumptions (provenance),
 * patterns used. Aggregated: convergence rate, round distribution,
 * assumptions average. Report: dist/intent-eval.json + console table.
 * The eval deliberately does NOT fail on poor values - it MEASURES. Setting
 * thresholds is a product decision, not a script decision.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createProvider } from "../src/intent/providers.mjs";
import { annotateAssumptions } from "../src/intent/provenance.mjs";

const args = process.argv.slice(2);
const providerArg = args.find(a => a.startsWith("--provider="))?.slice("--provider=".length);
const kind = providerArg ?? (args.includes("--demo") ? "offline" : "anthropic");

const registry = JSON.parse(readFileSync("dist/registry.json", "utf8"));
const schema = JSON.parse(readFileSync("dist/spec.schema.json", "utf8"));
const { intents } = JSON.parse(readFileSync("specs/eval/intents.json", "utf8"));

const model = process.env.AXDS_MODEL || "claude-sonnet-4-5";
let provider;
if (kind === "anthropic") {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    console.error("ANTHROPIC_API_KEY fehlt. Fuer den Offline-Smoke: npm run eval:intent -- --provider=offline");
    process.exit(1);
  }
  provider = createProvider("anthropic", { registry, schema, apiKey, model });
} else {
  provider = createProvider(kind, { registry, schema });
}
// Keep the historical label: the baseline is called "demo-parser" in the report.
const modeLabel = provider.name === "anthropic" ? model : provider.name === "offline" ? "demo-parser" : provider.name;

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
  const started = { id: item.id, mode: modeLabel };
  try {
    const r = await provider.produce(item.text);
    // Warning, not a fail: LLM-produced specs should carry their provenance (audit).
    if (provider.name === "anthropic" && r.ok && !r.spec.provenance) {
      console.warn(`  warn ${item.id}: konvergierte Spec ohne provenance`);
    }
    results.push({
      ...started,
      ok: r.ok,
      rounds: r.ok || r.rounds !== undefined ? r.rounds : undefined,
      assumptions: r.ok ? annotateAssumptions(item.text, r.spec).length : null,
      patterns: r.ok ? usedPatterns(r.spec) : null,
      reason: r.ok ? undefined : r.reason,
      lastErrors: r.ok || !r.history ? undefined : r.history.at(-1)?.errors.map(e => `[${e.code}] ${e.path}`)
    });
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
  mode: modeLabel,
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
if (provider.name === "offline") console.log("\nHinweis: Offline-Modus misst den deterministischen Parser, nicht das Modell. Der Modell-Lauf ist die eigentliche Eval.");
