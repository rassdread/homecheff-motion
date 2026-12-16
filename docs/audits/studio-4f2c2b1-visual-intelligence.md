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
