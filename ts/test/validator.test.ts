import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { loadRegistry, validateSpec } from "../src/index.js";
import type { Spec } from "../src/index.js";

const registryPath = fileURLToPath(
  new URL("../../../dist/registry.json", import.meta.url),
);
const registry = loadRegistry(registryPath);

test("a fully wired text-field validates clean", () => {
  const spec: Spec = {
    pattern: "text-field",
    attrs: { name: "email", inputType: "email", required: true },
    slots: { label: "Email address", description: "We will only use this to reply." },
  };
  assert.deepEqual(validateSpec(spec, registry), []);
});

test("a missing required label is a structured error, not a warning", () => {
  const errors = validateSpec(
    { pattern: "text-field", attrs: { name: "email" }, slots: {} },
    registry,
  );
  assert.ok(
    errors.some((e) => e.code === "slot.required" && e.path === "$.slots.label"),
  );
});

test("an unknown pattern fails with a path", () => {
  const errors = validateSpec({ pattern: "not-a-pattern" }, registry);
  assert.deepEqual(errors, [
    {
      code: "pattern.unknown",
      path: "$.pattern",
      message: 'Unknown pattern "not-a-pattern".',
    },
  ]);
});

test("an out-of-enum attribute value is rejected", () => {
  const errors = validateSpec(
    { pattern: "text-field", attrs: { name: "x", inputType: "color" }, slots: { label: "X" } },
    registry,
  );
  assert.ok(errors.some((e) => e.code === "attr.enum"));
});

test("governance forbids a free button inside a form", () => {
  const errors = validateSpec(
    {
      pattern: "form",
      attrs: { name: "contact" },
      slots: { title: "Contact", submitLabel: "Send" },
      children: [{ pattern: "button", slots: { label: "Go" } }],
    },
    registry,
  );
  assert.ok(
    errors.some((e) => e.code === "child.notAllowed" && e.path === "$.children[0]"),
  );
});

test("a select without options reports its missing slot", () => {
  const errors = validateSpec(
    { pattern: "select", attrs: { name: "topic" }, slots: { label: "Topic" } },
    registry,
  );
  assert.ok(
    errors.some((e) => e.code === "slot.required" && e.path === "$.slots.options"),
  );
});

test("a non-object spec is rejected before anything else", () => {
  assert.deepEqual(validateSpec(42, registry), [
    { code: "spec.type", path: "$", message: "Spec node must be an object." },
  ]);
});
