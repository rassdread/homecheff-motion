/**
 * Local location-transition whooshes.
 * Prefer the existing cinematic whoosh recording. Sine remains a fallback only.
 * These stay original Studio sounds and do not start a paid provider call.
 */

export function whooshFfmpegFilter(direction: "out" | "back"): string {
  if (direction === "back") {
    return "sine=frequency=620:duration=0.59,afade=t=in:st=0:d=0.04,afade=t=out:st=0.36:d=0.23,asetrate=44100*0.82,aresample=44100,volume=0.55";
  }
  return "sine=frequency=280:duration=0.85,afade=t=in:st=0:d=0.05,afade=t=out:st=0.55:d=0.28,asetrate=44100*1.55,aresample=44100,volume=0.58";
}

export function whooshDurationSeconds(): number {
  return 0.55;
}

export function whooshSampleName(): string {
  return "whoosh.wav";
}

export function whooshSampleFilter(direction: "out" | "back"): string {
  if (direction === "back") {
    return "aresample=48000,asetrate=43000,aresample=48000,lowpass=f=2800,volume=1.12,afade=t=in:st=0:d=0.05,afade=t=out:st=1.65:d=0.45,aformat=sample_fmts=fltp:channel_layouts=stereo";
  }
  return "aresample=48000,highpass=f=140,volume=1.18,afade=t=in:st=0:d=0.04,afade=t=out:st=1.7:d=0.42,aformat=sample_fmts=fltp:channel_layouts=stereo";
}
