/**
 * Studio V33 — merge per-speaker TTS buffers into one narration track.
 * Joins MPEG segments on the app server. Later parts drop a leading ID3 tag.
 */
export async function concatVoiceSegmentBuffers(
  buffers: Buffer[],
  contentType: string
): Promise<{ audioBuffer: Buffer; durationSeconds: number }> {
  if (buffers.length === 0) {
    throw new Error("No voice segments to merge.");
  }
  if (buffers.length > 1 && contentType.includes("wav")) {
    throw new Error("Voice segment concat supports mpeg audio.");
  }
  if (buffers.length === 1) {
    return { audioBuffer: buffers[0]!, durationSeconds: estimateDurationFromBuffer(buffers[0]!) };
  }

  const parts = buffers.map((buffer, index) =>
    index === 0 ? buffer : stripLeadingId3v2(buffer)
  );
  const audioBuffer = Buffer.concat(parts);
  const durationSeconds = buffers.reduce(
    (sum, buffer) => sum + estimateDurationFromBuffer(buffer),
    0
  );
  return { audioBuffer, durationSeconds: Math.max(0.5, durationSeconds) };
}

function stripLeadingId3v2(buffer: Buffer): Buffer {
  if (buffer.length < 10 || buffer.toString("latin1", 0, 3) !== "ID3") {
    return buffer;
  }
  const size =
    ((buffer[6]! & 0x7f) << 21) |
    ((buffer[7]! & 0x7f) << 14) |
    ((buffer[8]! & 0x7f) << 7) |
    (buffer[9]! & 0x7f);
  const offset = 10 + size;
  if (offset <= 0 || offset >= buffer.length) {
    return buffer;
  }
  return buffer.subarray(offset);
}

function estimateDurationFromBuffer(buffer: Buffer): number {
  if (buffer.length >= 44 && buffer.toString("ascii", 0, 4) === "RIFF") {
    const byteRate = buffer.readUInt32LE(28);
    if (byteRate > 0) {
      const dataSize = buffer.readUInt32LE(40);
      return Math.max(0.5, dataSize / byteRate);
    }
  }
  return Math.max(0.5, buffer.length / 16000);
}
