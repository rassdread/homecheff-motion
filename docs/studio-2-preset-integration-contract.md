# Studio 2.0 preset integration contract

The isolated prototype is not connected. This is the existing server contract a later interface can call.

## Endpoint

Reuse the signed-in motion project route:

- `POST /api/animations/projects` creates the project. `requireUser` rejects an anonymous caller.
- `POST /api/animations/projects/:id/jobs/start` starts a job only after the existing confirmation path.

Do not send the creative preset id as `presetId`. That field is the animation quality preset (`standard` and the other existing qualities). The creative preset travels in `posterMotionSettings.hcActionPreset`.

## Fields that already exist

| Customer intent | Existing field |
| --- | --- |
| Canonical preset id | `posterMotionSettings.hcActionPreset.actionPresetId` |
| Canonical action | `hcActionPreset.promptTemplate` |
| Negative instructions | `hcActionPreset.negativePrompt` |
| Engine snapshot | `hcActionPreset.engineSnapshot` |
| Customer wording | `userIntent` |
| Language | `uiLanguage` |
| Uploaded media | `images[]` with preview and working URLs |
| Style | `stylePreset` and poster style settings |
| Duration preference | `duration` and `instantTransitionSeconds` |

The server rebuilds the provider prompt from the preset catalog and the snapshot. The browser does not supply the provider prompt, the model, or a price.

## Fields still missing on this route

| Need | Status |
| --- | --- |
| Semantic role per uploaded image | Roles exist in the transformation mapper. The project create body does not yet require a role on every image. |
| Optional environment reference | Can be a second image only when its role is location. It must not be sent as the end frame. |
| Optional customer name for a shout | Recorded as an unsupported audio requirement. No voice call. |
| Audio preferences | Red-carpet hints stay on the studio context. Vidu start-end still sends `audio: false`. |
| Personal preset | Use the same `hcActionPreset` shape. Do not add a second catalog. |
| Project ownership | Already bound to `requireUser`. The interface must not send another user id. |

## Validation

- Resolve the preset with `getMotionActionPreset`. Reject an unknown id.
- Run `resolveMotionPresetIntent` on `userIntent`. Scoring and a bare “doelpunt” must not become `goal_celebration`.
- Keep `selectMotionEngine` from turning identity plus location into start-end.
- If the plan adds images, clips, voice, music, or effects beyond the approved quote, return a revised cost preview. Do not start the job on the old approval.
- Prices stay server-side. The HC catalog is unchanged.

## Phase 3B items still open

These stay outside this contract:

- 35 customer journeys not retested in the prototype
- real video playback and real audio playback
- local media import verification
- complete v7 mobile layout and a physical phone
- remaining public SEO routes
- legal content review
- web app readiness
- technical settings reconciliation
