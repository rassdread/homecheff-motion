# Studio 4F.2C.2B.1 — visual intelligence recovery

Audit of what already existed, what Studio 2.0 actually runs, and what this phase reconnected. No second editor, timeline, or renderer was added.

## Status of existing capabilities

| Capability | Source | Status | Studio 2.0 execution | Reaches export |
| --- | --- | --- | --- | --- |
| Premium image analysis | `startEditorImageAnalysis` | ACTIVE in the original editor | No. It authorises paid vision credits first. | Only through the old editor |
| Fusion premium analysis | `ensureFusionReferencePremiumAnalysis`, `ensureFusionWizardPremiumAnalyses` | ACTIVE for the fusion wizard | No | Old render path |
| Local RT-DETR | `detectObjectsForEditor` | ACTIVE | Yes, via `readLocalVision` | Subjects are stored and used for placement, not drawn into the video |
| Safe zones and contrast | `story-text-overlay.ts`, `adaptive-overlay-style.ts` | ACTIVE for storyboard ASS overlays | Not called by Studio 2 | Storyboard renderer only |
| Text measurement | `measureCustomerText` | ACTIVE | Yes | Yes, same line breaks in preview and `drawtext` |
| Publish styles | `publish-text-styling.ts` | ACTIVE as presets | Studio 2 keeps the five names and now paints them for readability | Yes |
| Text animations | `locked-text-overlay.ts`, ASS fade/move | ACTIVE in instant and storyboard exports | Studio 2 draws the existing fade alpha in `drawtext`. Slide, pop and typewriter stay on those older pipelines | Fade only |
| Motion envelope | new use of existing detection samples | The old three-frame boxes did not cover the path between samples | `subjectsFromDetections` now unions consecutive boxes of the same label | Used before placement |

Paid analysis stays behind its existing quotation. Automatic placement only calls the local detector, which records `chargedHc: 0`.

## Why the previous result looked wrong

- The preview positioned text on the whole stage. The photo used `contain` inside that stage, so type sat in the empty bars. Protected boxes used the same stage, so they did not match the picture.
- Font size used the stage width. A 320px film shown much wider drew oversized type. The export used the source frame.
- Promotie used the brand green as the letter colour, with a heavy black outline.
- “Mijn teksten” started from a fixed sample. The timeline kept the earlier four lines.
- Automatic placement did not read the picture unless the customer pressed a separate button. The 16-second export was placed without detections.
- Three samples left the walking figure unprotected between those frames.

## What this phase reconnected

- One canvas with the media aspect ratio for the picture, the type, and the protected areas.
- The same measurement for preview lines and the FFmpeg chain.
- Readable paints for the five existing styles. Promotie uses light type on a dark plate and keeps green as a thin accent.
- A short fade shared by the preview paint and the export alpha.
- Local reading when the customer chooses automatic placement, reused when the sample count still matches.
- The path between detection samples is protected for the whole interval.

## 4F.2C.2B.2 — Motion, Director and the remaining visual faults

Motion in this repository is the storyboard overlay path (`hybrid-motion-overlay`, baked-text records, `story-overlay-avoid-zones`). It does not track pixels across a customer upload. Studio 2 keeps the sample union from the previous phase and adds a fixed margin around each box. There is no second tracker.

Director and Director V2 place storyboard characters and assets (`studio-asset-placement-director`, `studio-character-position-from-detection`). They expect a storyboard project and are not called by the customer editor. Reconnecting them here would start a second placement path. They stay on the storyboard.

Faces: `facial-rig` only shifts an existing box. `cheff-punchline` is a fixed crop. MediaPipe face detection exists under `local-vision/mediapipe-detector`, and the setup check says the Node runtime is not supported. It was not started, and no model was downloaded. OCR avoid-boxes exist for story overlays and for a paid provider. Neither runs in Studio 2. Logos are not a local detector.

Safe-zone luminance (`analyzeSafeZonesFromImage`) is the existing Sharp measurement. Studio 2 now stores that average with the local detection and uses it to choose light or dark type. A plate is only the Zakelijk style on a dark picture, and it is one block. Filmisch reuses the existing slide-up expression. Fade stays the default. Pop and typewriter remain on `locked-text-overlay` because that path reveals characters one step at a time and is not the customer drawtext chain.

The stretched preview came from a canvas with `width: 100%` and `max-height: 52dvh`. The height was capped and the width stayed full, so `object-fit: fill` stretched a square photo and a 16:9 video. The canvas width is now limited by the same aspect ratio as the file.

## 4F.2C.2B.3 — player size and the comedy

The player then used `width: auto`. A 320×180 file stayed 320×180 inside a wider page. The player frame now uses the same fit as `fitDisplayedMedia`: the largest box inside the page width and 70dvh, at the source ratio. The frame is that box, so a square photo is not left inside a wider dark slab. Export resolution is unchanged.

The comedy `cmxjiihvr0001p20292yody8e` is not in the local database `homecheff_phase4d1`. Its script, shot plan, character sides and punchline spelling live in `studio-cinematic-continuity.ts` and `studio-generative-montage.ts`. The picture files, recordings and Montage v2 were not copied here. They were not downloaded from production. No local comedy export was created. Missing picture actions in that plan are the walk in, the vegetable insert, the picking, and the walk back. Each is one existing 5-second motion unit at 80 HC and $0.275 if it is ordered later. The stored voices, garden plate and basket plate are not in that count. The next mouth step is the existing facial rig and the stored Rhubarb cues for CHEFF's punchline. That path does not call Vidu or Sync.
