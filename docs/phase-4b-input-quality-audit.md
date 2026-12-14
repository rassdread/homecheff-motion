# Phase 4B input quality audit

## Why every preset blocked on the Phase 4A fixture

`evaluateMotionPresetPipeline` always builds vision signals. The Phase 4A fixture was `{ id: "fixture-identity", role: "primary_identity" }` with no width, no detector output and no vision analysis.

Those signals use source `heuristic`. `evaluateMotionVisualRequirement` treated any signal list as a finished analysis. `faceDetected` was false, so every preset that requires a face failed `canRender`. `validateMotionQuality` then set `blockRender` because `canRender` was false.

That fixture is an incomplete synthetic upload. It is not a rejected portrait.

A second leak made the opposite mistake after a vision object existed: `detectMotionCharacterParts` treated every non-logo object as having a face. A blurred or empty analysis could pass a face requirement.

## What changed

- Unanalyzed heuristic signals fall back to the existing upload heuristic. They are not a negative face result.
- While analysis has not run, a low overall score does not block by itself. A missing required view, such as a full body, still blocks.
- A vision object that is not a person, character or mascot no longer invents a face. Confidence below 0.35 does not count as a visible face.
- Identity protection stays. A real analysis without a required face still blocks.

## How the fixtures were judged

| Fixture | Analysis | Result |
| --- | --- | --- |
| portrait, full body, stored character, product | simulated metadata | used to see which preset can start |
| unanalyzed identity | no analysis | the Phase 4A case |
| poor, landscape, no subject | simulated metadata | quality gate blocks a person preset |
| multiple people | simulated two person boxes | customer must choose who |
| television plus a person | simulated metadata | extraction is not implemented |
| character plus place or product | simulated metadata | not a start/end pair |

No local detector was run. No production photo was analyzed.

## Customer language

Technical keys stay internal. The plan returns:

- “Gebruik een foto waarop je gezicht duidelijk zichtbaar is.”
- “Voor deze beweging maken we eerst een passende scène.”
- “Op deze foto staan meerdere personen. Wie wil je gebruiken?”
- “Een televisiefoto kunnen we nog niet automatisch uitsnijden.”

The original upload is kept. Extra stills are a new quote. `execute` stays false until a later confirmation. Nothing is charged in this phase.
