# AXDS — TypeScript

A small, strictly-typed consumer of the design system, kept dependency-free on
purpose (like the Expander, Registry, and Runtime it mirrors).

- [`src/types.ts`](./src/types.ts) — `Spec`, `Registry`, and `SpecError` types.
- [`src/validator.ts`](./src/validator.ts) — `validateSpec(input, registry)`:
  validates an untrusted spec against the registry contract (unknown patterns,
  required/unknown attributes and slots, attribute enums, options lists, and
  child governance) and returns structured errors with JSON paths.
- [`src/index.ts`](./src/index.ts) — public entry plus `loadRegistry()`.
- [`test/validator.test.ts`](./test/validator.test.ts) — runs against the real
  `dist/registry.json`.

Compiled under `strict`, `noUncheckedIndexedAccess`, and
`exactOptionalPropertyTypes`.

```bash
npm run typecheck   # tsc --noEmit over ts/
npm run test:ts     # build the registry, compile, and run the validator test
```
