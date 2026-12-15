# Persistence and recovery

Isolated database: `postgresql://127.0.0.1:5432/homecheff_phase4d1`.

The production Neon database was not used. `prisma db push` ran only against that local URL. No production migration was added. The local Growth stand-in uses two extra tables in that local database only, and it refuses any host that is not localhost.

Records written for the passing test:

- `User` role `user`
- `AnimationProject`
- `AnimationImage` for the source and the prepared plate
- `StudioGenerationJob` with a unique idempotency key
- `ProjectRenderVersion` status `completed`

A second process resumed a production that had stopped after the prepared image. The resume did not run the image edit again. Motion used the prepared PNG path. The follow-up project stores `sourceProjectId`.

A repeated idempotency key returns the same project and does not create a second job.

A failed voice step releases the unused voice hold. The released amount in that test was greater than zero.
