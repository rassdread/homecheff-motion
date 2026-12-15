# Existing upload audit

The customer already has several upload paths. Phase 4C reuses them and does not add a second library.

| Path | Status |
| --- | --- |
| Instant image upload (`instant-image-upload-client.ts`) | EXISTING_AND_REUSABLE |
| Editor source upload and role labels | EXISTING_AND_REUSABLE |
| Studio user upload library | EXISTING_AND_REUSABLE |
| Character library and voice preview | EXISTING_NOT_CONNECTED to the new preset slots |
| Location, product and brand libraries | EXISTING_AND_REUSABLE as slot sources |
| Motion start/end upload | EXISTING_REQUIRES_MODIFICATION. Two files were easy to treat as start and end. The role check still blocks that. |
| Photo-to-video composer | EXISTING_NOT_CONNECTED. Left untouched because that work is unrelated and already dirty. |
| Image analysis and quality gate | EXISTING_AND_REUSABLE. An unanalyzed photo is still not a failed face. |
| Television extraction | MISSING |
| Reference-to-video | EXISTING_NOT_CONNECTED. The capability record stays unimplemented and untested on the account. |

Mobile camera and gallery are the file input `capture` and `accept` already used by the browser. Replacing one slot keeps the others. That behavior is in the creative draft helpers and in the prototype.
