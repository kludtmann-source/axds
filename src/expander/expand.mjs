/**
 * AXDS Expander – layer 2.
 * Deterministic: same spec + same registry => identical markup.
 * No model, no heuristics. Validation fails hard BEFORE any rendering.
 *
 * Runs identically in Node (build-time / codemod) and the browser (runtime / canvas).
 */

export class ExpansionError extends Error {
  constructor(errors) {
    super("Spec ungueltig:\n" + errors.map(e => `- [${e.code}] ${e.path}: ${e.message}`).join("\n"));
    this.name = "ExpansionError";
    this.errors = errors;
  }
}

const VOID_ELEMENTS = new Set(["input", "br", "hr", "img", "meta", "link"]);

export function escapeHtml(s) {
  return String(s)
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

/**
 * Constraint rules as an extensible dispatch. A handler receives the
 * resolved value + the constraint definition and returns `true` on a violation.
 * New a11y/governance rules are registered here, not scattered through the validation flow.
 */
export const CONSTRAINT_RULES = {
  nonEmptyText: v => v !== undefined && String(v).trim() === "",
  minLength: (v, c) => v !== undefined && String(v).length < c.value,
  maxLength: (v, c) => v !== undefined && String(v).length > c.value,
  // Deliberately NO skip for empty values: otherwise e.g. name: "" slips past
  // ^[A-Za-z]…. Keeps the expander and the schema export exactly in sync.
  pattern: (v, c) => v !== undefined && !new RegExp(c.value).test(String(v))
};

/* ---------------- Validation ---------------- */

/**
 * Slot type "options": list of { value, label }. Repetitive data is DATA,
 * not child patterns – select/radio-group/combobox consume the same type.
 * Exact duplicates are forbidden (in sync with `uniqueItems` in the
 * schema export – the expander checks nothing the schema cannot express,
 * otherwise the soundness guarantee would break).
 */
function validateOptions(v, sDef, path, errors) {
  if (!Array.isArray(v)) {
    errors.push({ code: "slot.type", path, message: `Slot muss eine Options-Liste (Array) sein, bekam ${typeof v}.` });
    return false;
  }
  const before = errors.length;
  const seen = new Set();
  v.forEach((item, i) => {
    const p = `${path}[${i}]`;
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      errors.push({ code: "option.shape", path: p, message: "Option muss ein Objekt { value, label } sein." });
      return;
    }
    for (const k of Object.keys(item)) {
      if (k !== "value" && k !== "label") errors.push({ code: "option.unknownKey", path: `${p}.${k}`, message: `Option kennt keinen Key "${k}".` });
    }
    for (const k of ["value", "label"]) {
      if (typeof item[k] !== "string" || item[k].trim() === "") {
        errors.push({ code: `option.${k}.nonempty`, path: `${p}.${k}`, message: `Option braucht ein nicht-leeres "${k}" (String).` });
      }
    }
    const fingerprint = JSON.stringify([item.value, item.label]);
    if (seen.has(fingerprint)) errors.push({ code: "option.duplicate", path: p, message: "Exakt doppelte Option." });
    seen.add(fingerprint);
  });
  if (sDef.min && v.length < sDef.min) {
    errors.push({ code: "options.min", path, message: `Mindestens ${sDef.min} Option(en) erforderlich.` });
  }
  return errors.length === before;
}

/** Provenance block: shape check mirrored by the schema export
 *  (PROVENANCE_SCHEMA in src/schema/schema.mjs) - both validators
 *  must accept the same specs, otherwise the soundness gate breaks. */
export const PROVENANCE_PRODUCERS = ["llm", "human", "tool"];
const PROVENANCE_KEYS = ["producer", "model", "promptVersion", "schemaVersion", "repairRounds", "createdAt"];
const PROVENANCE_CREATED_AT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

function validateProvenance(p, path, errors) {
  if (typeof p !== "object" || p === null || Array.isArray(p)) {
    errors.push({ code: "provenance.shape", path, message: "provenance muss ein Objekt sein." });
    return;
  }
  for (const k of Object.keys(p)) {
    if (!PROVENANCE_KEYS.includes(k)) {
      errors.push({ code: "provenance.unknownKey", path: `${path}.${k}`, message: `provenance kennt keinen Key "${k}".` });
    }
  }
  for (const k of ["producer", "schemaVersion", "createdAt"]) {
    if (p[k] === undefined) errors.push({ code: "provenance.required", path: `${path}.${k}`, message: `provenance braucht "${k}".` });
  }
  if (p.producer !== undefined && !PROVENANCE_PRODUCERS.includes(p.producer)) {
    errors.push({ code: "provenance.producer", path: `${path}.producer`, message: `producer muss einer von ${PROVENANCE_PRODUCERS.join("|")} sein.` });
  }
  for (const k of ["model", "promptVersion", "schemaVersion"]) {
    if (p[k] !== undefined && typeof p[k] !== "string") {
      errors.push({ code: "provenance.type", path: `${path}.${k}`, message: `"${k}" muss ein String sein.` });
    }
  }
  if (p.repairRounds !== undefined && (!Number.isInteger(p.repairRounds) || p.repairRounds < 0)) {
    errors.push({ code: "provenance.type", path: `${path}.repairRounds`, message: `"repairRounds" muss eine nicht-negative Ganzzahl sein.` });
  }
  if (p.createdAt !== undefined && (typeof p.createdAt !== "string" || !PROVENANCE_CREATED_AT.test(p.createdAt))) {
    errors.push({ code: "provenance.type", path: `${path}.createdAt`, message: `"createdAt" muss ein ISO-8601-Zeitstempel sein.` });
  }
}

function validateNode(spec, registry, path, errors) {
  if (typeof spec !== "object" || spec === null || Array.isArray(spec)) {
    errors.push({ code: "spec.shape", path, message: "Spec-Knoten muss ein Objekt sein." });
    return null;
  }
  const def = registry.patterns[spec.pattern];
  if (!def) {
    errors.push({ code: "pattern.unknown", path, message: `Unbekanntes Pattern "${spec.pattern}". Registry kennt: ${Object.keys(registry.patterns).join(", ")}.` });
    return null;
  }

  const attrs = spec.attrs ?? {};
  const slots = spec.slots ?? {};
  const children = spec.children ?? [];

  // Unknown keys: hard governance, no silent ignoring.
  // "provenance" is the only non-structural key: the spec's origin,
  // validated (so schema and expander don't drift apart), but
  // completely irrelevant to expansion - byte-identical markup
  // with and without (tested).
  for (const k of Object.keys(spec)) {
    if (!["pattern", "attrs", "slots", "children", "provenance"].includes(k)) {
      errors.push({ code: "spec.unknownKey", path, message: `Unbekannter Spec-Key "${k}".` });
    }
  }
  if ("provenance" in spec) validateProvenance(spec.provenance, `${path}.provenance`, errors);
  for (const k of Object.keys(attrs)) {
    if (!def.spec.attrs?.[k]) {
      errors.push({ code: "attr.unknown", path: `${path}.attrs.${k}`, message: `Pattern "${def.pattern}" kennt kein Attribut "${k}".` });
    }
  }
  for (const k of Object.keys(slots)) {
    if (!def.spec.slots?.[k]) {
      errors.push({ code: "slot.unknown", path: `${path}.slots.${k}`, message: `Pattern "${def.pattern}" kennt keinen Slot "${k}".` });
    }
  }

  // Attributes: required, enum, type, defaults.
  const resolvedAttrs = {};
  for (const [name, aDef] of Object.entries(def.spec.attrs ?? {})) {
    let v = attrs[name];
    if (v === undefined) {
      if (aDef.required) {
        errors.push({ code: "attr.required", path: `${path}.attrs.${name}`, message: `Pflichtattribut fehlt.` });
        continue;
      }
      v = aDef.default;
    }
    if (aDef.enum && v !== undefined && !aDef.enum.includes(v)) {
      errors.push({ code: "attr.enum", path: `${path}.attrs.${name}`, message: `"${v}" ist nicht erlaubt. Erlaubt: ${aDef.enum.join(", ")}.` });
      continue;
    }
    if (aDef.type === "boolean" && typeof v !== "boolean") {
      errors.push({ code: "attr.type", path: `${path}.attrs.${name}`, message: `Erwartet boolean, bekam ${typeof v}.` });
      continue;
    }
    if (aDef.type === "string" && v !== undefined && typeof v !== "string") {
      errors.push({ code: "attr.type", path: `${path}.attrs.${name}`, message: `Erwartet string, bekam ${typeof v}.` });
      continue;
    }
    resolvedAttrs[name] = v;
  }

  // Slots: required + type.
  const resolvedSlots = {};
  for (const [name, sDef] of Object.entries(def.spec.slots ?? {})) {
    const v = slots[name];
    if (v === undefined) {
      if (sDef.required) errors.push({ code: "slot.required", path: `${path}.slots.${name}`, message: `Pflicht-Slot fehlt.` });
      continue;
    }
    if (sDef.type === "options") {
      if (validateOptions(v, sDef, `${path}.slots.${name}`, errors)) resolvedSlots[name] = v;
      continue;
    }
    if (typeof v !== "string") {
      errors.push({ code: "slot.type", path: `${path}.slots.${name}`, message: `Slot muss Text sein, bekam ${typeof v}.` });
      continue;
    }
    resolvedSlots[name] = v;
  }

  // A11y constraints from the registry – evaluated via the rule dispatch.
  for (const c of def.a11y?.constraints ?? []) {
    const rule = CONSTRAINT_RULES[c.rule];
    if (!rule) {
      errors.push({ code: "constraint.unknownRule", path: `${path}.${c.target}`, message: `Unbekannte Constraint-Regel "${c.rule}".` });
      continue;
    }
    const [scope, key] = c.target.split(".");
    const v = scope === "slots" ? resolvedSlots[key] : resolvedAttrs[key];
    if (rule(v, c)) {
      errors.push({ code: c.id, path: `${path}.${c.target}`, message: c.message });
    }
  }

  // Children: allowed? min? recursive.
  const childDef = def.spec.children ?? { allowed: false };
  const resolvedChildren = [];
  if (children.length > 0 && childDef.allowed === false) {
    errors.push({ code: "children.forbidden", path: `${path}.children`, message: `Pattern "${def.pattern}" erlaubt keine Kinder.` });
  } else if (childDef.allowed !== false) {
    if (childDef.min && children.length < childDef.min) {
      errors.push({ code: "children.min", path: `${path}.children`, message: `Mindestens ${childDef.min} Kind(er) erforderlich.` });
    }
    children.forEach((child, i) => {
      const childPath = `${path}.children[${i}]`;
      if (Array.isArray(childDef.allowed) && !childDef.allowed.includes("*") && !childDef.allowed.includes(child?.pattern)) {
        // `child` carries the rejected pattern structurally: the repair loop
        // can then say where it may stand INSTEAD. A locally correct but
        // globally useless message was the ping-pong classic (form: forbidden
        // in section -> forbidden in page -> back to section -> ...).
        errors.push({ code: "children.notAllowed", path: childPath, child: child?.pattern, message: `"${child?.pattern}" ist in "${def.pattern}" nicht erlaubt. Erlaubt: ${childDef.allowed.join(", ")}.` });
      }
      const validated = validateNode(child, registry, childPath, errors);
      if (validated) resolvedChildren.push(validated);
    });
  }

  return { def, attrs: resolvedAttrs, slots: resolvedSlots, children: resolvedChildren };
}

/* ---------------- Rendering ---------------- */

function interpolate(template, ctx) {
  return template.replace(/\{(attrs|slots|item)\.([a-zA-Z][\w-]*)(?:\|([^}]*))?\}/g, (_, scope, key, fallback) => {
    const v = ctx[scope]?.[key];
    return v !== undefined ? String(v) : (fallback ?? "");
  });
}

function truthy(cond, ctx) {
  if (cond === "true") return true;
  const [scope, key] = cond.split(".");
  const v = ctx[scope]?.[key];
  return v !== undefined && v !== false && String(v).trim() !== "";
}

/**
 * Attribute directives as an ordered dispatch. Each directive is a key
 * in the attr-value object; the order sets the priority. New wiring
 * kinds (join, map, conditional, …) are registered here instead of as an if-cascade.
 */
const ATTR_DIRECTIVES = {
  joinIds(name, val, ctx, ids) {
    const parts = val.joinIds.filter(e => truthy(e.if, ctx)).map(e => ids(e.key));
    return parts.length ? ` ${name}="${parts.join(" ")}"` : "";
  },
  map(name, val, ctx) {
    const [scope, key] = val.key.split(".");
    const mapped = ctx.maps?.[val.map]?.[ctx[scope]?.[key]];
    return mapped !== undefined ? ` ${name}="${escapeHtml(mapped)}"` : "";
  },
  if(name, val, ctx) {
    if (!truthy(val.if, ctx)) return "";
    return "value" in val ? ` ${name}="${escapeHtml(val.value)}"` : ` ${name}`;
  }
};
const ATTR_DIRECTIVE_ORDER = ["joinIds", "map", "if"];

export const ATTR_DIRECTIVE_NAMES = ATTR_DIRECTIVE_ORDER;

function renderAttrValue(name, val, ctx, ids) {
  if (typeof val === "string") {
    if (val.startsWith("@id:")) return ` ${name}="${ids(val.slice(4))}"`;
    const rendered = escapeHtml(interpolate(val, ctx));
    // Empty values as bare attributes: `required` instead of `required=""` – the
    // canonical markup is the designer interface and reads like an
    // APG example. Semantically identical in HTML.
    return rendered === "" ? ` ${name}` : ` ${name}="${rendered}"`;
  }
  if (val && typeof val === "object") {
    for (const key of ATTR_DIRECTIVE_ORDER) {
      if (key in val) return ATTR_DIRECTIVES[key](name, val, ctx, ids);
    }
  }
  return "";
}

function renderTemplate(node, ctx, ids, indent) {
  if (node.slot === "children") {
    return ctx.childrenHtml.map(h => reindent(h, indent)).join("\n");
  }
  if (node.if && !truthy(node.if, ctx)) return "";

  // forEach: renders the child templates once per option. `item.value`/`item.label`
  // are resolvable in the item scope; `@id:x` automatically gets an item suffix,
  // so label[for]/input[id] pairs are uniquely wired PER OPTION.
  if (node.forEach) {
    const [, key] = node.forEach.split(".");
    const items = ctx.slots[key] ?? [];
    return items
      .map((item, i) => {
        const itemCtx = { ...ctx, item };
        const itemIds = k => ids(`${k}-${i}`);
        return (node.children ?? [])
          .map(c => renderTemplate(c, itemCtx, itemIds, indent))
          .filter(Boolean)
          .join("\n");
      })
      .filter(Boolean)
      .join("\n");
  }

  const pad = "  ".repeat(indent);
  let attrs = "";
  for (const [name, val] of Object.entries(node.attrs ?? {})) {
    attrs += renderAttrValue(name, val, ctx, ids);
  }

  const tag = node.el;
  if (VOID_ELEMENTS.has(tag)) return `${pad}<${tag}${attrs}>`;

  if (node.text !== undefined) {
    return `${pad}<${tag}${attrs}>${escapeHtml(interpolate(node.text, ctx))}</${tag}>`;
  }
  const inner = (node.children ?? [])
    .map(c => renderTemplate(c, ctx, ids, indent + 1))
    .filter(Boolean)
    .join("\n");
  // Empty elements on one line: <textarea>\n\n</textarea> would have whitespace as its VALUE.
  if (inner === "") return `${pad}<${tag}${attrs}></${tag}>`;
  return `${pad}<${tag}${attrs}>\n${inner}\n${pad}</${tag}>`;
}

/**
 * Indentation is pretty-printing – except in preformatted elements, where
 * whitespace is the VALUE. A <pre> (or <textarea>) must not be altered when
 * its parent node is indented, otherwise code examples and textarea contents
 * would differ depending on nesting depth.
 * Deterministic: the result depends only on the markup, not on the context.
 */
const PRE_OPEN_RE = /<(pre|textarea)\b/g;
const PRE_CLOSE_RE = /<\/(pre|textarea)>/g;

function reindent(html, indent) {
  const pad = "  ".repeat(indent);
  let depth = 0;
  return html
    .split("\n")
    .map(line => {
      const out = depth > 0 ? line : pad + line;
      depth += (line.match(PRE_OPEN_RE) ?? []).length;
      depth -= (line.match(PRE_CLOSE_RE) ?? []).length;
      if (depth < 0) depth = 0;
      return out;
    })
    .join("\n");
}

function renderNode(validated, counter) {
  const { def, attrs, slots, children } = validated;

  // Deterministic IDs: counter per expansion run (parent-first), scope per pattern instance.
  const instance = counter.next();
  const childrenHtml = children.map(c => renderNode(c, counter));
  const idCache = {};
  const ids = key => (idCache[key] ??= `ds-${def.pattern}-${instance}-${key}`);

  const ctx = { attrs, slots, maps: def.maps, childrenHtml };
  return renderTemplate(def.expansion, ctx, ids, 0);
}

/* ---------------- Public API ---------------- */

export function validate(spec, registry) {
  const errors = [];
  validateNode(spec, registry, "$", errors);
  return errors;
}

export function expand(spec, registry) {
  const errors = [];
  const validated = validateNode(spec, registry, "$", errors);
  if (errors.length) throw new ExpansionError(errors);
  let n = 0;
  const counter = { next: () => ++n };
  return renderNode(validated, counter);
}
