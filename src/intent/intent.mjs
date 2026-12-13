/**
 * AXDS intent pipeline: prose intent -> valid spec -> UI.
 * This is the enforcement of the constitution: the LLM emits a SPEC against
 * dist/spec.schema.json – never markup. Then the existing machinery takes
 * over: validate() as the sole authority, repair loop on errors, expander
 * for the canonical markup.
 *
 * LLM-agnostic: `llm` is an injectable transport
 *   async ({ system, user }) => string (the model's raw response)
 * – Anthropic API, another model, a mock in tests: all the same path.
 */
import { repairLoop } from "../repair/repair.mjs";

/** Compact contract view for the prompt: spec contracts + a11y constraints,
 *  without expansion templates (those are none of the LLM's business). */
export function contractDigest(registry) {
  const out = {};
  for (const [name, def] of Object.entries(registry.patterns)) {
    out[name] = { description: def.description, spec: def.spec, constraints: def.a11y?.constraints ?? [] };
  }
  return out;
}

export function buildSystemPrompt(registry, schema) {
  return [
    "Du bist der Spec-Emitter des AXDS Design Systems (a11y-first).",
    "Du beantwortest UI-Intents AUSSCHLIESSLICH mit einer einzelnen Spec als JSON.",
    "NIE HTML. NIE Markup. NIE Erklaertext. Nur das JSON-Objekt.",
    "",
    "Die Spec muss gegen dieses JSON Schema valide sein:",
    JSON.stringify(schema),
    "",
    "Pattern-Vertraege (Attribute, Slots, erlaubte Kinder, A11y-Constraints):",
    JSON.stringify(contractDigest(registry)),
    "",
    "Regeln:",
    "- Formulare: pattern \"form\" stellt den Submit selbst – keinen Button hinzufuegen.",
    "- Feldnamen: technisch (^[A-Za-z][A-Za-z0-9_-]*$), Labels: menschenlesbar, deutsch.",
    "- Auswahl mit <= 4 festen Optionen: radio-group. Laengere Listen: select. Freitext mit Vorschlaegen: combobox.",
    "- Mehrzeiliger Text: textarea. Layout-Gruppierung: stack.",
    "- Keine Platzhalter-als-Label. Jedes Feld hat ein echtes Label."
  ].join("\n");
}

/** Models like to respond with ```json fences – extract tolerantly. */
export function extractJson(raw) {
  const text = String(raw).trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(text);
  const candidate = (fenced ? fenced[1] : text).trim();
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1) throw new Error("Modellantwort enthaelt kein JSON-Objekt.");
  return JSON.parse(candidate.slice(start, end + 1));
}

/** FNV-1a over the system prompt: a compact, browser-friendly promptVersion
 *  (no node:crypto - this module runs inlined in the Studio). */
export function promptVersion(system) {
  let h = 0x811c9dc5;
  for (let i = 0; i < system.length; i++) {
    h ^= system.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return "fnv1a-" + h.toString(16).padStart(8, "0");
}

/**
 * Intent -> { ok, spec, html, rounds, history }.
 * Round 0: intent as the user prompt. Repair rounds: structured error list
 * + contracts as feedback (formatErrorsForLLM via repairLoop).
 *
 * The pipeline writes provenance into the spec automatically (provenance,
 * AP Audit): producer, model, prompt version (hash), schema version,
 * repair rounds, timestamp. Not expansion-relevant - the expander produces
 * byte-identical markup with or without it. `now` is injectable so that
 * tests stay deterministic.
 */
export async function specFromIntent(intent, registry, schema, llm, { maxRounds = 3, model, now = () => new Date() } = {}) {
  const system = buildSystemPrompt(registry, schema);
  const first = extractJson(await llm({ system, user: `Intent:\n${intent}` }));
  const result = await repairLoop(first, registry, async ({ feedback }) => {
    return extractJson(await llm({ system, user: feedback }));
  }, { maxRounds });

  if (result.ok) {
    result.spec = {
      ...result.spec,
      provenance: {
        producer: "llm",
        ...(model ? { model } : {}),
        promptVersion: promptVersion(system),
        schemaVersion: `${registry.version}+${registry.contentHash}`,
        repairRounds: result.rounds,
        createdAt: now().toISOString(),
      },
    };
  }
  return result;
}
