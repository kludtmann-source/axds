/**
 * Intent provider: the enhancement ladder as configuration, not an
 * ad-hoc fallback (AP 9).
 *
 *   Tier 1  on-device   Chrome Prompt API (Gemini Nano), responseConstraint
 *                        = the exported registry schema. Browser only.
 *   Tier 2  anthropic   Server model via the existing pipeline.
 *   Tier 3  offline     Deterministic demo parser (an honest null instead
 *                        of a hallucination) - the eval baseline.
 *
 * The lowest rung of the ladder is not a provider question: plain HTML
 * works without any model at all.
 *
 * Uniform interface:
 *   provider.name                 → "on-device" | "anthropic" | "offline"
 *   provider.produce(intentText)  → { ok, spec?, html?, rounds?, history?, reason? }
 *
 * Transports are injectable (fetchImpl, languageModel) - tests run without
 * a network and without Chrome. Import lines are stripped during browser
 * inlining (Studio idiom); in Node they run normally.
 */

import { specFromIntent } from "./intent.mjs";
import { parseIntentDemo } from "../intent/demo-parser.mjs";
import { validate, expand } from "../expander/expand.mjs";

/** Tier 3: deterministic parser, no provenance requirement (producer would be "tool"). */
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

/** Tier 2: Anthropic transport - previously duplicated in scripts/intent.mjs and
 *  scripts/eval-intent.mjs, now defined once here. */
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
 * Tier 1: Chrome Prompt API (Gemini Nano). `languageModel` is the
 * injectable global (in the browser: window.LanguageModel; in Node: undefined
 * → provider honestly reports itself as unavailable).
 * availability() is called with the same options as create()/prompt() —
 * otherwise you measure the availability of a different model.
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
      // Constrained decoding: the exported schema as responseConstraint.
      // The repair loop stays active regardless - it catches gaps left by
      // constrained decoding; the round difference versus the server
      // measurement series is exactly the interesting number (AP 9.4).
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
