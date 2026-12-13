/**
 * Provenance: stated fact or assumption?
 *
 * Core idea of the verification concept (docs/intent-verifikation.md): the
 * origin of a value is COMPUTED from the intent text and spec, not claimed
 * by the producer. The same annotator runs over demo-parser and model
 * outputs - a model cannot hide its assumptions.
 *
 * The error direction is deliberately conservative: when in doubt, something
 * is marked as an assumption (one line too many to review), never falsely as
 * evidenced. No imports: runs identically in Node (tests) and browser (Studio).
 */

const PFLICHT_RE = /pflicht|erforderlich|required|\bmuss\b/;

function norm(s) {
  return String(s).toLowerCase().replace(/[-_.]/g, "");
}

/** Match only at a word boundary – "ort" does not trigger inside "Passwort"
 *  (the same false-positive guard as in the demo parser). */
function wordStart(haystackNorm, tokenNorm) {
  const re = new RegExp("(?:^|[^a-z0-9äöüß])" + tokenNorm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return re.test(haystackNorm);
}

/**
 * Does a significant word from the text appear in the intent?
 * Two directions, both bound to word boundaries:
 *  (a) a label word appears at a word boundary in the intent ("Nachricht" in "... mit nachricht")
 *  (b) an intent word (>= 4 chars) is a prefix of a label word
 *      ("email" -> "emailadresse", after hyphens have been normalized)
 */
export function mentionedIn(intentNorm, text) {
  const labelWords = norm(String(text).toLowerCase()).split(/[^a-z0-9äöüß]+/).filter(t => t.length >= 3);
  if (labelWords.some(t => wordStart(intentNorm, t))) return true;
  const intentWords = intentNorm.split(/[^a-z0-9äöüß]+/).filter(w => w.length >= 4);
  return intentWords.some(w => labelWords.some(lw => lw.startsWith(w)));
}

function segsToPath(segs) {
  return "$" + segs.map(s => (typeof s === "number" ? `[${s}]` : `.${s}`)).join("");
}

/** Read the value at a segment path (for touch-=-verify in the Studio). */
export function getAtSegs(spec, segs) {
  let cur = spec;
  for (const s of segs) {
    if (cur == null) return undefined;
    cur = cur[s];
  }
  return cur;
}

/**
 * Assumptions list: [{ path, segs, text, reason }]
 * - Field with no label evidence in the intent  -> assumption (whole node)
 * - required:true without obligation vocabulary -> assumption (attribute)
 * - Form title / submit label without evidence -> assumption (slot)
 * - Options list without a single evidenced entry -> one assumption per list
 * - Alert content without evidence -> assumption
 */
export function annotateAssumptions(intent, spec) {
  const intentNorm = norm(intent);
  const pflichtStated = PFLICHT_RE.test(String(intent).toLowerCase());
  const out = [];
  const push = (segs, text, reason) => out.push({ path: segsToPath(segs), segs, text, reason });

  (function walk(node, segs) {
    if (typeof node !== "object" || node === null) return;
    const slots = node.slots ?? {};
    const attrs = node.attrs ?? {};
    const label = slots.label;

    if (node.pattern === "form") {
      if (slots.title !== undefined && !mentionedIn(intentNorm, slots.title)) {
        push([...segs, "slots", "title"], `Titel „${slots.title}"`, "im Intent nicht genannt");
      }
      if (slots.submitLabel !== undefined && !mentionedIn(intentNorm, slots.submitLabel)) {
        push([...segs, "slots", "submitLabel"], `Absenden-Beschriftung „${slots.submitLabel}"`, "im Intent nicht genannt");
      }
    } else if (label !== undefined && !mentionedIn(intentNorm, label)) {
      push(segs, `Feld „${label}"`, "im Intent nicht genannt – ergänzt");
    }

    if (attrs.required === true && !pflichtStated) {
      push([...segs, "attrs", "required"], `„${label ?? attrs.name}" ist Pflicht`, "Pflicht im Intent nicht erwähnt");
    }

    if (Array.isArray(slots.options) && !slots.options.some(o => mentionedIn(intentNorm, o.label))) {
      const preview = slots.options.map(o => o.label).join(", ");
      push([...segs, "slots", "options"], `Auswahl für „${label}": ${preview}`, "Optionen im Intent nicht genannt");
    }

    if (node.pattern === "alert" && slots.content !== undefined && !mentionedIn(intentNorm, slots.content)) {
      push([...segs, "slots", "content"], `Hinweis „${slots.content}"`, "im Intent nicht genannt");
    }

    (node.children ?? []).forEach((c, i) => walk(c, [...segs, "children", i]));
  })(spec, []);

  return out;
}
