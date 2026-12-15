# Browser acceptance

The customer page is `/studio/creative`.

The automated file picker could not be driven. The production test attached a real PNG buffer to `fetchOpenAiImageEdits`, which logged `hasSourceImage: true`.

A normal browser session on the isolated database still needs the local server started with:

- `DATABASE_URL` pointing at `127.0.0.1:5432/homecheff_phase4d1`
- `HC_LOCAL_CREATIVE_FIXTURE=1`
- `CENTRAL_STUDIO_TECHNICAL_READY=1`
- `VIDEO_WORKER_BASE_URL=http://127.0.0.1:8091`
- `VIDEO_WORKER_SECRET` matching the local worker

`POST /api/studio/creative-production` with `stage: "local-session"` creates that session only when the fixture flag is on. It returns 404 otherwise.

The worker that mixed the verified file was already listening on port 8091. Playback after the test is the authenticated media route `/api/studio/creative-production/media?projectId=...&version=1`.
