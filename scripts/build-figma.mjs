/**
 * Figma-Export: dist/figma-plugin/ (manifest.json + code.js).
 *
 * Das README-Zielbild war immer "Figma ist generiertes Output aus derselben
 * Registry". Der gangbare deterministische Weg dorthin ist ein GENERIERTES
 * PLUGIN: code.js traegt die Registry-Daten eingebettet und erzeugt beim
 * Ausfuehren in Figma (Plugins -> Development -> Import plugin from manifest)
 *
 *   1. eine Variable Collection "AXDS Tokens" mit allen Tokens - Semantics
 *      als ECHTE Figma-Aliasse auf ihre Primitives (die Alias-Kette bleibt
 *      inspizierbar, wie im Browser),
 *   2. Kernkomponenten (Button-Varianten, Text-Field, Alert-Toene, Checkbox),
 *      deren Farben an die Variablen GEBUNDEN sind - Token aendern in Figma
 *      faerbt die Komponenten um, wie im Studio.
 *
 * Erste Ausbaustufe, ehrlich benannt: Tokens vollstaendig, Komponenten als
 * Kern-Set (datengetrieben aus enums/Vertraegen, nicht aus den Expansions-
 * Templates abgeleitet - das waere die naechste Stufe). Kein Netz, kein
 * Figma-Account im Build: Das Plugin laeuft beim Designer, nicht hier.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { collectTokenList } from "../src/tokens/overrides.mjs";

const registry = JSON.parse(readFileSync("dist/registry.json", "utf8"));
const list = collectTokenList(registry.tokens);

/* Vorberechnung: Figma-taugliche Werte. rem -> px (Basis 16), Farben als Hex
   (Konvertierung nach RGB macht code.js), Aliasse als Referenzpfad. */
const variables = list.map(t => {
  const raw = String(t.value);
  const ref = raw.startsWith("{primitive.") ? raw.slice(1, -1) : null;
  return {
    name: [t.layer, ...t.path].join("/"),
    dtcg: t.dtcg,
    type: t.type,
    ref,
    hex: !ref && t.type === "color" ? raw : null,
    px: !ref && t.type === "dimension" && raw.endsWith("rem") ? parseFloat(raw) * 16
      : !ref && t.type === "dimension" && raw.endsWith("px") ? parseFloat(raw) : null,
    num: !ref && t.type === "number" ? parseFloat(raw) : null,
    description: t.description || ""
  };
});

const aliasCount = variables.filter(v => v.ref).length;

/* Kern-Set datengetrieben aus der Registry: Varianten/Toene aus den enums. */
const buttonVariants = registry.patterns.button.spec.attrs.variant.enum;
const alertTones = registry.patterns.alert.spec.attrs.tone.enum;

const core = { buttonVariants, alertTones };

const manifest = {
  name: "AXDS Import (generiert)",
  id: "axds-import-generated",
  api: "1.0.0",
  main: "code.js",
  editorType: ["figma"]
};

const codeJs = `/* AXDS Figma-Import - GENERIERT aus registry (Hash ${registry.contentHash}).
   Nicht von Hand editieren: Aenderungen gehoeren in registry/, dann npm run build:figma. */
"use strict";

const VARIABLES = ${JSON.stringify(variables)};
const CORE = ${JSON.stringify(core)};

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255 };
}

async function main() {
  /* ---- 1. Variablen: Primitives konkret, Semantics als Aliasse ---- */
  const collection = figma.variables.createVariableCollection("AXDS Tokens");
  const modeId = collection.modes[0].modeId;
  const byDtcg = {};
  const skipped = [];

  for (const t of VARIABLES) {
    if (t.ref) {
      const target = byDtcg[t.ref];
      if (!target) { skipped.push(t.dtcg); continue; }
      const v = figma.variables.createVariable(t.name, collection, target.resolvedType);
      if (t.description) v.description = t.description;
      v.setValueForMode(modeId, figma.variables.createVariableAlias(target));
      byDtcg[t.dtcg] = v;
      continue;
    }
    let type = null, value = null;
    if (t.hex !== null) { type = "COLOR"; value = hexToRgb(t.hex); }
    else if (t.px !== null) { type = "FLOAT"; value = t.px; }
    else if (t.num !== null) { type = "FLOAT"; value = t.num; }
    else { skipped.push(t.dtcg); continue; }
    const v = figma.variables.createVariable(t.name, collection, type);
    if (t.description) v.description = t.description;
    v.setValueForMode(modeId, value);
    byDtcg[t.dtcg] = v;
  }

  const paint = dtcg => {
    const v = byDtcg[dtcg];
    const base = { type: "SOLID", color: { r: 0, g: 0, b: 0 } };
    return v ? figma.variables.setBoundVariableForPaint(base, "color", v) : base;
  };

  /* ---- 2. Kernkomponenten mit variablen-gebundenen Farben ---- */
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });
  await figma.loadFontAsync({ family: "Inter", style: "Bold" });

  const page = figma.createPage();
  page.name = "AXDS - generiert (${registry.contentHash})";
  figma.currentPage = page;

  let x = 0;
  const place = node => { node.x = x; node.y = 0; x += node.width + 48; page.appendChild(node); };

  const text = (chars, size, colorDtcg, bold) => {
    const t = figma.createText();
    t.fontName = { family: "Inter", style: bold ? "Bold" : "Regular" };
    t.characters = chars;
    t.fontSize = size;
    t.fills = [paint(colorDtcg)];
    return t;
  };

  let componentCount = 0;
  const component = name => {
    const c = figma.createComponent();
    c.name = name;
    c.layoutMode = "VERTICAL";
    c.primaryAxisSizingMode = "AUTO";
    c.counterAxisSizingMode = "AUTO";
    componentCount++;
    return c;
  };

  /* Buttons: eine Komponente je enum-Variante */
  for (const variant of CORE.buttonVariants) {
    const c = component("AXDS/button/" + variant);
    c.layoutMode = "HORIZONTAL";
    c.paddingLeft = c.paddingRight = 12;
    c.paddingTop = c.paddingBottom = 8;
    c.cornerRadius = 4;
    if (variant === "primary") {
      c.fills = [paint("semantic.color.action.primary.bg.idle")];
      c.appendChild(text("Absenden", 16, "semantic.color.text.onaction", true));
    } else if (variant === "secondary") {
      c.fills = [paint("semantic.color.surface.raised")];
      c.strokes = [paint("semantic.color.action.secondary.border.idle")];
      c.strokeWeight = 2;
      c.appendChild(text("Abbrechen", 16, "semantic.color.action.secondary.fg.idle", true));
    } else {
      c.fills = [];
      c.appendChild(text("Mehr", 16, "semantic.color.action.secondary.fg.idle", true));
    }
    place(c);
  }

  /* Text-Field: Label + Eingabeflaeche + Hint */
  {
    const c = component("AXDS/text-field");
    c.itemSpacing = 8;
    c.appendChild(text("E-Mail-Adresse", 14, "semantic.color.text.default", true));
    const input = figma.createFrame();
    input.resize(320, 44);
    input.cornerRadius = 4;
    input.fills = [paint("semantic.color.surface.raised")];
    input.strokes = [paint("semantic.color.border.strong")];
    input.strokeWeight = 1;
    c.appendChild(input);
    c.appendChild(text("Für die Antwort - wird nicht weitergegeben.", 14, "semantic.color.text.muted", false));
    place(c);
  }

  /* Alerts: eine Komponente je Tone, Rolle steht als Beschreibung dran */
  for (const tone of CORE.alertTones) {
    const c = component("AXDS/alert/" + tone);
    c.paddingLeft = c.paddingRight = c.paddingTop = c.paddingBottom = 12;
    c.cornerRadius = 4;
    c.itemSpacing = 8;
    c.fills = [paint("semantic.color.feedback." + tone + ".bg")];
    c.strokes = [paint("semantic.color.border.subtle")];
    c.strokeWeight = 1;
    c.appendChild(text(tone === "danger" ? "Frist beachten" : "Hinweis", 16, "semantic.color.feedback." + tone + ".fg", true));
    c.appendChild(text("Inhalt der Meldung.", 16, "semantic.color.feedback." + tone + ".fg", false));
    c.description = "role=" + (tone === "warning" || tone === "danger" ? "alert" : "status") + " (Tone-zu-Role-Binding aus der Registry)";
    place(c);
  }

  /* Checkbox */
  {
    const c = component("AXDS/checkbox");
    c.layoutMode = "HORIZONTAL";
    c.itemSpacing = 8;
    c.counterAxisAlignItems = "CENTER";
    const box = figma.createFrame();
    box.resize(18, 18);
    box.cornerRadius = 3;
    box.fills = [paint("semantic.color.surface.raised")];
    box.strokes = [paint("semantic.color.border.strong")];
    box.strokeWeight = 2;
    c.appendChild(box);
    c.appendChild(text("Ich akzeptiere die Bedingungen.", 16, "semantic.color.text.default", false));
    place(c);
  }

  const madeVars = Object.keys(byDtcg).length;
  figma.notify("AXDS: " + madeVars + " Variablen (" + ${aliasCount} + " Aliasse) + " + componentCount + " Komponenten erzeugt." + (skipped.length ? " Uebersprungen: " + skipped.join(", ") : ""));
  figma.closePlugin();
}

main().catch(err => {
  figma.notify("AXDS-Import fehlgeschlagen: " + err.message, { error: true });
  figma.closePlugin();
});
`;

mkdirSync("dist/figma-plugin", { recursive: true });
writeFileSync("dist/figma-plugin/manifest.json", JSON.stringify(manifest, null, 2) + "\n");
writeFileSync("dist/figma-plugin/code.js", codeJs);
writeFileSync("dist/figma-plugin/report.json", JSON.stringify({
  registryHash: registry.contentHash,
  variables: variables.length,
  aliases: aliasCount,
  components: buttonVariants.length + alertTones.length + 2,
  described: variables.filter(v => v.description).length,
  source: "generiert aus registry/tokens.json + Pattern-enums"
}, null, 2) + "\n");

console.log(`figma-plugin geschrieben (${variables.length} Variablen, davon ${aliasCount} Aliasse, ${buttonVariants.length + alertTones.length + 2} Kernkomponenten) – in Figma: Plugins → Development → Import plugin from manifest.`);
