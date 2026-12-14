# Provider payload verification

Offline only. `createStartEndVideoJob` was not called. `buildViduStartEndRequestBody` is the object that method sends after it resolves image URLs and after the existing API-key and real-call asserts. Image URLs below are fixtures.

`REAL_PROVIDER_REQUESTS = 0`.

## Route

| Item | Value |
| --- | --- |
| Route | Vidu `start-end` |
| Model in the fixture | `viduq2-turbo` |
| Duration | the preset `recommendedDurationSeconds` |
| Resolution | `720p` |
| `audio` | `false` |
| Negative API field | none. Vidu start-end does not accept one. |
| Negative handling | `Creative constraints:` inside `prompt` |
| Transmission | not performed |

The quality gate `qualityValidation.blockRender` stays true on this thin one-image fixture for all 65 presets. That gate is the existing identity check. It does not remove the canonical action from the constructed body, and it does not authorize a render.

## Representative bodies

Red carpet. The prompt starts with the canonical action and the constraints. A customer line such as “zwart pak” is appended as `Customer direction:` and does not replace the action.

```json
{
  "model": "viduq2-turbo",
  "images": ["fixture://identity", "fixture://identity"],
  "duration": 5,
  "resolution": "720p",
  "audio": false,
  "off_peak": false,
  "prompt": "Canonical action: The main character poses on a red carpet with camera flashes, confident celebrity moment, elegant stance, cinematic premiere style, realistic motion.\nCreative constraints: No distorted pose, broken limbs, identity drift, duplicate faces."
}
```

Goal celebration stays a celebration. A stadium sentence remains customer direction and environment. It does not become a scoring action.

Dance challenge keeps the physical movement from `motionSettings.movement`. `selectMotionEngine` does not classify that movement as camera-only.

Penalty keeps `penalty_kick`. The same body shape is used. The action text is the penalty template, not the celebration template.

## Input roles

`mapMotionPresetToTransformationIntent` keeps the person as the base (`sourceSlotId: person`, role `BASE`) and a pitch photo as `LOCATION_REFERENCE`. `selectMotionEngine` with roles `identity` and `location` returns `blocked_missing_assets` and `unsupported-reference-combination`. It does not build a start-end transformation. `execute` stays false.

Approved start and end frames, with no conflicting roles, still use the existing start-end route. That path is unchanged.

## Unsupported

| Capability | Result |
| --- | --- |
| Negative prompt parameter | Not sent. Constraints stay in the prompt text. A provider may ignore them. |
| `reference2video` | Not activated. |
| Scoring a goal | No preset. Interpretation returns `missingCapability: score_goal` and does not start a job. |
| Free kick | No preset. `missingCapability: free_kick`. |
| Crowd shouting a name | `inspectPersonalizedVoiceRequest` records the request. `providerCall` is false. `additionalChargeApplied` is false. |
| Television frame extraction | Not in this phase. |

Creative constraints are instructions, not a guarantee of provider behavior.
