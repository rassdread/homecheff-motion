# Audio direction

Each preset records whether sound is part of the experience. Eleven presets name ambience, effects or an optional name. The others stay quiet in the simple plan so a paid sound job is not added automatically.

When the customer asks for sound, the complete plan can add one sfx action at 11 HC and, where a music mood is set, one music action at 22 HC. A spoken name is a separate voice line at 8 HC. The existing ElevenLabs, music and sfx modules are the ones a later execution would call. This phase does not call them.

Event timing is described against the action (“shutter when a photographer lifts the camera”, “cheer after the ball reaches the net”). No timestamp is stored as a measured fact.

Vidu start-end still sends `audio: false`. The sound plan is separate from that body. A provider negative-prompt field is still not sent.
