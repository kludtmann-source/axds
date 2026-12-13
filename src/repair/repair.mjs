/**
 * AXDS repair loop – the second building block of "AI-ready".
 * The structured expander errors ({code, path, message} with a JSON path)
 * are built as machine feedback: they go back to the spec producer
 * (typically an LLM), which proposes a corrected spec.
 *
 * The loop is LLM-agnostic: `propose` is an arbitrary (async) function
 *   ({ spec, errors, feedback }) => corrected spec
 * – an API call, a human, or a deterministic fixer (demo/tests).
 * The expander stays the only authority: the loop ends only when
 * validate() is empty. Nothing is "tolerated".
 */
import { validate, expand } from "../expander/expand.mjs";

/**
 * Format the error list as LLM feedback: compact, with JSON paths, plus the
 * spec contracts of the patterns actually used – the model should correct
 * against the contract, not guess.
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

  // Global escape routes instead of local prohibitions: on children.notAllowed the
  // message only says what does not work HERE. Without the inverse index a
  // model tries the same two forbidden positions alternately (observed:
  // form in section -> form in page -> back). That is why this also states
  // where the rejected pattern may stand at all.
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
 * Validate -> feedback -> proposal -> validate again, until error-free
 * or maxRounds repair attempts are used up.
 *
 * Return: { ok, spec, html?, rounds, history }
 *   rounds  = number of repair proposals used (0 = spec was valid immediately)
 *   history = per failed round { round, errors, spec } (spec BEFORE the fix)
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
