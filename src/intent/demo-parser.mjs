/**
 * Demo parser: deterministic intent -> spec, WITHOUT a model.
 *
 * The purpose is honesty in two directions. First: the published Studio
 * page should let every visitor experience the complete verification flow
 * (readback, assumptions, export gate), even without an API key. Second: it
 * proves that verification hangs on the PRODUCT (the spec), not the producer
 * - the same annotator, the same gate, whether keywords or a model produced
 * the spec here.
 *
 * Deliberately word-based and small: when the parser does not understand, it
 * says so (null) - the UI then shows example intents instead of a
 * hallucination. No imports: runs identically in Node (tests) and browser (Studio).
 */

/** Normalization for word comparisons: lowercase, strip hyphens/dots. */
export function normIntent(s) {
  return String(s).toLowerCase().replace(/[-_.]/g, "");
}

/**
 * Match only at a WORD BOUNDARY: "ort" must not trigger inside "Passwort",
 * but should match "Ort" and "Ortsangabe". Substring matching was the
 * classic false-positive generator ("Passwort" -> field "Ort").
 * Returns: index of the match or -1.
 */
export function wordStartIndex(haystackNorm, keyNorm) {
  const re = new RegExp("(?:^|[^a-z0-9äöüß])" + keyNorm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const m = re.exec(haystackNorm);
  if (!m) return -1;
  return m.index + m[0].length - keyNorm.length;
}

const FIELD_LEXICON = [
  { id: "name", keys: ["name", "vorname", "nachname"], node: { pattern: "text-field", attrs: { name: "name" }, slots: { label: "Name" } } },
  { id: "email", keys: ["email", "mail"], node: { pattern: "text-field", attrs: { name: "email", inputType: "email" }, slots: { label: "E-Mail-Adresse" } } },
  { id: "telefon", keys: ["telefon", "handy", "rueckruf", "rückruf", "phone"], node: { pattern: "text-field", attrs: { name: "telefon", inputType: "tel" }, slots: { label: "Telefon" } } },
  { id: "firma", keys: ["firma", "unternehmen", "organisation"], node: { pattern: "text-field", attrs: { name: "firma" }, slots: { label: "Firma" } } },
  { id: "betreff", keys: ["betreff", "thema"], node: { pattern: "text-field", attrs: { name: "betreff" }, slots: { label: "Betreff" } } },
  { id: "passwort", keys: ["passwort", "password", "kennwort"], node: { pattern: "text-field", attrs: { name: "passwort", inputType: "password" }, slots: { label: "Passwort" } } },
  { id: "nachricht", keys: ["nachricht", "kommentar", "anmerkung", "freitext", "message", "beschreibung"], node: { pattern: "textarea", attrs: { name: "nachricht" }, slots: { label: "Nachricht" } } },
  {
    id: "bewertung", keys: ["bewertung", "zufrieden", "sterne"],
    node: {
      pattern: "radio-group", attrs: { name: "bewertung" },
      slots: {
        label: "Wie zufrieden bist du?",
        options: [
          { value: "sehr-gut", label: "Sehr zufrieden" },
          { value: "gut", label: "Zufrieden" },
          { value: "neutral", label: "Geht so" },
          { value: "schlecht", label: "Unzufrieden" }
        ]
      }
    }
  },
  {
    id: "sprache", keys: ["sprache"],
    node: {
      pattern: "select", attrs: { name: "sprache" },
      slots: {
        label: "Sprache",
        options: [
          { value: "de", "label": "Deutsch" },
          { value: "en", "label": "English" },
          { value: "fr", "label": "Français" }
        ]
      }
    }
  },
  {
    id: "ort", keys: ["ort", "stadt"],
    node: {
      pattern: "combobox", attrs: { name: "ort" },
      slots: {
        label: "Ort",
        description: "Tippen oder aus der Liste wählen.",
        options: [
          { value: "berlin", "label": "Berlin" },
          { value: "hamburg", "label": "Hamburg" },
          { value: "muenchen", "label": "München" }
        ]
      }
    }
  },
  { id: "datenschutz", keys: ["datenschutz", "einwilligung", "zustimmung", "agb"], node: { pattern: "checkbox", attrs: { name: "datenschutz" }, slots: { label: "Ich bin mit der Verarbeitung meiner Angaben einverstanden." } } }
];

/** Form types: recognition words, frame data, default fields (+ required). */
const FORM_TYPES = [
  { id: "anmeldung", keys: ["anmeld", "login", "einlogg", "signin"], title: "Anmelden", submit: "Anmelden", fields: [["email", true], ["passwort", true]] },
  { id: "registrierung", keys: ["registrier", "kontoerstellen", "signup"], title: "Konto erstellen", submit: "Registrieren", fields: [["name", true], ["email", true], ["passwort", true], ["datenschutz", true]] },
  { id: "newsletter", keys: ["newsletter", "abonnier"], title: "Newsletter abonnieren", submit: "Abonnieren", fields: [["email", true], ["datenschutz", true]] },
  { id: "feedback", keys: ["feedback", "rueckmeldung", "rückmeldung", "bewert"], title: "Wie war es?", submit: "Rückmeldung abschicken", fields: [["bewertung", true], ["nachricht", false]] },
  { id: "kontakt", keys: ["kontakt", "anfrage", "supportformular"], title: "Kontakt aufnehmen", submit: "Nachricht senden", fields: [["name", false], ["email", true], ["nachricht", true], ["datenschutz", true]] }
];

export const DEMO_EXAMPLES = [
  "Kontaktformular mit Name, E-Mail und Nachricht",
  "Login mit E-Mail und Passwort",
  "Feedback mit Bewertung und Kommentar",
  "Newsletter-Anmeldung",
  "Registrierung mit Telefon und Firma"
];

function cloneNode(n) { return JSON.parse(JSON.stringify(n)); }

/**
 * Intent -> spec or null (not understood).
 * Deterministic: type fields in contract order, plus additionally named
 * fields in the order they appear in the intent.
 */
export function parseIntentDemo(intent) {
  const norm = normIntent(intent);
  if (!norm.trim()) return null;

  const type = FORM_TYPES.find(t => t.keys.some(k => norm.includes(normIntent(k))));

  // Named fields with position (for a stable, intent-faithful order).
  const mentioned = [];
  for (const f of FIELD_LEXICON) {
    const positions = f.keys.map(k => wordStartIndex(norm, normIntent(k))).filter(i => i >= 0);
    if (positions.length) mentioned.push({ id: f.id, at: Math.min(...positions) });
  }
  mentioned.sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));

  if (!type && mentioned.length === 0) return null;

  const wantsRequired = /pflicht|erforderlich|required|\bmuss\b/.test(norm);

  const byId = Object.fromEntries(FIELD_LEXICON.map(f => [f.id, f]));
  const used = new Set();
  const children = [];

  const add = (id, required) => {
    if (used.has(id)) return;
    used.add(id);
    const node = cloneNode(byId[id].node);
    const isRequired = required || (wantsRequired && node.pattern !== "checkbox");
    if (isRequired && node.attrs) node.attrs.required = true;
    children.push(node);
  };

  if (type) for (const [id, req] of type.fields) add(id, req);
  for (const m of mentioned) add(m.id, false);

  // Checkboxes to the end: consent sits below the fields, not between them.
  children.sort((a, b) => (a.pattern === "checkbox" ? 1 : 0) - (b.pattern === "checkbox" ? 1 : 0));

  return {
    pattern: "form",
    attrs: { name: type ? type.id : "formular" },
    slots: { title: type ? type.title : "Ihre Angaben", submitLabel: type ? type.submit : "Absenden" },
    children
  };
}
