# Financial verification

Catalog rates are unchanged: image 12, motion 80, voice 8, effect 11, music 22.

| Case | What the isolated ledger did |
| --- | --- |
| Portrait, plate, motion, one name | Reserved and captured 100. Released 0. |
| Same key again | Same version. No second file. |
| Montage failure after the requests were built | Captured 100. No version. Consumed HC 0. |
| Name-only change | Captured 8. Motion file unchanged. |

A low balance and a changed hash are still rejected by `confirmCreativeQuote` before this runner. No Growth reservation was made.
