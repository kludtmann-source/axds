/**
 * Readback: Spec -> Zeilen in Alltagssprache.
 *
 * NN/g-Pattern "Sichtbarkeit des Systemstatus", angewandt auf die Intent-
 * Interpretation: Der Intentgeber verifiziert Saetze ("Eingabefeld
 * 'E-Mail-Adresse' - Pflicht"), nie JSON. Gerendert wird deterministisch aus
 * der Spec plus Registry-Vertraegen; eine Zeile pro Element, damit jede
 * Annahme ein praezises Ziel hat.
 * Keine Imports: laeuft identisch in Node (Tests) und Browser (Studio).
 */

const INPUT_TYPE_LABEL = { email: "E-Mail", tel: "Telefon", password: "Passwort", text: "" };

function segsToPath(segs) {
  return "$" + segs.map(s => (typeof s === "number" ? `[${s}]` : `.${s}`)).join("");
}

function optionPreview(options) {
  const labels = (options ?? []).map(o => o.label);
  return labels.length > 4 ? labels.slice(0, 4).join(", ") + ", …" : labels.join(", ");
}

/** Eine Zeile pro Spec-Knoten: { path, segs, text, flags: string[] } */
export function readbackRows(spec, registry) {
  const rows = [];

  (function walk(node, segs) {
    if (typeof node !== "object" || node === null) return;
    const def = registry.patterns[node.pattern];
    const slots = node.slots ?? {};
    const attrs = node.attrs ?? {};
    const flags = [];
    if (attrs.required === true) flags.push("Pflicht");

    let text;
    switch (node.pattern) {
      case "form":
        text = `Formular „${slots.title}" – ${(node.children ?? []).length} Elemente, Absenden mit „${slots.submitLabel}"`;
        break;
      case "text-field": {
        const t = INPUT_TYPE_LABEL[attrs.inputType ?? "text"] ?? attrs.inputType;
        text = `Eingabefeld „${slots.label}"${t ? ` (${t})` : ""}`;
        break;
      }
      case "textarea":
        text = `Mehrzeiliges Feld „${slots.label}"`;
        break;
      case "select":
        text = `Auswahlliste „${slots.label}": ${optionPreview(slots.options)}`;
        break;
      case "radio-group":
        text = `Entweder-oder-Auswahl „${slots.label}": ${optionPreview(slots.options)}`;
        break;
      case "combobox":
        text = `Suchfeld mit Vorschlägen „${slots.label}": ${optionPreview(slots.options)}`;
        flags.push("Carve-out");
        break;
      case "checkbox":
        text = `Bestätigung „${slots.label}"`;
        break;
      case "alert":
        text = `Hinweis (${attrs.tone ?? "info"}): „${slots.title ? slots.title + " – " : ""}${slots.content}"`;
        break;
      case "stack":
        text = `Gruppe mit ${(node.children ?? []).length} Elementen`;
        break;
      default: {
        // Generischer Fallback aus dem Registry-Vertrag: erster Beschreibungssatz.
        const desc = def?.description ? def.description.split(".")[0] : node.pattern;
        text = slots.title ? `${node.pattern} „${slots.title}"` : desc;
      }
    }

    rows.push({ path: segsToPath(segs), segs, text, flags });
    (node.children ?? []).forEach((c, i) => walk(c, [...segs, "children", i]));
  })(spec, []);

  return rows;
}
