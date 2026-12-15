# Deployment readiness

Do not deploy from this phase.

Studio will need a later publish of the customer route, the creative page, and the wallet fixture guard. The fixture flag must stay unset in production. Confirm then returns 409 until a separate provider approval removes that guard.

The worker route `/jobs/creative-timeline/process` is new. A future Render deploy of the native Node worker is required before production montage uses it. Build and start remain:

`npm ci && npm run build:worker`

`npm run worker`

Do not switch that service to Docker. The local worker process for this test was `npx tsx worker/video-worker.ts` on port 8091. No Render deploy was started.
