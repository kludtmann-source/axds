/**
 * AXDS Intent-Pipeline: Prosa-Intent -> gueltige Spec -> UI.
 * Das ist der Vollzug des Grundgesetzes: Das LLM emittiert eine SPEC gegen
 * dist/spec.schema.json – niemals Markup. Danach greift die bestehende
 * Maschinerie: validate() als einzige Autoritaet, Repair-Loop bei Fehlern,
 * Expander fuer das kanonische Markup.
 *
 * LLM-agnostisch: `llm` ist ein injizierbarer Transport
 *   async ({ system, user }) => string (Rohantwort des Modells)
 * – Anthropic-API, anderes Modell, Mock im Test: alles derselbe Pfad.
 */
import { repairLoop } from "../repair/repair.mjs";

/** Kompakte Vertragssicht fuer den Prompt: Spec-Vertraege + A11y-Constraints,
 *  ohne Expansions-Templates (die gehen das LLM nichts an). */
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

/** Modelle antworten gern mit ```json-Zaeunen – tolerant extrahieren. */
export function extractJson(raw) {
  const text = String(raw).trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(text);
  const candidate = (fenced ? fenced[1] : text).trim();
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1) throw new Error("Modellantwort enthaelt kein JSON-Objekt.");
  return JSON.parse(candidate.slice(start, end + 1));
}

/** FNV-1a ueber dem System-Prompt: kompakte, browser-taugliche promptVersion
 *  (kein node:crypto - das Modul laeuft inlined im Studio). */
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
 * Runde 0: Intent als User-Prompt. Reparatur-Runden: strukturierte Fehlerliste
 * + Vertraege als Feedback (formatErrorsForLLM via repairLoop).
 *
 * Die Pipeline schreibt die Herkunft automatisch in die Spec (provenance,
 * AP Audit): producer, Modell, Prompt-Version (Hash), Schema-Version,
 * Reparaturrunden, Zeitstempel. Nicht expansionsrelevant - der Expander
 * liefert byte-identisches Markup mit und ohne. `now` ist injizierbar,
 * damit Tests deterministisch bleiben.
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
