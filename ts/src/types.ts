/**
 * Strictly-typed view of the AXDS registry and spec vocabulary.
 *
 * These types mirror the data the build emits to `dist/registry.json` and the
 * flat specs an LLM is expected to produce. They are intentionally structural:
 * the registry is the single source of truth, so the validator reasons about a
 * spec against the registry rather than against a hand-maintained union.
 */

/** A single structured validation finding, mirroring the Expander's errors. */
export interface SpecError {
  /** Stable machine code, e.g. `slot.required` or `pattern.unknown`. */
  readonly code: string;
  /** JSON path to the offending node, e.g. `$.children[0].slots.label`. */
  readonly path: string;
  /** Human-readable, English message. */
  readonly message: string;
}

/** Primitive values an attribute may carry. */
export type AttrValue = string | number | boolean;

/** A selectable option for `select`, `radio-group`, and `combobox` slots. */
export interface OptionItem {
  readonly value: string;
  readonly label: string;
}

/** A slot value: plain text, or a list of options for choice patterns. */
export type SlotValue = string | readonly OptionItem[];

/**
 * A flat, validatable AXDS specification. A model emits this against the
 * exported schema; the Expander turns it into canonical, ARIA-wired markup.
 */
export interface Spec {
  readonly pattern: string;
  readonly attrs?: Readonly<Record<string, AttrValue>>;
  readonly slots?: Readonly<Record<string, SlotValue>>;
  readonly children?: readonly Spec[];
  readonly parent?: string;
}

/** Contract for a single attribute of a pattern. */
export interface AttrSpec {
  readonly type?: "string" | "boolean" | "number";
  readonly enum?: readonly string[];
  readonly required?: boolean;
  readonly pattern?: string;
}

/** Contract for a single slot of a pattern. */
export interface SlotSpec {
  readonly type: "text" | "options" | string;
  readonly required?: boolean;
  readonly min?: number;
}

/** Governance over which children a pattern accepts. */
export interface ChildrenSpec {
  /** `false` forbids children; a list whitelists child pattern names. */
  readonly allowed: false | readonly string[];
  readonly min?: number;
}

/** The validatable contract portion of a registry pattern. */
export interface PatternSpec {
  readonly attrs?: Readonly<Record<string, AttrSpec>>;
  readonly slots?: Readonly<Record<string, SlotSpec>>;
  readonly children?: ChildrenSpec;
}

/** A pattern entry as stored in the consolidated registry. */
export interface PatternEntry {
  readonly pattern: string;
  readonly version: string;
  readonly description: string;
  readonly spec: PatternSpec;
}

/** The consolidated, machine-readable registry (`dist/registry.json`). */
export interface Registry {
  readonly version: string;
  readonly contentHash: string;
  readonly patterns: Readonly<Record<string, PatternEntry>>;
}
