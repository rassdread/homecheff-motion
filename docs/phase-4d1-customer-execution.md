# Customer execution

`Ga verder` on a preset card opens `/studio/creative?preset=...`.

That page asks for a photograph, a name, and reusable atmosphere. `Bekijk prijs` calls `POST /api/studio/creative-production` with `stage: "quote"`. The server calculates HC. `Bevestig productie` sends `confirmed: true`.

An administrator account receives 403. A normal user is required.

Without `HC_LOCAL_CREATIVE_FIXTURE=1` the confirm route returns 409 and does not call a provider. With the flag, providers still do not receive a network request. The image edit adapter builds the form with the uploaded bytes, then returns a local PNG. Motion writes a local color video. Voice writes a local tone.

The image model comes from `resolveOpenAiImageEditModel`. In this environment that resolved to `gpt-image-1` because the primary text model does not accept an attached photograph.
