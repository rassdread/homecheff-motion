# Why the quote stopped

`confirmCreativeQuote` recorded an approval and returned. Nothing after that called the Orchestrator, an image builder, a Motion builder, or FFmpeg.

`planCreativeProduction` still returns `execute: false`. That stays. Exploring a preset does not start work.

The missing call was a confirmed-quote runner. `executeConfirmedCreativeProduction` now runs only after `confirmCreativeQuote` returns `authorized_mock`. A rejected, duplicate-as-new, or unpaid confirmation does not build provider bodies.
