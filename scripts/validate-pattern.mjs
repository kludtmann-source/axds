/**
 * Meta-Schema fuer Pattern-Definitionen – Schicht 4 gegen sich selbst abgesichert.
 * Strukturfehler und tote Referenzen in Templates (unbekannte Attrs/Slots/Maps,
 * dangling aria-describedby-IDs, unbekannte Constraint-Regeln) failen zur Build-Zeit
 * mit Pfad + Meldung, statt still ins Rendering durchzuschlagen.
 *
 * Bezieht die bekannten Regeln/Direktiven direkt aus dem Expander, damit Schema
 * und Interpreter nicht auseinanderlaufen koennen.
 */
import { CONSTRAINT_RULES, ATTR_DIRECTIVE_NAMES } from "../src/expander/expand.mjs";

const ATTR_TYPES = new Set(["string", "boolean"]);
const SLOT_TYPES = new Set(["text", "options"]);
const KNOWN_NODE_KEYS = new Set(["el", "slot", "attrs", "children", "text", "if", "forEach"]);
const REF_RE = /\{(attrs|slots|item)\.([a-zA-Z][\w-]*)(?:\|[^}]*)?\}/g;
const ITEM_KEYS = new Set(["value", "label"]);

function checkCond(cond, scopes, path, err) {
  if (cond === "true") return;
  const [scope, key] = String(cond).split(".");
  if (scope === "attrs") { if (!scopes.declaredAttrs.has(key)) err(path, `Bedingung referenziert unbekanntes Attribut "${key}".`); }
  else if (scope === "slots") { if (!scopes.declaredSlots.has(key)) err(path, `Bedingung referenziert unbekannten Slot "${key}".`); }
  else err(path, `Ungueltige Bedingung "${cond}" (Scope muss attrs|slots|true sein).`);
}

function checkInterpolations(str, scopes, path, err) {
  for (const [, scope, key] of String(str).matchAll(REF_RE)) {
    if (scope === "attrs" && !scopes.declaredAttrs.has(key)) err(path, `Template referenziert unbekanntes Attribut "${key}".`);
    if (scope === "slots") {
      if (!scopes.declaredSlots.has(key)) err(path, `Template referenziert unbekannten Slot "${key}".`);
      else if (scopes.optionsSlots.has(key)) err(path, `Options-Slot "${key}" ist nur per forEach konsumierbar, nicht als Text.`);
    }
    if (scope === "item") {
      if (!scopes.inForEach) err(path, `"item.${key}" ist nur innerhalb von forEach aufloesbar.`);
      else if (!ITEM_KEYS.has(key)) err(path, `Item kennt nur ${[...ITEM_KEYS].join("/")}, nicht "${key}".`);
    }
  }
}

function validateNode(node, path, scopes, err) {
  if (typeof node !== "object" || node === null || Array.isArray(node)) { err(path, "Template-Knoten muss ein Objekt sein."); return; }

  for (const k of Object.keys(node)) {
    if (!KNOWN_NODE_KEYS.has(k)) err(`${path}.${k}`, `Unbekannter Template-Key "${k}".`);
  }

  if (node.slot !== undefined) {
    if (node.slot !== "children") err(`${path}.slot`, `Nur \`slot: "children"\` ist erlaubt, war "${node.slot}".`);
    else if (!scopes.hasChildrenDecl) err(`${path}.slot`, "`slot: children` gesetzt, aber `spec.children` erlaubt keine Kinder.");
    return;
  }

  // forEach-Knoten: reiner Repeater ueber einen Options-Slot, kein eigenes Element.
  if (node.forEach !== undefined) {
    for (const k of ["el", "text", "slot"]) {
      if (node[k] !== undefined) err(`${path}.${k}`, `\`${k}\` ist auf einem forEach-Knoten nicht erlaubt – forEach ist ein reiner Repeater.`);
    }
    const [scope, key] = String(node.forEach).split(".");
    if (scope !== "slots" || !scopes.declaredSlots.has(key)) {
      err(`${path}.forEach`, `forEach muss einen deklarierten Slot referenzieren ("slots.x"), war "${node.forEach}".`);
    } else if (!scopes.optionsSlots.has(key)) {
      err(`${path}.forEach`, `forEach-Ziel "${key}" muss ein Slot vom Typ "options" sein.`);
    }
    if (!Array.isArray(node.children) || node.children.length === 0) {
      err(`${path}.children`, "forEach braucht mindestens ein Kind-Template.");
    }
    const inner = { ...scopes, inForEach: true };
    for (const [i, child] of (node.children ?? []).entries()) {
      validateNode(child, `${path}.children[${i}]`, inner, err);
    }
    return;
  }

  if (typeof node.el !== "string" || node.el.trim() === "") err(path, "Template-Knoten braucht `el` (Tag-Name) oder `slot`.");
  if (node.if !== undefined) checkCond(node.if, scopes, `${path}.if`, err);
  if (node.text !== undefined) {
    if (typeof node.text !== "string") err(`${path}.text`, "`text` muss ein String sein.");
    else checkInterpolations(node.text, scopes, `${path}.text`, err);
  }

  for (const [name, val] of Object.entries(node.attrs ?? {})) {
    const ap = `${path}.attrs.${name}`;
    if (typeof val === "string") {
      if (val.startsWith("@id:")) { scopes.usedIds.add(val.slice(4)); continue; }
      checkInterpolations(val, scopes, ap, err);
      continue;
    }
    if (!val || typeof val !== "object") { err(ap, "Attribut-Wert muss String oder Direktiv-Objekt sein."); continue; }

    const directive = ATTR_DIRECTIVE_NAMES.find(d => d in val);
    if (!directive) { err(ap, `Attribut-Objekt ohne bekannte Direktive. Erlaubt: ${ATTR_DIRECTIVE_NAMES.join(", ")}.`); continue; }
    if (directive === "joinIds") {
      if (!Array.isArray(val.joinIds)) { err(ap, "`joinIds` muss ein Array sein."); continue; }
      for (const [j, e] of val.joinIds.entries()) {
        if (typeof e.key !== "string") err(`${ap}.joinIds[${j}].key`, "`key` (String) fehlt.");
        else scopes.joinIdKeys.add(e.key);
        if (e.if !== undefined) checkCond(e.if, scopes, `${ap}.joinIds[${j}].if`, err);
      }
    } else if (directive === "map") {
      if (!scopes.declaredMaps.has(val.map)) err(`${ap}.map`, `Referenz auf unbekannte Map "${val.map}". Deklariert: ${[...scopes.declaredMaps].join(", ") || "keine"}.`);
      checkCond(val.key, scopes, `${ap}.key`, err);
    } else if (directive === "if") {
      checkCond(val.if, scopes, `${ap}.if`, err);
    }
  }

  for (const [i, child] of (node.children ?? []).entries()) {
    validateNode(child, `${path}.children[${i}]`, scopes, err);
  }
}

export function validatePattern(def, source = "$") {
  if (typeof def !== "object" || def === null || Array.isArray(def)) {
    return [{ path: source, message: "Pattern-Definition muss ein Objekt sein." }];
  }
  const errors = [];
  const err = (p, message) => errors.push({ path: `${source}.${p}`, message });

  if (typeof def.pattern !== "string" || def.pattern.trim() === "") err("pattern", "Pflichtfeld `pattern` (nicht-leerer String) fehlt.");
  if (typeof def.version !== "string") err("version", "Pflichtfeld `version` (String) fehlt.");
  if (typeof def.spec !== "object" || def.spec === null) err("spec", "Pflichtfeld `spec` (Objekt) fehlt.");
  if (typeof def.expansion !== "object" || def.expansion === null) err("expansion", "Pflichtfeld `expansion` (Objekt) fehlt.");

  const spec = def.spec ?? {};

  for (const [name, aDef] of Object.entries(spec.attrs ?? {})) {
    if (typeof aDef !== "object" || aDef === null) { err(`spec.attrs.${name}`, "Attribut-Definition muss ein Objekt sein."); continue; }
    if (aDef.type !== undefined && !ATTR_TYPES.has(aDef.type)) err(`spec.attrs.${name}.type`, `Unbekannter Typ "${aDef.type}". Erlaubt: ${[...ATTR_TYPES].join(", ")}.`);
    if (aDef.enum !== undefined && !Array.isArray(aDef.enum)) err(`spec.attrs.${name}.enum`, "`enum` muss ein Array sein.");
    if (Array.isArray(aDef.enum) && aDef.default !== undefined && !aDef.enum.includes(aDef.default)) err(`spec.attrs.${name}.default`, `Default "${aDef.default}" liegt nicht im enum.`);
    if (aDef.required !== undefined && typeof aDef.required !== "boolean") err(`spec.attrs.${name}.required`, "`required` muss boolean sein.");
    if (aDef.sample !== undefined && typeof aDef.sample !== "string" && typeof aDef.sample !== "boolean") {
      err(`spec.attrs.${name}.sample`, "`sample` muss ein String oder Boolean sein.");
    }
  }

  // Pattern-Constraints brauchen ein gueltiges Beispiel IM VERTRAG. Sonst muessten
  // Generatoren (A11y-Gate, Studio-Palette) den Wert erraten – und ein geratener
  // Wert, der die eigene Regel verletzt, wuerde das Gate zum Absturz bringen
  // statt eine Verletzung zu melden. Das Beispiel ist Registry-Daten, kein Testfixture.
  for (const c of def.a11y?.constraints ?? []) {
    if (c.rule !== "pattern") continue;
    const [scope, key] = String(c.target ?? "").split(".");
    if (scope !== "attrs") continue;
    const aDef = spec.attrs?.[key];
    if (!aDef || aDef.enum) continue;
    if (aDef.sample === undefined) {
      err(`spec.attrs.${key}.sample`, `Attribut traegt eine pattern-Constraint (${c.id}) und muss deshalb ein \`sample\` mitliefern – ein Beispielwert, der die eigene Regel erfuellt.`);
    } else if (typeof aDef.sample === "string" && !new RegExp(c.value).test(aDef.sample)) {
      err(`spec.attrs.${key}.sample`, `\`sample\` "${aDef.sample}" verletzt die eigene pattern-Constraint (${c.id}).`);
    }
  }

  for (const [name, sDef] of Object.entries(spec.slots ?? {})) {
    if (typeof sDef !== "object" || sDef === null) { err(`spec.slots.${name}`, "Slot-Definition muss ein Objekt sein."); continue; }
    if (sDef.type !== undefined && !SLOT_TYPES.has(sDef.type)) err(`spec.slots.${name}.type`, `Unbekannter Slot-Typ "${sDef.type}". Erlaubt: ${[...SLOT_TYPES].join(", ")}.`);
    if (sDef.required !== undefined && typeof sDef.required !== "boolean") err(`spec.slots.${name}.required`, "`required` muss boolean sein.");
    if (sDef.min !== undefined) {
      if (sDef.type !== "options") err(`spec.slots.${name}.min`, "`min` ist nur auf Options-Slots erlaubt.");
      else if (typeof sDef.min !== "number" || sDef.min < 0) err(`spec.slots.${name}.min`, "`min` muss eine nicht-negative Zahl sein.");
    }
  }

  // `parent`: Governance nach OBEN. `children.allowed` sagt, was ein Pattern
  // aufnehmen darf; erst `parent` sagt, wo ein Pattern ueberhaupt stehen darf.
  // Ohne das waere ein <li ds-feature> als Spec-Wurzel emittierbar – ein
  // Listenelement ohne Liste, das der A11y-Gate zu Recht ablehnt.
  if (spec.parent !== undefined) {
    if (!Array.isArray(spec.parent) || spec.parent.length === 0) {
      err("spec.parent", "`parent` muss ein nicht-leeres Array von Pattern-Namen sein.");
    } else if (spec.parent.some(p => typeof p !== "string")) {
      err("spec.parent", "`parent` darf nur Pattern-Namen (Strings) enthalten.");
    }
  }

  const childDef = spec.children;
  if (childDef !== undefined) {
    if (childDef.allowed !== false && !Array.isArray(childDef.allowed)) err("spec.children.allowed", "`allowed` muss `false` oder ein Array von Pattern-Namen sein.");
    if (childDef.min !== undefined && (typeof childDef.min !== "number" || childDef.min < 0)) err("spec.children.min", "`min` muss eine nicht-negative Zahl sein.");
  }

  const declaredAttrs = new Set(Object.keys(spec.attrs ?? {}));
  const declaredSlots = new Set(Object.keys(spec.slots ?? {}));
  const declaredMaps = new Set(Object.keys(def.maps ?? {}));

  for (const [i, c] of (def.a11y?.constraints ?? []).entries()) {
    const cp = `a11y.constraints[${i}]`;
    if (typeof c.id !== "string" || c.id.trim() === "") err(`${cp}.id`, "Constraint braucht eine nicht-leere `id`.");
    if (typeof c.message !== "string" || c.message.trim() === "") err(`${cp}.message`, "Constraint braucht eine nicht-leere `message`.");
    if (!(c.rule in CONSTRAINT_RULES)) err(`${cp}.rule`, `Unbekannte Regel "${c.rule}". Bekannt: ${Object.keys(CONSTRAINT_RULES).join(", ")}.`);
    const [scope, key] = String(c.target ?? "").split(".");
    if (scope === "slots") {
      if (!declaredSlots.has(key)) err(`${cp}.target`, `Constraint zielt auf unbekannten Slot "${key}".`);
      else if (spec.slots?.[key]?.type === "options") err(`${cp}.target`, `Text-Constraints sind auf Options-Slot "${key}" nicht anwendbar – Options-Regeln (Shape, Duplikate, min) prueft der Expander strukturell.`);
    }
    else if (scope === "attrs") { if (!declaredAttrs.has(key)) err(`${cp}.target`, `Constraint zielt auf unbekanntes Attribut "${key}".`); }
    else err(`${cp}.target`, `Target-Scope muss "slots" oder "attrs" sein, war "${scope}".`);
    if ((c.rule === "minLength" || c.rule === "maxLength") && typeof c.value !== "number") err(`${cp}.value`, `Regel "${c.rule}" braucht ein numerisches \`value\`.`);
    if (c.rule === "pattern" && typeof c.value !== "string") err(`${cp}.value`, "Regel \"pattern\" braucht ein String-`value` (RegExp).");
  }

  const scopes = {
    declaredAttrs, declaredSlots, declaredMaps,
    optionsSlots: new Set(Object.entries(spec.slots ?? {}).filter(([, s]) => s.type === "options").map(([n]) => n)),
    inForEach: false,
    hasChildrenDecl: childDef !== undefined && childDef.allowed !== false,
    usedIds: new Set(),
    joinIdKeys: new Set()
  };
  if (def.expansion && typeof def.expansion === "object") {
    validateNode(def.expansion, "expansion", scopes, err);
    for (const key of scopes.joinIdKeys) {
      if (!scopes.usedIds.has(key)) err("expansion", `joinIds referenziert ID-Key "${key}", aber kein Element erzeugt \`@id:${key}\` – dangling ID.`);
    }
  }

  return errors;
}
