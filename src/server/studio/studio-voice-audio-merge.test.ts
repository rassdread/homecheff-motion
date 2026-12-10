import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { concatVoiceSegmentBuffers } from "@/server/studio/studio-voice-audio-merge";

function id3Then(tagBody: Buffer, audio: Buffer): Buffer {
  const header = Buffer.alloc(10);
  header.write("ID3", 0, "latin1");
  header[3] = 3;
  const size = tagBody.length;
  header[6] = (size >> 21) & 0x7f;
  header[7] = (size >> 14) & 0x7f;
  header[8] = (size >> 7) & 0x7f;
  header[9] = size & 0x7f;
  return Buffer.concat([header, tagBody, audio]);
}

describe("voice segment concat", () => {
  it("joins mpeg segments and drops an ID3 tag from later parts", async () => {
    const first = Buffer.from("aaaa-audio");
    const secondAudio = Buffer.from("bbbb-audio");
    const merged = await concatVoiceSegmentBuffers(
      [first, id3Then(Buffer.from("META"), secondAudio)],
      "audio/mpeg"
    );
    assert.equal(merged.audioBuffer.toString(), "aaaa-audiobbbb-audio");
    assert.ok(merged.durationSeconds >= 0.5);
  });

  it("keeps a single segment unchanged", async () => {
    const only = Buffer.alloc(32000, 1);
    const merged = await concatVoiceSegmentBuffers([only], "audio/mpeg");
    assert.equal(merged.audioBuffer.length, only.length);
    assert.equal(merged.durationSeconds, 2);
  });
});
