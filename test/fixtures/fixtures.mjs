/** Gemeinsame Fixture-Liste fuer Golden-Files (test/golden.test.mjs),
 *  deren Regeneration (scripts/update-golden.mjs) und den axe-Check. */
export const GOLDEN_FIXTURES = [
  { name: "schaden-melden", specPath: "specs/schaden-melden.json" },
  { name: "kitchen-sink", specPath: "test/fixtures/kitchen-sink.json" }
];
