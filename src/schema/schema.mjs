/**
 * AXDS Schema-Export – macht "AI-ready" konkret.
 * Generiert aus der Registry ein JSON Schema (draft 2020-12), das direkt als
 * Structured-Output-/Constrained-Decoding-Schema fuer LLMs taugt: Ein Modell,
 * das gegen dieses Schema emittiert, KANN keine ungueltige Spec produzieren –
 * die Validierung wandert vom Nachher (Expander-Fail) ins Vorher (Decoding).
 *
 * Garantie-Richtung: Das Schema ist mindestens so streng wie der Expander.
 * Jede schema-valide Spec passiert validate() fehlerfrei (Konformitaetstest
 * in test/schema.test.mjs). Die Umkehrung gilt bewusst nicht ueberall –
 * z. B. verbietet das Schema `children: []` bei Patterns ohne Kinder ganz,
 * wo der Expander ein leeres Array noch toleriert.
 *
 * A11y-Constraints werden in Schema-Keywords KOMPILIERT (Dispatch unten,
 * spiegelbildlich zu CONSTRAINT_RULES im Expander). Eine Regel ohne
 * Kompilierung failt hart: sonst waere das Schema stiller schwaecher als
 * der Expander – genau die Sorte Drift, die dieses Projekt ausschliesst.
 */

/** rule -> JSON-Schema-Fragment. Muss CONSTRAINT_RULES im Expander abdecken. */
export const CONSTRAINT_COMPILERS = {
  // trim() === "" ist verboten => mindestens ein Nicht-Whitespace-Zeichen.
  nonEmptyText: () => ({ minLength: 1, pattern: "\\S" }),
  minLength: c => ({ minLength: c.value }),
  maxLength: c => ({ maxLength: c.value }),
  pattern: c => ({ pattern: c.value })
};

/** Keywords konfliktfrei mergen; Kollisionen wandern nach allOf. */
function mergeKeywords(target, fragment) {
  for (const [k, v] of Object.entries(fragment)) {
    if (k in target && JSON.stringify(target[k]) !== JSON.stringify(v)) {
      (target.allOf ??= []).push({ [k]: v });
    } else {
      target[k] = v;
    }
  }
}

/** Slot-Typ "options" -> Array-Schema. Deckungsgleich mit validateOptions im
 *  Expander: nicht-leere Strings fuer value/label, keine fremden Keys, keine
 *  exakten Duplikate (uniqueItems), min -> minItems. */
function optionsSlotSchema(sDef) {
  const s = {
    type: "array",
    items: {
      type: "object",
      properties: {
        value: { type: "string", minLength: 1, pattern: "\\S" },
        label: { type: "string", minLength: 1, pattern: "\\S" }
      },
      required: ["value", "label"],
      additionalProperties: false
    },
    uniqueItems: true
  };
  if (sDef.min) s.minItems = sDef.min;
  return s;
}

function attrSchema(aDef) {
  const s = {};
  if (aDef.enum) s.enum = [...aDef.enum];
  else if (aDef.type === "boolean") s.type = "boolean";
  else s.type = "string";
  if (aDef.default !== undefined) s.default = aDef.default;
  return s;
}

function compileConstraints(def, patternName) {
  // target ("attrs.name" | "slots.label") -> { fragment, messages[] }
  const byTarget = {};
  for (const c of def.a11y?.constraints ?? []) {
    const compiler = CONSTRAINT_COMPILERS[c.rule];
    if (!compiler) {
      throw new Error(
        `Pattern "${patternName}": Constraint-Regel "${c.rule}" hat keinen Schema-Compiler. ` +
        `Ohne Kompilierung waere das Schema schwaecher als der Expander. ` +
        `Regel in CONSTRAINT_COMPILERS (src/schema/schema.mjs) registrieren.`
      );
    }
    const entry = (byTarget[c.target] ??= { fragment: {}, messages: [] });
    mergeKeywords(entry.fragment, compiler(c));
    entry.messages.push(c.message);
  }
  return byTarget;
}

/** Herkunfts-Block - spiegelbildlich zu validateProvenance im Expander.
 *  Nicht expansionsrelevant: byte-identisches Markup mit und ohne. */
const PROVENANCE_SCHEMA = {
  type: "object",
  description: "Erzeugungsherkunft der Spec (Audit): wer hat sie emittiert, gegen welche Schema-Version, mit wie vielen Reparaturrunden.",
  properties: {
    producer: { enum: ["llm", "human", "tool"] },
    model: { type: "string" },
    promptVersion: { type: "string" },
    schemaVersion: { type: "string" },
    repairRounds: { type: "integer", minimum: 0 },
    createdAt: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}" }
  },
  required: ["producer", "schemaVersion", "createdAt"],
  additionalProperties: false
};

function patternDefSchema(def, allPatternNames) {
  const constraints = compileConstraints(def, def.pattern);
  const apply = (target, schema) => {
    const entry = constraints[target];
    if (!entry) return schema;
    mergeKeywords(schema, entry.fragment);
    schema.description = [schema.description, ...entry.messages].filter(Boolean).join(" ");
    return schema;
  };

  const properties = { pattern: { const: def.pattern } };
  const required = ["pattern"];

  const attrDefs = Object.entries(def.spec.attrs ?? {});
  if (attrDefs.length) {
    const attrProps = {};
    const attrRequired = [];
    for (const [name, aDef] of attrDefs) {
      attrProps[name] = apply(`attrs.${name}`, attrSchema(aDef));
      if (aDef.required) attrRequired.push(name);
    }
    properties.attrs = { type: "object", properties: attrProps, additionalProperties: false };
    if (attrRequired.length) {
      properties.attrs.required = attrRequired;
      required.push("attrs");
    }
  }

  const slotDefs = Object.entries(def.spec.slots ?? {});
  if (slotDefs.length) {
    const slotProps = {};
    const slotRequired = [];
    for (const [name, sDef] of slotDefs) {
      slotProps[name] = sDef.type === "options"
        ? optionsSlotSchema(sDef)
        : apply(`slots.${name}`, { type: "string" });
      if (sDef.required) slotRequired.push(name);
    }
    properties.slots = { type: "object", properties: slotProps, additionalProperties: false };
    if (slotRequired.length) {
      properties.slots.required = slotRequired;
      required.push("slots");
    }
  }

  const childDef = def.spec.children;
  if (childDef && childDef.allowed !== false) {
    const items = childDef.allowed.includes("*")
      ? { $ref: "#/$defs/anySpec" }
      : { anyOf: childDef.allowed.map(p => {
          if (!allPatternNames.includes(p)) {
            throw new Error(`Pattern "${def.pattern}": erlaubtes Kind "${p}" existiert nicht in der Registry.`);
          }
          return { $ref: `#/$defs/${p}` };
        }) };
    properties.children = { type: "array", items };
    if (childDef.min) {
      properties.children.minItems = childDef.min;
      required.push("children");
    }
  }
  // allowed === false: `children` taucht gar nicht auf – additionalProperties
  // verbietet den Key komplett. Strenger als der Expander (der [] toleriert), bewusst.

  properties.provenance = PROVENANCE_SCHEMA;

  return {
    type: "object",
    title: def.pattern,
    description: def.description,
    properties,
    required,
    additionalProperties: false
  };
}

/**
 * Registry -> JSON Schema (draft 2020-12).
 * Deterministisch: gleiche Registry => byte-identisches Schema (Patterns sortiert).
 */
export function buildSchema(registry) {
  const names = Object.keys(registry.patterns).sort();
  if (names.includes("anySpec")) throw new Error(`Pattern-Name "anySpec" kollidiert mit dem Schema-Wurzel-Def.`);

  const $defs = {
    anySpec: { anyOf: names.map(n => ({ $ref: `#/$defs/${n}` })) }
  };
  for (const n of names) {
    $defs[n] = patternDefSchema(registry.patterns[n], names);
  }

  return {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: `axds-spec.schema.json`,
    title: "AXDS Spec",
    description:
      `Generiert aus AXDS-Registry ${registry.version} (hash ${registry.contentHash}). ` +
      `Eine schema-valide Spec expandiert deterministisch zu kanonischem, a11y-verdrahtetem Markup. ` +
      `LLMs emittieren Specs gegen dieses Schema – nie Markup.`,
    $ref: "#/$defs/anySpec",
    $defs
  };
}
