/**
 * Provenienz: Aussage oder Annahme?
 *
 * Kernidee des Verifikations-Konzepts (docs/intent-verifikation.md): Die
 * Herkunft einer Angabe wird aus Intent-Text und Spec BERECHNET, nicht vom
 * Produzenten behauptet. Derselbe Annotator laeuft ueber Demo-Parser- und
 * Modell-Ausgaben - ein Modell kann seine Annahmen nicht verschweigen.
 *
 * Fehlerrichtung ist bewusst konservativ: Im Zweifel wird etwas als Annahme
 * markiert (eine Zeile zu viel zum Abhaken), nie faelschlich als belegt.
 * Keine Imports: laeuft identisch in Node (Tests) und Browser (Studio).
 */

const PFLICHT_RE = /pflicht|erforderlich|required|\bmuss\b/;

function norm(s) {
  return String(s).toLowerCase().replace(/[-_.]/g, "");
}

/** Treffer nur am Wortanfang – "ort" schlaegt nicht in "Passwort" an
 *  (derselbe Falsch-Positiv-Schutz wie im Demo-Parser). */
function wordStart(haystackNorm, tokenNorm) {
  const re = new RegExp("(?:^|[^a-z0-9äöüß])" + tokenNorm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return re.test(haystackNorm);
}

/**
 * Kommt ein signifikantes Wort des Texts im Intent vor?
 * Zwei Richtungen, beide wortanfangs-gebunden:
 *  (a) ein Label-Wort steht am Wortanfang im Intent ("Nachricht" in "... mit nachricht")
 *  (b) ein Intent-Wort (>= 4 Zeichen) ist Praefix eines Label-Worts
 *      ("email" -> "emailadresse", nachdem Bindestriche normalisiert sind)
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

/** Wert an einem Segment-Pfad lesen (fuer touch-=-verify im Studio). */
export function getAtSegs(spec, segs) {
  let cur = spec;
  for (const s of segs) {
    if (cur == null) return undefined;
    cur = cur[s];
  }
  return cur;
}

/**
 * Annahmen-Liste: [{ path, segs, text, reason }]
 * - Feld ohne Label-Beleg im Intent  -> Annahme (ganzer Knoten)
 * - required:true ohne Pflicht-Vokabular -> Annahme (Attribut)
 * - Formular-Titel / Submit-Label ohne Beleg -> Annahme (Slot)
 * - Options-Liste ohne einen belegten Eintrag -> eine Annahme pro Liste
 * - Alert-Inhalt ohne Beleg -> Annahme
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
