# Regression

Phase 4A’s 187 count was a wider selection. The file list was not stored. Phase 4B and 4C re-ran ten suites for 110 passes.

This phase adds `src/lib/phase-4d-red-carpet-execution.test.ts`.

Combined command, after the shutter mix:

`npx tsx --test` on the ten earlier suites plus the new file.

Result: 112 tests, 11 suites, 112 pass, 0 fail, 0 skipped.

`npx tsc --noEmit` passed before the shutter mix. The mix only changes FFmpeg arguments. `npx eslint` on the execution file passed after that mix.

`npm run build` passed after that mix. Next.js 16.2.4. The worker build was not run. No worker source changed.

The local MP4 is test media. A passing test is not a visual acceptance of a red carpet.
