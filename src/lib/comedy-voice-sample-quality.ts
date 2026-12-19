/**
 * Local checks for a voice-clone recording.
 * Accent, stress, pace, emotion and natural pauses are not defects.
 * A hot peak is a warning. Only a long flat top, buried noise, near-silence,
 * or a length outside the provider's hard limits blocks the take.
 */

import {
  BLOCKING_DISTORTION_SECONDS,
  measureVoiceRecording,
  SILENCE_PEAK,
} from "@/lib/studio-voice-recording-repair";

export type VoiceSampleQuality = {
  durationSeconds: number;
  peak: number;
  rms: number;
  clipped: boolean;
  hot: boolean;
  clippedSamplePercent: number;
  distortionSeconds: number;
  tooQuiet: boolean;
  unusableLevel: boolean;
  longestSilenceSeconds: number;
  longSilence: boolean;
  noiseFloor: number | null;
  backgroundNoise: boolean;
  severeNoise: boolean;
  noiseMeasured: boolean;
  durationOutsideRecommendation: boolean;
  ready: boolean;
};

const LONG_SILENCE_SECONDS = 1.2;
const QUIET_PEAK = 0.08;
const UNUSABLE_PEAK = 0.02;
const NOISE_FLOOR = 0.01;
const SEVERE_NOISE_FLOOR = 0.08;
const HARD_MIN_SECONDS = 10;
const HARD_MAX_SECONDS = 300;
const WINDOW_SECONDS = 0.05;

export function analyzeVoiceSamples(
  samples: Float32Array,
  sampleRate: number,
  bounds?: { minSeconds?: number; maxSeconds?: number },
): VoiceSampleQuality {
  const minSeconds = bounds?.minSeconds ?? 60;
  const maxSeconds = bounds?.maxSeconds ?? 180;
  const durationSeconds = sampleRate > 0 ? samples.length / sampleRate : 0;
  const measured = measureVoiceRecording(samples, sampleRate);
  const window = Math.max(1, Math.round(sampleRate * WINDOW_SECONDS));
  const quiet: number[] = [];
  for (let start = 0; start < samples.length; start += window) {
    let windowPeak = 0;
    let sum = 0;
    let count = 0;
    const end = Math.min(samples.length, start + window);
    for (let i = start; i < end; i += 1) {
      const value = Math.abs(samples[i] ?? 0);
      sum += value * value;
      count += 1;
      if (value > windowPeak) windowPeak = value;
    }
    if (windowPeak < SILENCE_PEAK) quiet.push(Math.sqrt(sum / Math.max(1, count)));
  }
  quiet.sort((a, b) => a - b);
  const noiseFloor = quiet.length > 0 ? quiet[Math.floor(quiet.length / 2)] ?? 0 : null;
  const tooQuiet = measured.peak < QUIET_PEAK;
  const unusableLevel = measured.peak < UNUSABLE_PEAK;
  const longSilence = measured.longestSilenceSeconds > LONG_SILENCE_SECONDS;
  const backgroundNoise = noiseFloor != null && noiseFloor > NOISE_FLOOR;
  const severeNoise = noiseFloor != null && noiseFloor > SEVERE_NOISE_FLOOR;
  const durationOutsideRecommendation = durationSeconds < minSeconds || durationSeconds > maxSeconds;
  const hardDuration = durationSeconds < HARD_MIN_SECONDS || durationSeconds > HARD_MAX_SECONDS;
  const clipped = measured.distortionSeconds >= BLOCKING_DISTORTION_SECONDS;
  return {
    durationSeconds,
    peak: measured.peak,
    rms: measured.rms,
    clipped,
    hot: measured.hot,
    clippedSamplePercent: measured.clippedSamplePercent,
    distortionSeconds: measured.distortionSeconds,
    tooQuiet,
    unusableLevel,
    longestSilenceSeconds: Math.round(measured.longestSilenceSeconds * 1000) / 1000,
    longSilence,
    noiseFloor,
    backgroundNoise,
    severeNoise,
    noiseMeasured: noiseFloor != null,
    durationOutsideRecommendation,
    ready: !clipped && !unusableLevel && !severeNoise && !hardDuration,
  };
}
