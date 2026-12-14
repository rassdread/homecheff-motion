import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { faceBoxFromRgba, faceTrackInside, shiftFaceTrack, speakerSearch } from "@/server/lipsync/face-box";

describe("stylized face box", () => {
  it("keeps the jaw below the skin and stays inside the frame", () => {
    const width = 80;
    const height = 100;
    const channels = 4;
    const data = Buffer.alloc(width * height * channels);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const index = (y * width + x) * channels;
        data[index] = 20;
        data[index + 1] = 40;
        data[index + 2] = 180;
        data[index + 3] = 255;
      }
    }
    for (let y = 20; y <= 50; y += 1) {
      for (let x = 25; x <= 55; x += 1) {
        const index = (y * width + x) * channels;
        data[index] = 220;
        data[index + 1] = 180;
        data[index + 2] = 140;
      }
    }
    const box = faceBoxFromRgba(data, width, height, channels, speakerSearch(width, height, "solo"));
    assert.ok(box);
    assert.equal(faceTrackInside([box], width, height), true);
    assert.ok(box[3] > 50);
    assert.equal(shiftFaceTrack([box], [2, 2], width, height), null);
  });
});
