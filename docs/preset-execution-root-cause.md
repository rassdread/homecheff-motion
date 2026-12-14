# Preset execution root cause

## Original path

A signed-in customer selects a creative preset on `/animate/instant`.

1. `detectMotionActionPresetFromMessage` in `src/lib/motion-action-presets.ts` maps the message to a preset id.
2. `buildActionPresetPrefillPackage` stores `promptTemplate` as `promptDraft` and `negativePrompt` on the prefill package.
3. `buildMotionActionPresetMetadata` writes `hcActionPreset` onto poster settings. Before this change that metadata omitted `negativePrompt`.
4. The instant page stores `engineSnapshot` from `evaluateMotionPresetPipeline` on the same object.
5. Creating the project sends `posterMotionSettings.hcActionPreset` to `POST /api/animations/projects`. `presetId` on that request is the quality preset (`standard` and the other animation qualities), not the creative preset id.
6. `src/server/animation-jobs/service.ts` builds the motion instruction only from `motionPresetCombinedPromptBlock(engineSnapshot)`.
7. That block joined the identity lock, the intelligence profile, and the storyboard. It did not read `promptTemplate` or `negativePrompt`.
8. `resolveMotionPresetStoryboard` filled 58 presets with `Perform preset action beat`.
9. `buildBudgetedViduPrompt` can drop a later line whose wording repeats a signature already seen, including a line that merely contains “cinematic”.
10. `createStartEndVideoJob` sends `prompt`, `images`, `duration`, `resolution`, and `audio: false`. Vidu start-end has no negative-prompt field.

Studio planning uses the same storyboard through `scenePlanFromMotionPreset`. Director and orchestrator do not rebuild the Vidu body. The customer motion job is the path that reaches the provider.

## Failure point

`motionPresetCombinedPromptBlock` was the drop. The canonical action and the negative instructions were still on the preset and on the prefill package, and they were not copied into the instruction that the job sends.

The generic beat was introduced in the storyboard fallback, then copied into that same instruction. A later layer did not restore the template. A dry run of the real budgeter, before the correction, kept 0 of 65 templates, 0 of 65 negative instructions, and 58 generic beats.

## Files and functions

| File | Function | Role |
| --- | --- | --- |
| `src/lib/motion-action-presets.ts` | `detectMotionActionPresetFromMessage` | Keyword match. “doelpunt” and “scoor” selected `goal_celebration`. |
| `src/lib/motion-preset-engine-orchestrator.ts` | `motionPresetCombinedPromptBlock` | Built the job instruction without the canonical action. |
| `src/lib/motion-preset-storyboards.ts` | `resolveMotionPresetStoryboard` | Invented `Perform preset action beat` for presets without a hand-written board. |
| `src/lib/vidu-prompt-budget.ts` | `deduplicatePromptText` | Could drop a later cinematic line. |
| `src/server/animation-jobs/service.ts` | job prompt assembly | Inserted only the snapshot block. |
| `src/server/video-providers/vidu.ts` | `createStartEndVideoJob` | Final body. No negative field. |

## Before and after

Before, the budgeted provider prompt did not contain the preset `promptTemplate` or `negativePrompt`. Fifty-eight storyboards said `Perform preset action beat`. “Laat mij een doelpunt maken” selected the celebration preset.

After, the same builders put `Canonical action:` and `Creative constraints:` at the front of the instruction. Those lines are exempt from signature dedupe. The storyboard fallback uses `motionSettings.movement`, camera, and `promptTemplate`. A job without an engine snapshot still receives the canonical block from `hcActionPreset` metadata, including the optional `negativePrompt` stored in the existing JSON field. Scoring requests no longer select `goal_celebration`.

## What was reused

- The existing 65-preset catalog and `getMotionActionPreset`.
- `evaluateMotionPresetPipeline`, identity lock, intelligence profiles, and storyboards.
- `buildBudgetedViduPrompt`.
- `mapMotionPresetToTransformationIntent` and `canonicalRoleFromWizardSlot`.
- `selectMotionEngine` for camera-only, character movement, and free reuse.
- The existing Vidu start-end payload shape. `buildViduStartEndRequestBody` is the same object the adapter sends. Tests call it and do not call the network method.
- Existing poster JSON. `negativePrompt` is optional. Older records stay readable. No migration.

## Why each change exists

- Canonical block first: the 3500-character budget keeps the front of the prompt, so the action survives truncation of later identity text.
- Labeled lines exempt from dedupe: a shared word such as “cinematic” was discarding the whole action line.
- Storyboard fallback: a generic beat is not an execution instruction.
- Metadata `negativePrompt`: drafts saved before an engine snapshot still carry the constraint.
- Intent resolver: scoring, celebrating, a penalty, a free kick, a trophy, and a stadium entrance are different requests. Bare “doelpunt” asks which one. There is no scoring preset, so the result is a missing capability and no generation.
- Role guard on `selectMotionEngine`: an identity photo plus a place or product is not a start frame and an end frame. `reference2video` stays unimplemented.
- No new catalog, no per-preset customer prompt, no new provider field.
