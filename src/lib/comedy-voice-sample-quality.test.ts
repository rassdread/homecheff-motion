import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { analyzeVoiceSamples } from "@/lib/comedy-voice-sample-quality";
import { repairVoiceSamples, TARGET_PEAK } from "@/lib/studio-voice-recording-repair";

function tone(seconds: number, sampleRate: number, amplitude: number): Float32Array {
  const samples = new Float32Array(Math.round(seconds * sampleRate));
  for (let i = 0; i < samples.length; i += 1) {
    samples[i] = Math.sin((i / sampleRate) * Math.PI * 2 * 180) * amplitude;
  }
  return samples;
}

describe("comedy voice sample quality", () => {
  it("accepts a clean two-minute tone inside the band", () => {
    const report = analyzeVoiceSamples(tone(90, 8000, 0.2), 8000);
    assert.equal(report.clipped, false);
    assert.equal(report.tooQuiet, false);
    assert.equal(report.longSilence, false);
    assert.equal(report.ready, true);
  });

  it("treats a full-scale sine as hot, and a very short take as not ready", () => {
    const sampleRate = 8000;
    const loud = tone(2, sampleRate, 1);
    const gap = new Float32Array(Math.round(2 * sampleRate));
    const joined = new Float32Array(loud.length + gap.length);
    joined.set(loud, 0);
    joined.set(gap, loud.length);
    const report = analyzeVoiceSamples(joined, sampleRate);
    assert.equal(report.hot, true);
    assert.equal(report.clipped, false);
    assert.equal(report.longSilence, true);
    assert.equal(report.ready, false);
  });

  it("keeps a natural pause inside a long take", () => {
    const sampleRate = 8000;
    const left = tone(40, sampleRate, 0.2);
    const gap = new Float32Array(Math.round(2.4 * sampleRate));
    const right = tone(40, sampleRate, 0.2);
    const joined = new Float32Array(left.length + gap.length + right.length);
    joined.set(left, 0);
    joined.set(gap, left.length);
    joined.set(right, left.length + gap.length);
    const report = analyzeVoiceSamples(joined, sampleRate);
    assert.equal(report.longSilence, true);
    assert.equal(report.clipped, false);
    assert.equal(report.ready, true);
  });

  it("flags a sustained flat top and leaves a full-scale sine alone", () => {
    const sampleRate = 8000;
    const square = new Float32Array(Math.round(90 * sampleRate));
    for (let i = 0; i < square.length; i += 1) square[i] = i % 80 < 40 ? 1 : -1;
    const report = analyzeVoiceSamples(square, sampleRate);
    assert.equal(report.clipped, true);
    assert.equal(report.ready, false);
  });

  it("keeps a speech pause and lowers a hot peak without claiming restoration", () => {
    const sampleRate = 8000;
    const left = tone(1, sampleRate, 1.5);
    const gap = new Float32Array(Math.round(2 * sampleRate));
    const right = tone(1, sampleRate, 1.5);
    const joined = new Float32Array(left.length + gap.length + right.length);
    joined.set(left, 0);
    joined.set(gap, left.length);
    joined.set(right, left.length + gap.length);
    const repaired = repairVoiceSamples(joined, sampleRate);
    assert.equal(repaired.reconstructed, false);
    assert.equal(repaired.removedSilenceSeconds, 0);
    assert.ok(Math.abs(repaired.samples.length / sampleRate - 4) < 0.05);
    let peak = 0;
    for (const sample of repaired.samples) peak = Math.max(peak, Math.abs(sample));
    assert.ok(Math.abs(peak - TARGET_PEAK) < 0.02);
  });

  it("shortens only a long dead start", () => {
    const sampleRate = 8000;
    const lead = new Float32Array(Math.round(3 * sampleRate));
    const speech = tone(2, sampleRate, 0.4);
    const joined = new Float32Array(lead.length + speech.length);
    joined.set(speech, lead.length);
    const repaired = repairVoiceSamples(joined, sampleRate);
    assert.ok(repaired.removedSilenceSeconds > 2);
    assert.ok(repaired.samples.length / sampleRate < 2.5);
    assert.ok(repaired.samples.length / sampleRate > 2.2);
  });
});
