# Semantic input roles

Slots use the existing ideas of character, place, product, logo and voice. The names on a slot are `PRIMARY_CHARACTER`, `SECONDARY_CHARACTER`, `CLOTHING_REFERENCE`, `ENVIRONMENT_REFERENCE`, `PRODUCT_REFERENCE`, `LOGO_REFERENCE`, `VOICE_REFERENCE`, `MUSIC_REFERENCE` and `REFERENCE_ONLY`.

A draft stores the role with the asset id. Replacing the place does not drop the person. Restoring the draft keeps the prompt and the name.

A clothing reference does not replace the face. A product photo does not become the person. A derived plate lists its parents and `replacesIdentity` stays false.

Supporting people stay in the prompt. They do not receive the main identity reference, and they are not independently animated.
