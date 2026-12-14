# Production planning

`planCreativeProduction` in `src/lib/motion-creative-production-plan.ts` chooses the operations. The customer does not pick the model, the endpoint or the frame count.

Prices come from `STUDIO_NL_HC_ACTION_TARGETS`:

- image generation 12 HC
- motion 5s 720p turbo 80 HC
- voice generation 8 HC
- music generation 22 HC
- sfx generation 11 HC

A usable plate and one ordinary action use image-to-video: 80 HC. A sports action that needs a second pose uses start-end. If the upload can be the start, one new still plus one motion is 92 HC. If the body is not usable, two stills plus one motion is 104 HC.

A sequence shares frames. `score_goal` is 4 frames and 3 motions. From a portrait that cannot be the start, that is 4 × 12 + 3 × 80 = 288 HC. From a stored full-body character the first frame is reused, so 3 × 12 + 3 × 80 = 276 HC.

Music and effects stay off the simple total. A name call is one voice line at 8 HC and only when the customer asks. Three lines would be 24 HC. Distant spectators do not get lipsync.

Every plan returns `execute: false`, `providerCalls: 0` and `walletReservations: 0`. A changed operation after approval still has to go through the existing quotation. This phase does not call it with a live wallet.

`selectMotionEngine` still refuses to treat an identity photo plus a place or product as start and end frames.

Timing uses the preset duration and the segment count. Spoken lead times from the comedy path are unchanged. L-cut execution is still not available. Vidu extension is not treated as confirmed.
