/**
 * Intent-Provider: die Enhancement-Leiter als Konfiguration, nicht als
 * Ad-hoc-Fallback (AP 9).
 *
 *   Stufe 1  on-device   Chrome Prompt API (Gemini Nano), responseConstraint
 *                        = das exportierte Registry-Schema. Nur im Browser.
 *   Stufe 2  anthropic   Server-Modell ueber die bestehende Pipeline.
 *   Stufe 3  offline     deterministischer Demo-Parser (ehrliches null
 *                        statt Halluzination) - die Eval-Baseline.
 *
 * Die unterste Stufe der Leiter ist keine Provider-Frage: plain HTML
 * funktioniert ohne jedes Modell.
 *
 * Einheitliches Interface:
 *   provider.name                 → "on-device" | "anthropic" | "offline"
 *   provider.produce(intentText)  → { ok, spec?, html?, rounds?, history?, reason? }
 *
 * Transporte sind injizierbar (fetchImpl, languageModel) - Tests laufen
 * ohne Netz und ohne Chrome. Import-Zeilen werden beim Browser-Inlining
 * gestrippt (Studio-Idiom); in Node laufen sie normal.
 */

import { specFromIntent } from "./intent.mjs";
import { parseIntentDemo } from "../intent/demo-parser.mjs";
import { validate, expand } from "../expander/expand.mjs";

/** Stufe 3: deterministischer Parser, keine Provenance-Pflicht (producer waere "tool"). */
export function offlineProvider({ registry }) {
  return {
    name: "offline",
    produce: async (intentText) => {
      const spec = parseIntentDemo(intentText);
      if (!spec) return { ok: false, rounds: 0, reason: "nicht verstanden (ehrliches null)" };
      const errors = validate(spec, registry);
      if (errors.length) return { ok: false, rounds: 0, reason: "Demo-Parser-Spec invalide", errors };
      return { ok: true, spec, html: expand(spec, registry), rounds: 0 };
    },
  };
}

/** Stufe 2: Anthropic-Transport - vorher doppelt in scripts/intent.mjs und
 *  scripts/eval-intent.mjs, jetzt einmal hier. */
export function anthropicProvider({ registry, schema, apiKey, model, fetchImpl = globalThis.fetch, maxRounds = 3 }) {
  if (!apiKey) throw new Error("anthropicProvider braucht apiKey (ANTHROPIC_API_KEY).");
  async function llm({ system, user }) {
    const res = await fetchImpl("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model, max_tokens: 4096, system, messages: [{ role: "user", content: user }] }),
    });
    if (!res.ok) throw new Error(`Anthropic API ${res.status}: ${await res.text()}`);
    const data = await res.json();
    return data.content.filter(b => b.type === "text").map(b => b.text).join("\n");
  }
  return {
    name: "anthropic",
    produce: (intentText) => specFromIntent(intentText, registry, schema, llm, { maxRounds, model }),
  };
}

/**
 * Stufe 1: Chrome Prompt API (Gemini Nano). `languageModel` ist das
 * injizierbare Global (im Browser: window.LanguageModel; in Node: undefined
 * → Provider meldet sich ehrlich als nicht verfuegbar).
 * availability() wird mit denselben Optionen gerufen wie create()/prompt() —
 * sonst misst man die Verfuegbarkeit eines anderen Modells.
 */
export function onDeviceProvider({ registry, schema, languageModel = globalThis.LanguageModel, maxRounds = 3 }) {
  return {
    name: "on-device",
    availability: async () => {
      if (!languageModel?.availability) return "unavailable";
      return languageModel.availability();
    },
    produce: async (intentText) => {
      if (!languageModel?.create) {
        return { ok: false, rounds: 0, reason: "Prompt API nicht verfuegbar (kein LanguageModel-Global)" };
      }
      const state = await languageModel.availability();
      if (state !== "available") {
        return { ok: false, rounds: 0, reason: `Prompt API: Modell ${state} (siehe chrome://on-device-internals)` };
      }
      let session = null;
      // Constrained Decoding: das exportierte Schema als responseConstraint.
      // Der Repair-Loop bleibt trotzdem aktiv - er faengt Luecken des
      // Constrained Decoding ab; die Runden-Differenz zur Server-Messreihe
      // ist genau die interessante Zahl (AP 9.4).
      async function llm({ system, user }) {
        if (!session) session = await languageModel.create({ initialPrompts: [{ role: "system", content: system }] });
        return session.prompt(user, { responseConstraint: schema });
      }
      const result = await specFromIntent(intentText, registry, schema, llm, {
        maxRounds, model: "gemini-nano (prompt-api)",
      });
      session?.destroy?.();
      return result;
    },
  };
}

const FACTORIES = { "offline": offlineProvider, "anthropic": anthropicProvider, "on-device": onDeviceProvider };
export const PROVIDER_KINDS = Object.keys(FACTORIES);

export function createProvider(kind, opts) {
  const factory = FACTORIES[kind];
  if (!factory) throw new Error(`Unbekannter Provider "${kind}". Bekannt: ${PROVIDER_KINDS.join(", ")}`);
  return factory(opts);
}
