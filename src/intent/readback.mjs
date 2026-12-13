/**
 * Readback: spec -> lines in everyday language.
 *
 * NN/g pattern "visibility of system status", applied to intent
 * interpretation: the intent author verifies sentences ("Input field
 * 'E-Mail-Adresse' - required"), never JSON. It is rendered deterministically
 * from the spec plus registry contracts; one line per element, so that every
 * assumption has a precise target.
 * No imports: runs identically in Node (tests) and browser (Studio).
 */

const INPUT_TYPE_LABEL = { email: "E-Mail", tel: "Telefon", password: "Passwort", text: "" };

function segsToPath(segs) {
  return "$" + segs.map(s => (typeof s === "number" ? `[${s}]` : `.${s}`)).join("");
}

function optionPreview(options) {
  const labels = (options ?? []).map(o => o.label);
  return labels.length > 4 ? labels.slice(0, 4).join(", ") + ", …" : labels.join(", ");
}

/** One line per spec node: { path, segs, text, flags: string[] } */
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
        // Generic fallback from the registry contract: first sentence of the description.
        const desc = def?.description ? def.description.split(".")[0] : node.pattern;
        text = slots.title ? `${node.pattern} „${slots.title}"` : desc;
      }
    }

    rows.push({ path: segsToPath(segs), segs, text, flags });
    (node.children ?? []).forEach((c, i) => walk(c, [...segs, "children", i]));
  })(spec, []);

  return rows;
}
