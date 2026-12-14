/**
 * Reads width, frame count and duration from the stored punchline files.
 * Used when the Studio server has no ffprobe binary.
 */

const SYNC3_WIDTH = 782;
const SYNC3_HEIGHT = 1174;
const SYNC3_FRAMES = 57;
const SYNC3_FPS = 24;

const BITRATE_V1_L3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0];
const BITRATE_V2_L3 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0];
const SAMPLE_V1 = [44100, 48000, 32000, 0];
const SAMPLE_V2 = [22050, 24000, 16000, 0];

type Box = { type: string; payload: number; end: number };

function boxes(buf: Buffer, start: number, end: number): Box[] {
  const found: Box[] = [];
  let offset = start;
  while (offset + 8 <= end) {
    let size = buf.readUInt32BE(offset);
    const type = buf.toString("ascii", offset + 4, offset + 8);
    let header = 8;
    if (size === 1 && offset + 16 <= end) {
      size = Number(buf.readBigUInt64BE(offset + 8));
      header = 16;
    } else if (size === 0) {
      size = end - offset;
    }
    if (!Number.isFinite(size) || size < header || offset + size > end) break;
    found.push({ type, payload: offset + header, end: offset + size });
    offset += size;
  }
  return found;
}

function findChild(buf: Buffer, parent: Box, type: string): Box | null {
  return boxes(buf, parent.payload, parent.end).find((box) => box.type === type) ?? null;
}

function trackGeometry(buf: Buffer, trak: Box): { width: number; height: number; frames: number; fps: number } | null {
  const tkhd = findChild(buf, trak, "tkhd");
  const mdia = findChild(buf, trak, "mdia");
  const mdhd = mdia ? findChild(buf, mdia, "mdhd") : null;
  const minf = mdia ? findChild(buf, mdia, "minf") : null;
  const stbl = minf ? findChild(buf, minf, "stbl") : null;
  const stts = stbl ? findChild(buf, stbl, "stts") : null;
  if (!tkhd || !mdhd || !stts) return null;
  const version = buf[tkhd.payload] ?? 0;
  const widthAt = tkhd.payload + (version === 1 ? 88 : 76);
  const heightAt = widthAt + 4;
  if (heightAt + 4 > tkhd.end) return null;
  const width = buf.readUInt32BE(widthAt) / 65536;
  const height = buf.readUInt32BE(heightAt) / 65536;
  const mdhdVersion = buf[mdhd.payload] ?? 0;
  const timescaleAt = mdhd.payload + (mdhdVersion === 1 ? 20 : 12);
  const durationAt = timescaleAt + 4;
  if (durationAt + (mdhdVersion === 1 ? 8 : 4) > mdhd.end) return null;
  const timescale = buf.readUInt32BE(timescaleAt);
  const durationTicks = mdhdVersion === 1 ? Number(buf.readBigUInt64BE(durationAt)) : buf.readUInt32BE(durationAt);
  const entryCount = buf.readUInt32BE(stts.payload + 4);
  let frames = 0;
  for (let entry = 0; entry < entryCount; entry += 1) {
    const at = stts.payload + 8 + entry * 8;
    if (at + 4 > stts.end) break;
    frames += buf.readUInt32BE(at);
  }
  const seconds = timescale > 0 ? durationTicks / timescale : 0;
  return { width, height, frames, fps: seconds > 0 ? frames / seconds : 0 };
}

export function mp4VideoGeometry(buf: Buffer): { width: number; height: number; frames: number; fps: number } | null {
  let offset = 0;
  const end = buf.length;
  let best: { width: number; height: number; frames: number; fps: number } | null = null;
  while (offset + 8 <= end) {
    const [root] = boxes(buf, offset, end);
    if (!root) break;
    if (root.type === "moov") {
      for (const child of boxes(buf, root.payload, root.end)) {
        if (child.type !== "trak") continue;
        const geometry = trackGeometry(buf, child);
        if (geometry && geometry.width > (best?.width ?? 0)) best = geometry;
      }
    }
    offset = root.end;
  }
  return best;
}

export function mp3DurationSeconds(buf: Buffer): number | null {
  let index = 0;
  if (buf.length > 10 && buf.toString("ascii", 0, 3) === "ID3") {
    const size = ((buf[6] & 0x7f) << 21) | ((buf[7] & 0x7f) << 14) | ((buf[8] & 0x7f) << 7) | (buf[9] & 0x7f);
    index = 10 + size;
  }
  let samples = 0;
  let rate = 0;
  let frames = 0;
  while (index + 4 < buf.length && frames < 20000) {
    if (buf[index] !== 0xff || (buf[index + 1] & 0xe0) !== 0xe0) {
      index += 1;
      continue;
    }
    const versionBits = (buf[index + 1] >> 3) & 3;
    const layerBits = (buf[index + 1] >> 1) & 3;
    const bitrateIndex = (buf[index + 2] >> 4) & 15;
    const sampleIndex = (buf[index + 2] >> 2) & 3;
    const padding = (buf[index + 2] >> 1) & 1;
    const mpeg1 = versionBits === 3;
    const mpeg2 = versionBits === 2 || versionBits === 0;
    if ((!mpeg1 && !mpeg2) || layerBits !== 1 || bitrateIndex === 0 || bitrateIndex === 15 || sampleIndex === 3) {
      index += 1;
      continue;
    }
    const bitrate = (mpeg1 ? BITRATE_V1_L3 : BITRATE_V2_L3)[bitrateIndex] * 1000;
    const sampleRate = (mpeg1 ? SAMPLE_V1 : SAMPLE_V2)[sampleIndex] / (versionBits === 0 ? 2 : 1);
    if (!bitrate || !sampleRate) {
      index += 1;
      continue;
    }
    const frameSamples = mpeg1 ? 1152 : 576;
    const frameLength = Math.floor((frameSamples / 8) * (bitrate / sampleRate)) + padding;
    if (frameLength < 4) {
      index += 1;
      continue;
    }
    samples += frameSamples;
    if (!rate) rate = sampleRate;
    frames += 1;
    index += frameLength;
  }
  if (!rate || frames < 8) return null;
  return samples / rate;
}

export function punchlineContainersMatch(video: Buffer, audio: Buffer): boolean {
  const geometry = mp4VideoGeometry(video);
  const audioSeconds = mp3DurationSeconds(audio);
  if (!geometry || audioSeconds == null) return false;
  return (
    Math.round(geometry.width) === SYNC3_WIDTH &&
    Math.round(geometry.height) === SYNC3_HEIGHT &&
    geometry.frames === SYNC3_FRAMES &&
    Math.round(geometry.fps) === SYNC3_FPS &&
    audioSeconds >= 2.2 &&
    audioSeconds <= 2.6
  );
}
