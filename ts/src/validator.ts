import type {
  AttrSpec,
  PatternEntry,
  Registry,
  SlotSpec,
  SpecError,
} from "./types.js";

/** Narrows `unknown` to a plain (non-array) object. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Narrows `unknown` to a non-empty, whitespace-trimmed string. */
function isNonEmptyText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

/** Narrows `unknown` to a well-formed options list (`{ value, label }[]`). */
function isOptionList(value: unknown): value is ReadonlyArray<unknown> {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        isRecord(item) &&
        isNonEmptyText(item["value"]) &&
        isNonEmptyText(item["label"]),
    )
  );
}

function checkAttrs(
  provided: Record<string, unknown>,
  contract: Readonly<Record<string, AttrSpec>>,
  path: string,
  errors: SpecError[],
): void {
  for (const [name, attr] of Object.entries(contract)) {
    if (attr.required && !(name in provided)) {
      errors.push({
        code: "attr.required",
        path: `${path}.attrs.${name}`,
        message: `Required attribute "${name}" is missing.`,
      });
    }
  }

  for (const [name, value] of Object.entries(provided)) {
    const attr = contract[name];
    if (attr === undefined) {
      errors.push({
        code: "attr.unknown",
        path: `${path}.attrs.${name}`,
        message: `Unknown attribute "${name}".`,
      });
      continue;
    }
    if (attr.enum !== undefined && !attr.enum.includes(String(value))) {
      errors.push({
        code: "attr.enum",
        path: `${path}.attrs.${name}`,
        message: `"${String(value)}" is not one of: ${attr.enum.join(", ")}.`,
      });
    }
  }
}

function checkSlots(
  provided: Record<string, unknown>,
  contract: Readonly<Record<string, SlotSpec>>,
  path: string,
  errors: SpecError[],
): void {
  for (const [name, slot] of Object.entries(contract)) {
    const value = provided[name];
    const present = name in provided;

    if (slot.required && !present) {
      errors.push({
        code: "slot.required",
        path: `${path}.slots.${name}`,
        message: `Required slot "${name}" is missing.`,
      });
      continue;
    }
    if (!present) continue;

    if (slot.type === "options") {
      if (!isOptionList(value)) {
        errors.push({
          code: "slot.type",
          path: `${path}.slots.${name}`,
          message: `Slot "${name}" must be a list of { value, label } options.`,
        });
        continue;
      }
      if (slot.min !== undefined && value.length < slot.min) {
        errors.push({
          code: "slot.min",
          path: `${path}.slots.${name}`,
          message: `Slot "${name}" needs at least ${slot.min} options.`,
        });
      }
    } else if (!isNonEmptyText(value)) {
      errors.push({
        code: "slot.type",
        path: `${path}.slots.${name}`,
        message: `Slot "${name}" must be non-empty text.`,
      });
    }
  }

  for (const name of Object.keys(provided)) {
    if (!(name in contract)) {
      errors.push({
        code: "slot.unknown",
        path: `${path}.slots.${name}`,
        message: `Unknown slot "${name}".`,
      });
    }
  }
}

function checkChildren(
  children: readonly unknown[],
  entry: PatternEntry,
  path: string,
  registry: Registry,
  errors: SpecError[],
): void {
  const governance = entry.spec.children;

  if (governance === undefined || governance.allowed === false) {
    if (children.length > 0) {
      errors.push({
        code: "children.notAllowed",
        path: `${path}.children`,
        message: `Pattern "${entry.pattern}" does not accept children.`,
      });
    }
    return;
  }

  const allowed = governance.allowed;
  if (governance.min !== undefined && children.length < governance.min) {
    errors.push({
      code: "children.min",
      path: `${path}.children`,
      message: `Pattern "${entry.pattern}" needs at least ${governance.min} child(ren).`,
    });
  }

  children.forEach((child, index) => {
    const childPath = `${path}.children[${index}]`;
    if (isRecord(child) && typeof child["pattern"] === "string") {
      if (!allowed.includes(child["pattern"])) {
        errors.push({
          code: "child.notAllowed",
          path: childPath,
          message: `"${child["pattern"]}" is not allowed inside "${entry.pattern}".`,
        });
      }
    }
    walk(child, childPath, registry, errors);
  });
}

function walk(
  node: unknown,
  path: string,
  registry: Registry,
  errors: SpecError[],
): void {
  if (!isRecord(node)) {
    errors.push({
      code: "spec.type",
      path,
      message: "Spec node must be an object.",
    });
    return;
  }

  const patternName = node["pattern"];
  if (typeof patternName !== "string") {
    errors.push({
      code: "pattern.missing",
      path: `${path}.pattern`,
      message: "Spec is missing a string `pattern`.",
    });
    return;
  }

  const entry = registry.patterns[patternName];
  if (entry === undefined) {
    errors.push({
      code: "pattern.unknown",
      path: `${path}.pattern`,
      message: `Unknown pattern "${patternName}".`,
    });
    return;
  }

  const attrs = isRecord(node["attrs"]) ? node["attrs"] : {};
  checkAttrs(attrs, entry.spec.attrs ?? {}, path, errors);

  const slots = isRecord(node["slots"]) ? node["slots"] : {};
  checkSlots(slots, entry.spec.slots ?? {}, path, errors);

  const children = Array.isArray(node["children"]) ? node["children"] : [];
  checkChildren(children, entry, path, registry, errors);
}

/**
 * Validates an untrusted spec against the registry contract and returns a list
 * of structured errors. An empty array means the spec is valid; the Expander
 * remains the final authority, but this mirrors its core gate in strict TS.
 */
export function validateSpec(input: unknown, registry: Registry): SpecError[] {
  const errors: SpecError[] = [];
  walk(input, "$", registry, errors);
  return errors;
}
