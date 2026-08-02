/**
 * AXDS Repair-Loop – der zweite Baustein von "AI-ready".
 * Die strukturierten Expander-Fehler ({code, path, message} mit JSON-Path)
 * sind als Maschinen-Feedback gebaut: Sie gehen an den Spec-Produzenten
 * (typischerweise ein LLM) zurueck, der eine korrigierte Spec vorschlaegt.
 *
 * Der Loop ist LLM-agnostisch: `propose` ist eine beliebige (async) Funktion
 *   ({ spec, errors, feedback }) => korrigierte Spec
 * – ein API-Call, ein Mensch, oder ein deterministischer Fixer (Demo/Tests).
 * Der Expander bleibt die einzige Autoritaet: Der Loop endet nur, wenn
 * validate() leer ist. Nichts wird "toleriert".
 */
import { validate, expand } from "../expander/expand.mjs";

/**
 * Fehlerliste als LLM-Feedback formatieren: kompakt, mit JSON-Paths, plus die
 * Spec-Vertraege der tatsaechlich verwendeten Patterns – das Modell soll gegen
 * den Vertrag korrigieren, nicht raten.
 */
export function formatErrorsForLLM(spec, errors, registry) {
  const used = new Set();
  (function walk(node) {
    if (typeof node !== "object" || node === null) return;
    if (typeof node.pattern === "string" && registry.patterns[node.pattern]) used.add(node.pattern);
    for (const child of node.children ?? []) walk(child);
  })(spec);

  const contracts = [...used].sort().map(p => {
    const def = registry.patterns[p];
    return `### Vertrag "${p}"\n` + JSON.stringify({ spec: def.spec, a11y: def.a11y ?? null }, null, 2);
  });

  // Globale Auswege statt lokaler Verbote: Bei children.notAllowed sagt die
  // Meldung nur, was HIER nicht geht. Ohne den Umkehr-Index probiert ein
  // Modell dieselben zwei verbotenen Positionen im Wechsel (beobachtet:
  // form in section -> form in page -> zurueck). Deshalb steht hier
  // zusaetzlich, wo das abgelehnte Pattern ueberhaupt stehen darf.
  const rejected = [...new Set(errors.filter(e => e.code === "children.notAllowed" && e.child).map(e => e.child))];
  const escapeHints = rejected.map(p => {
    const parents = Object.values(registry.patterns)
      .filter(d => Array.isArray(d.spec.children?.allowed) &&
        (d.spec.children.allowed.includes(p) || d.spec.children.allowed.includes("*")))
      .map(d => d.pattern).sort();
    return `- "${p}" ist zulaessig in: ${parents.length ? parents.join(", ") : "(nirgends)"} – oder als Wurzel der Spec.`;
  });

  return [
    "Die folgende AXDS-Spec ist ungueltig. Korrigiere sie minimal-invasiv.",
    "Antworte NUR mit der korrigierten Spec als JSON – kein Markup, kein Kommentar.",
    "",
    "## Spec",
    JSON.stringify(spec, null, 2),
    "",
    "## Fehler (code @ path)",
    ...errors.map(e => `- [${e.code}] ${e.path}: ${e.message}`),
    ...(escapeHints.length ? ["", "## Wo abgelehnte Patterns stehen duerfen (Umkehr-Index der Governance)", ...escapeHints] : []),
    "",
    ...contracts
  ].join("\n");
}

/**
 * Validieren -> Feedback -> Vorschlag -> erneut validieren, bis fehlerfrei
 * oder maxRounds Reparaturversuche verbraucht sind.
 *
 * Rueckgabe: { ok, spec, html?, rounds, history }
 *   rounds  = Anzahl benutzter Reparaturvorschlaege (0 = Spec war sofort gueltig)
 *   history = pro fehlgeschlagener Runde { round, errors, spec } (Spec VOR dem Fix)
 */
export async function repairLoop(initialSpec, registry, propose, { maxRounds = 3, onRound } = {}) {
  let spec = initialSpec;
  const history = [];
  for (let round = 0; ; round++) {
    const errors = validate(spec, registry);
    if (errors.length === 0) {
      return { ok: true, spec, html: expand(spec, registry), rounds: round, history };
    }
    history.push({ round, errors, spec });
    onRound?.({ round, errors, spec });
    if (round >= maxRounds) {
      return { ok: false, spec, rounds: round, history };
    }
    spec = await propose({ spec, errors, feedback: formatErrorsForLLM(spec, errors, registry) });
  }
}
