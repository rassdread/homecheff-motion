# Red carpet local run

The test `src/lib/phase-4d-red-carpet-execution.test.ts` does the customer steps in process:

1. Plan the portrait plus one name.
2. Bind and confirm the quote.
3. Build the image, motion, and voice requests.
4. Invoke `assembleOrchestratorExecutionFromHandoff`.
5. Write a local MP4 with FFmpeg.
6. Write a second version that only replaces the name mix.
7. Copy both files to the prototype fixtures folder.

Playable files:

- http://127.0.0.1:4173/fixtures/red-carpet-v1.mp4
- http://127.0.0.1:4173/fixtures/red-carpet-v2.mp4

The picture is a flat color and the sound is a tone. That proves the file is decodable. It is not a red carpet and not a generated person.

Local FFmpeg is 8.1.1. The production worker FFmpeg version was not measured in this run. Do not treat this file as proof of the Render binary.
