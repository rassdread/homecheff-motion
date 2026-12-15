# Production architecture

The runner uses the existing pieces:

- `canonicalPresetInstructionBlock` for the creative action.
- `prepareOpenAiImageGenerationsBody` for the preparation request.
- `buildViduImageToVideoRequestBody` for one prepared plate. The shape matches the existing image-to-video call: one image, `audio: false`, model `viduq2-turbo`.
- `buildVoiceRequest` for one Dutch name line.
- `assembleOrchestratorExecutionFromHandoff` for the scene. The name is narration, so lipsync is not sent.
- Local FFmpeg for the file the customer can play.

No second orchestrator, wallet, or preset catalog was added. The live pay button in the app was not retargeted. The HTTP route `/api/studio/creative-red-carpet` stays closed unless `HC_LOCAL_CREATIVE_FIXTURE=1`, and even then it does not start a provider.
