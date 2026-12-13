# AXDS — An A11y-first, AI-ready Design System

**The product is the Registry + the Expander. Plain semantic HTML is their runtime target.**
LLMs write specs, never markup. Designers design against the markup, never the structure. Markup is produced deterministically — or it fails hard before anything renders.

---

## Why

Coding agents are good at prose and bad at invariants. UI and accessibility are almost entirely invariants: a `<label for>` must point at an existing `id`, `aria-describedby` must join the hint and the error, `role="alert"` must follow from an error tone — rules a token-predicting model will *usually* get right and therefore *reliably* gets wrong at scale. The usual answer is to push these rules into the prompt, which costs tokens, determinism, and testability, and still only makes violations less likely instead of impossible.

AXDS moves the boundary: hard rules run deterministically, interpretation runs through the model and ends at a human. A model emits a flat, validatable **Spec**; a deterministic **Expander** turns that Spec into canonical, ARIA-wired HTML using a machine-readable **Registry**; a **verification harness** proves the invariants on every build. The model picks the *what*; the *how* can never be wrong because the model never writes it.

---

## Architecture

```mermaid
flowchart LR
    Author([LLM · human · on-device model]):::src -->|writes| Spec[Spec JSON]
    Registry[(Registry<br/>tokens · patterns · a11y constraints)]:::reg
    Registry -->|JSON Schema export<br/>constrained-decoding / MCP-ready| Spec
    Spec -->|validate| Gate{schema + contract valid?}
    Gate -->|no| Errors[structured errors<br/>code · path · message]
    Errors -. repair loop .-> Spec
    Gate -->|yes| Expander[[deterministic Expander]]
    Registry --> Expander
    Expander --> HTML[canonical semantic HTML<br/>ds-* attributes · wired ARIA]
    HTML --> Harness[verification harness<br/>contrast · axe · soundness · golden · APG]
    classDef src fill:#0d9,stroke:#064,color:#012
    classDef reg fill:#09c,stroke:#036,color:#fff
```

| Layer | Claim | Implementation |
| --- | --- | --- |
| 1 · Spec as API | The model emits a flat, validatable declaration | `specs/examples/*.json`, pattern contracts in `registry/patterns/*.json` |
| 2 · Expander | Spec → markup, deterministic, hard fail before render | `src/expander/expand.mjs` (identical in Node and the browser) |
| 3 · Runtime | Plain semantic HTML with `ds-*` attributes; JS is progressive enhancement only | `src/runtime/runtime.js`, `src/styles/components.css` |
| 4 · Registry | Single source of truth: tokens + patterns + schemas + constraints, hashed and self-validated | `registry/` → `dist/registry.json` |
| 5 · A11y as data | Constraints are machine-readable and enforced by the Expander | `a11y.constraints` in the pattern JSON files |

---

## Concrete example

A model emits this Spec (it is validated against the exported JSON Schema, so it *cannot* be structurally invalid):

```json
{
  "pattern": "text-field",
  "attrs": { "name": "email", "inputType": "email", "required": true },
  "slots": { "label": "Email address", "description": "We will only use this to reply." }
}
```

The Expander produces canonical, fully ARIA-wired HTML — `label[for]`, `aria-describedby`, and the input `id` are generated, never authored:

```html
<div ds-text-field>
  <label for="ds-text-field-1-input">Email address</label>
  <p ds-hint id="ds-text-field-1-desc">We will only use this to reply.</p>
  <input id="ds-text-field-1-input" name="email" type="email" required
         aria-describedby="ds-text-field-1-desc">
</div>
```

A test asserts the wiring directly, so a broken contract fails the build:

```js
const html = expand(spec, registry);
assert.match(html, /<label for="ds-text-field-1-input"/);
assert.match(html, /<input id="ds-text-field-1-input"[^>]*aria-describedby="ds-text-field-1-desc"/);
```

Omit the label and no markup is produced at all — the Expander returns a structured error instead of degraded output:

```json
[{ "code": "slot.required", "path": "$.slots.label", "message": "Required slot is missing." }]
```

---

## Quickstart

```bash
git clone https://github.com/kludtmann-source/axds.git
cd axds
npm install          # dev-only: the verification gates (axe-core, jsdom, ajv)
npm run build        # registry → schema → css → lint → tests → gates → demo/ssr/studio/landing
open dist/index.html # the landing page: itself Expander output, zero runtime JS
```

The Expander, Registry, and Runtime are dependency-free; `npm install` only pulls the gate tooling. No `.env` is required for the build — the one LLM feature (`npm run intent`) reads an optional key via Node's `--env-file-if-exists`, so nothing else breaks when it is absent.

```bash
cp .env.example .env         # only for the LLM intent flow; add ANTHROPIC_API_KEY
npm run intent -- "Contact form with name, email and message"
```

Use the Expander programmatically:

```js
import { readFileSync } from "node:fs";
import { expand, validate } from "./src/expander/expand.mjs";

const registry = JSON.parse(readFileSync("dist/registry.json", "utf8"));
const errors = validate(spec, registry); // [] when valid
const html = expand(spec, registry);     // throws ExpansionError with a structured error list
```

---

## TypeScript

`ts/` ships a strictly-typed consumer of the design system — `Spec`/`Registry` types plus a `validateSpec()` that checks a Spec against the registry-exported JSON Schema and returns typed `{ code, path, message }` errors. It compiles under `strict` + `noUncheckedIndexedAccess`:

```bash
npm run typecheck   # tsc --noEmit over ts/
npm run test:ts     # compile + run the TypeScript validator test
```

---

## What the Expander enforces (it does not merely recommend)

- **Mandatory labels:** a `text-field` without a label is an `ExpansionError`, not a warning — no markup is produced.
- **Automatic wiring:** `label[for]`, `aria-describedby` (hint + error joined), and `aria-invalid` are generated; the consumer cannot forget them because it never writes them.
- **Tone → role binding as data:** an `alert` with `tone: danger` gets `role="alert"`; `info` gets `role="status"`. The model never makes that call.
- **Structural governance:** `spec.parent` and `children.allowed` decide where a pattern may appear; a `form` accepts no free buttons, a `feature` is only valid inside a `feature-grid`. The registry build fails if the two directions disagree.
- **No executable `href`:** `link` allows only `https://`, in-page anchors, and relative paths — `javascript:` and `data:` are not emittable, not even under constrained decoding, because the rule lives in the exported schema.
- **Determinism:** the same Spec + the same Registry produce byte-identical markup (enforced by checked-in golden files).

---

## AI-ready, concretely

- **Schema export** (`npm run build:schema`) compiles the Registry into a JSON Schema (draft 2020-12) → `dist/spec.schema.json`. Used as a structured-output / constrained-decoding schema, a model cannot emit an invalid Spec. The build guarantees **schema-valid ⇒ expands without error**.
- **Repair loop** (`src/repair/repair.mjs`): validate → structured error list → corrected Spec → validate again. The Expander stays the only authority; the proposer (LLM, human, or deterministic fixer) is swappable.
- **Intent → UI** (`npm run intent`): prose intent → the model emits a Spec against the schema (never markup) → validate → optional repair rounds → Expander → `dist/pen.html`.
- **Small enough for on-device:** because the vocabulary is closed and enforced, the intent task is classification + slot-filling, not generation — small enough for browser models (Chrome Prompt API with the exported schema as `responseConstraint`).

---

## Verification harness

Every gate below runs inside `npm run build` and fails hard:

- **Contrast gate** (`check:contrast`): WCAG contrast ratios computed as pure math over token values; the pairs are data in `registry/tokens.json`.
- **A11y gate** (`check:a11y`): axe-core over the expanded markup — one sample Spec per pattern, generated from the registry contract, plus the real fixtures. A new pattern is in the gate automatically.
- **Soundness gate** (`check:schema`): proves *schema-valid ⇒ expands without error* against ajv strict, including a mutation sweep.
- **APG keyboard protocol** (`test:apg`): the single carve-out (`combobox`) is verified in real Chromium (Playwright) — type→filter, arrows→`aria-activedescendant`, Enter→commit, Escape/blur→close, plus the no-JS fallback.
- **Golden files** (`test/golden/`): byte-exact markup references, checked in; intended changes go through `golden:update` and the diff is the change control.

GitHub Pages deploys only what `npm run build` produces — a red gate fails the build and a failed build does not deploy.

---

## Design surfaces

- **Studio** (`npm run build:studio` → `dist/studio.html`): code on the left (Monaco: editable Spec JSON, read-only canonical markup), live view on the right (the real Expander and runtime). `(+)` drop-ins offer exactly what the registry allows at each position.
- **Pen** (`npm run build:pen -- specs/examples/kontakt.json` → `dist/pen.html`): one self-contained CodePen-ready file. Tokens are an editable `:root` block; the canonical markup is read-only. A built-in export diffs changed tokens back to `registry/tokens.json` as DTCG JSON.
- **Tokens:** two DTCG layers in `registry/tokens.json` (primitives → semantics). `build:css` emits custom properties; `lint:tokens` enforces that component CSS consumes only semantics, never raw hex.
- **Figma** (`npm run build:figma`): generates a Figma plugin that creates the tokens as a Variable Collection (semantics as real aliases) plus core components.

---

## Deliberate limits (walking skeleton)

- **30 patterns, not 60:** the architecture is complete, the breadth is not.
- **Journeys** are named but not built: multi-step goals as validated plans would be a second contract type above the Expander — the Expander learns nothing for it.
- **Composite widgets:** `combobox` is the one implemented carve-out; Tree, Grid, and Tabs would follow the same `a11y.carveOut` mechanism.
- **No registry migrations yet:** patterns are versioned, but there is no migration path for specs when a contract breaks.

MIT licensed.
