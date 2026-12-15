# Existing services reused

| Responsibility | Existing function |
| --- | --- |
| Customer session | `requireActiveUser`, role `user` |
| Preset plan | `planCreativeProduction` |
| Canonical prompt | `canonicalPresetInstructionBlock` |
| Image edit | `fetchOpenAiImageEdits` and `resolveOpenAiImageEditModel` |
| Motion body | `submitViduImageToVideo` |
| Voice | `buildVoiceRequest`, `synthesizeElevenLabsSpeech` |
| Sound | `generateElevenLabsSfx` |
| Orchestrator | `assembleOrchestratorExecutionFromHandoff` |
| Wallet | `reserveCentralHc`, `captureCentralHc`, `releaseCentralHc` |
| Growth HTTP | `growthFetch`, replaced only when the local fixture flag is on and the database host is localhost |
| Jobs | `StudioGenerationJob` |
| Project and images | `AnimationProject`, `AnimationImage` |
| Versions | `ProjectRenderVersion` |
| Timeline | `applySharedTimelineToMergedVideo` through worker route `/jobs/creative-timeline/process` |

No second wallet, orchestrator, or preset catalog was added. The Phase 4D in-memory runner remains for its earlier test. The customer button no longer stops at the old prefill route.
