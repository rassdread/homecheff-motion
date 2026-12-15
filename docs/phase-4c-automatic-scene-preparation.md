# Automatic scene preparation

`planScenePreparation` chooses one of three routes. It does not call a provider.

- A usable plate goes straight to image-to-video. No extra still.
- A person plus a place, a shirt, or a body that is not ready becomes one derived plate, then image-to-video. That is one image generation at 12 HC.
- Missing input stays unsupported.

The original asset id remains the identity. Motion is given only the derived plate id. `reference2video` is not used. The account has not been tested with that endpoint, and the capability record still says it is not implemented.

A television photo has no automatic screen detection. `reviewTelevisionCrop` accepts a customer rectangle and keeps the role as environment. A tiny crop is refused. Pixels are not warped in this phase.
