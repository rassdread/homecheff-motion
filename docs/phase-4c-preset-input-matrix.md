# Preset input matrix

All 67 creative presets have a configuration from `resolvePresetInputConfiguration`. The machine-readable copy is `docs/phase-4c-preset-input-matrix.json`.

A new preset is included as soon as it is returned by `getAllMotionActionPresets`. There is no second hand-written catalog in the app. The prototype reads a sanitized export of the same function.

| | Count |
| --- | --- |
| Presets | 67 |
| With a required customer input | 67 |
| With at least one optional input | 66 |
| Portrait can start without a preparation still | 19 |
| Portrait needs a prepared scene | 39 |
| Other input, such as product, logo or mascot | 9 |

The customer supplies one photo or an existing character. A full-body action also needs a prepared body and, when the scene is a place, an environment. Studio plans that preparation. The customer does not pick the model.

Optional slots stay behind “Meer personaliseren”: outfit, place, a second person, a name, music, and for products a logo and an offer line. The offer line stays text.

Two uploaded photos are never a start frame and an end frame.
