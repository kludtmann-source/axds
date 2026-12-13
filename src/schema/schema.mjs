/**
 * AXDS schema export – makes "AI-ready" concrete.
 * Generates a JSON Schema (draft 2020-12) from the registry that works directly as
 * a structured-output / constrained-decoding schema for LLMs: a model
 * emitting against this schema CANNOT produce an invalid spec –
 * validation moves from after the fact (expander fail) to before it (decoding).
 *
 * Guarantee direction: the schema is at least as strict as the expander.
 * Every schema-valid spec passes validate() without errors (conformance test
 * in test/schema.test.mjs). The reverse deliberately does not hold everywhere –
 * e.g. the schema forbids `children: []` entirely on patterns without children,
 * whereas the expander still tolerates an empty array.
 *
 * A11y constraints are COMPILED into schema keywords (dispatch below,
 * mirroring CONSTRAINT_RULES in the expander). A rule without a
 * compiler fails hard: otherwise the schema would be silently weaker than
 * the expander – exactly the kind of drift this project rules out.
 */

/** rule -> JSON schema fragment. Must cover CONSTRAINT_RULES in the expander. */
export const CONSTRAINT_COMPILERS = {
  // trim() === "" is forbidden => at least one non-whitespace character.
  nonEmptyText: () => ({ minLength: 1, pattern: "\\S" }),
  minLength: c => ({ minLength: c.value }),
  maxLength: c => ({ maxLength: c.value }),
  pattern: c => ({ pattern: c.value })
};

/** Merge keywords without conflicts; collisions move to allOf. */
function mergeKeywords(target, fragment) {
  for (const [k, v] of Object.entries(fragment)) {
    if (k in target && JSON.stringify(target[k]) !== JSON.stringify(v)) {
      (target.allOf ??= []).push({ [k]: v });
    } else {
      target[k] = v;
    }
  }
}

/** Slot type "options" -> array schema. In sync with validateOptions in the
 *  expander: non-empty strings for value/label, no foreign keys, no
 *  exact duplicates (uniqueItems), min -> minItems. */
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

/** Provenance block - mirroring validateProvenance in the expander.
 *  Not relevant to expansion: byte-identical markup with and without. */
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
  // allowed === false: `children` does not appear at all – additionalProperties
  // forbids the key entirely. Stricter than the expander (which tolerates []), deliberately.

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
 * Deterministic: same registry => byte-identical schema (patterns sorted).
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
