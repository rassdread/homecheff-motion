import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isDirectlyPlayablePreviewUrl,
  isElevenLabsPreviewApiUrl,
} from "@/lib/studio-voice-preview-url";

describe("voice library preview urls", () => {
  it("plays a public storage preview and hides an authenticated API preview", () => {
    assert.equal(
      isDirectlyPlayablePreviewUrl(
        "https://storage.googleapis.com/eleven-public-prod/previews/qbcUCuBjo1M1zPB7flaB/preview.mp3"
      ),
      true
    );
    assert.equal(
      isDirectlyPlayablePreviewUrl(
        "https://api.us.elevenlabs.io/v1/voices/TT7tPlYlWLvcEiOfrtEK/previews/audio"
      ),
      false
    );
    assert.equal(
      isElevenLabsPreviewApiUrl(
        "https://api.us.elevenlabs.io/v1/voices/WXB8jmYWNnpxrdZI3RIy/previews/audio"
      ),
      true
    );
  });
});
