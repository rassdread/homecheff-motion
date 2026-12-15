# Regression results

Phase 4A reported 187 passing tests. Phase 4B reported 100. Those counts are different selections, not deleted tests.

Phase 4A’s 187 included the propagation file together with a wider related set that was current at that commit. Phase 4B re-ran nine suites after the creative-plan work and recorded 100 passes. This phase adds `src/lib/phase-4c-creative-execution.test.ts` with 10 tests, including a local FFmpeg overlap.

The exact 187 file list from Phase 4A was not stored in the repository. Phase 4B’s nine suites are still present. This phase ran those suites plus `src/lib/phase-4c-creative-execution.test.ts`:

`npx tsx --test src/lib/phase-4c-creative-execution.test.ts src/lib/phase-4b-creative-planning.test.ts src/lib/preset-execution-propagation.test.ts src/lib/motion-action-presets.test.ts src/lib/homecheff-assistant-interpretation.test.ts src/lib/assistant-conversational-interpretation.test.ts src/lib/studio-motion-route.test.ts src/lib/studio-pricing-catalog.test.ts src/lib/canonical-premium-spend-gate.test.ts src/lib/motion-preset-engine.test.ts src/lib/motion-vision-intelligence.test.ts`

Result: 110 tests, 10 suites, 110 passed, 0 failed, 0 skipped. Typecheck passed. Lint on the new files passed with no errors. The full `npm test` script was not run.

Mock confirmation is not a real generation. A green FFmpeg fixture is not a customer export. No preset is visually accepted.
