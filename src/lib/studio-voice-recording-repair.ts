/**
 * Local measurement and a gentle repair for a voice-clone recording.
 * Linear gain, and a shorter dead start or end only. Speech pauses stay.
 * No noise removal and no claim that a flat-topped peak has been reconstructed.
 * Accent, stress, pace and dynamics are left alone.
 */

export const SILENCE_PEAK = 0.02;
export const WINDOW_SECONDS = 0.05;
export const HOT_PEAK = 0.98;
export const FLAT_DELTA = 0.002;
export const AUDIBLE_FLAT_SECONDS = 0.003;
export const NOTICE_DISTORTION_SECONDS = 0.05;
export const BLOCKING_DISTORTION_SECONDS = 0.5;
export const EXCESSIVE_EDGE_SECONDS = 1.5;
export const KEPT_EDGE_SECONDS = 0.35;
export const TARGET_PEAK = 10 ** (-1 / 20);
export const FADE_SECONDS = 0.01;
const QUIET_BOOST_PEAK = 0.18;
const MAX_BOOST = 10 ** (6 / 20);

export type SampleSpan = { startSample: number; endSample: number };

export type VoiceRecordingMeasurement = {
  peak: number;
  rms: number;
  samplesAtFullScale: number;
  clippedSamplePercent: number;
  flatSpans: SampleSpan[];
  distortionSeconds: number;
  audibleDistortion: boolean;
  hot: boolean;
  longestSilenceSeconds: number;
  silenceSpans: SampleSpan[];
};

export type VoiceRecordingRepair = {
  samples: Float32Array;
  sampleRate: number;
  gainDb: number;
  removedSilenceSeconds: number;
  priorFlatSeconds: number;
  reconstructed: false;
};

export function silenceSpans(samples: Float32Array, sampleRate: number): SampleSpan[] {
  const window = Math.max(1, Math.round(sampleRate * WINDOW_SECONDS));
  const spans: SampleSpan[] = [];
  let runStart: number | null = null;
  for (let start = 0; start < samples.length; start += window) {
    const end = Math.min(samples.length, start + window);
    let windowPeak = 0;
    for (let i = start; i < end; i += 1) {
      const value = Math.abs(samples[i] ?? 0);
      if (value > windowPeak) windowPeak = value;
    }
    if (windowPeak < SILENCE_PEAK) {
      if (runStart == null) runStart = start;
    } else if (runStart != null) {
      spans.push({ startSample: runStart, endSample: start });
      runStart = null;
    }
  }
  if (runStart != null) spans.push({ startSample: runStart, endSample: samples.length });
  return spans;
}

export function measureVoiceRecording(
  samples: Float32Array,
  sampleRate: number,
): VoiceRecordingMeasurement {
  const rate = sampleRate > 0 ? sampleRate : 1;
  let peak = 0;
  let sum = 0;
  let fullScale = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const value = Math.abs(samples[i] ?? 0);
    sum += value * value;
    if (value > peak) peak = value;
    if (value >= 0.999) fullScale += 1;
  }
  const flatSpans: SampleSpan[] = [];
  const audibleSamples = Math.max(1, Math.round(rate * AUDIBLE_FLAT_SECONDS));
  let i = 0;
  while (i < samples.length) {
    if (Math.abs(samples[i] ?? 0) < HOT_PEAK) {
      i += 1;
      continue;
    }
    let j = i + 1;
    while (
      j < samples.length &&
      Math.abs((samples[j] ?? 0) - (samples[j - 1] ?? 0)) < FLAT_DELTA &&
      Math.abs(samples[j] ?? 0) >= HOT_PEAK
    ) {
      j += 1;
    }
    if (j - i >= audibleSamples) flatSpans.push({ startSample: i, endSample: j });
    i = j;
  }
  const distortionSamples = flatSpans.reduce((total, span) => total + (span.endSample - span.startSample), 0);
  const distortionSeconds = distortionSamples / rate;
  const spans = silenceSpans(samples, rate);
  let longest = 0;
  for (const span of spans) {
    const seconds = (span.endSample - span.startSample) / rate;
    if (seconds > longest) longest = seconds;
  }
  return {
    peak,
    rms: samples.length > 0 ? Math.sqrt(sum / samples.length) : 0,
    samplesAtFullScale: fullScale,
    clippedSamplePercent: samples.length > 0 ? (100 * fullScale) / samples.length : 0,
    flatSpans,
    distortionSeconds,
  audibleDistortion: distortionSeconds >= NOTICE_DISTORTION_SECONDS,
  hot: peak >= HOT_PEAK && distortionSeconds < BLOCKING_DISTORTION_SECONDS,
    longestSilenceSeconds: longest,
    silenceSpans: spans,
  };
}

function keptRanges(length: number, sampleRate: number, spans: SampleSpan[]): Array<[number, number]> {
  const window = Math.max(1, Math.round(sampleRate * WINDOW_SECONDS));
  const excessive = EXCESSIVE_EDGE_SECONDS * sampleRate;
  const edge = Math.round(KEPT_EDGE_SECONDS * sampleRate);
  let start = 0;
  let end = length;
  for (const span of spans) {
    if (span.endSample - span.startSample <= excessive) continue;
    if (span.startSample === 0) start = Math.max(start, span.endSample - edge);
    if (span.endSample >= length - window) end = Math.min(end, span.startSample + edge);
  }
  if (end - start < Math.round(sampleRate)) return [[0, length]];
  return [[start, end]];
}

export function repairVoiceSamples(samples: Float32Array, sampleRate: number): VoiceRecordingRepair {
  const measured = measureVoiceRecording(samples, sampleRate);
  const ranges = keptRanges(samples.length, sampleRate, measured.silenceSpans);
  const fade = Math.round(sampleRate * FADE_SECONDS);
  let removed = samples.length;
  for (const [start, end] of ranges) removed -= end - start;
  const kept = Math.max(0, samples.length - removed);
  const output = new Float32Array(kept);
  let write = 0;
  ranges.forEach(([start, end], index) => {
    const count = end - start;
    const cutBefore = index > 0 && start !== ranges[index - 1]?.[1];
    const cutAfter = index < ranges.length - 1 && end !== ranges[index + 1]?.[0];
    const fadeIn = cutBefore ? Math.min(fade, Math.floor(count / 2)) : 0;
    const fadeOut = cutAfter ? Math.min(fade, Math.floor(count / 2)) : 0;
    for (let i = 0; i < count; i += 1) {
      let gain = 1;
      if (i < fadeIn) gain = i / fadeIn;
      else if (i >= count - fadeOut) gain = (count - i) / fadeOut;
      output[write + i] = (samples[start + i] ?? 0) * gain;
    }
    write += count;
  });
  let peak = 0;
  for (let i = 0; i < output.length; i += 1) {
    const value = Math.abs(output[i] ?? 0);
    if (value > peak) peak = value;
  }
  let gain = 1;
  if (peak > TARGET_PEAK) gain = TARGET_PEAK / peak;
  else if (peak >= 0.08 && peak < QUIET_BOOST_PEAK) gain = Math.min(TARGET_PEAK / peak, MAX_BOOST);
  if (gain !== 1) {
    for (let i = 0; i < output.length; i += 1) output[i] = (output[i] ?? 0) * gain;
  }
  return {
    samples: output,
    sampleRate,
    gainDb: 20 * Math.log10(gain || 1),
    removedSilenceSeconds: sampleRate > 0 ? removed / sampleRate : 0,
    priorFlatSeconds: measured.distortionSeconds,
    reconstructed: false,
  };
}

export function encodeWavPcm16(samples: Float32Array, sampleRate: number): Uint8Array {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(bytes.buffer);
  const writeText = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) bytes[offset + i] = text.charCodeAt(i);
  };
  writeText(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  writeText(8, "WAVE");
  writeText(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeText(36, "data");
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i] ?? 0));
    view.setInt16(44 + i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  }
  return bytes;
}
