import type { QcFinding } from "@/lib/studio-live-qc";

type ExportStream = { codec_type?: string; width?: number; height?: number; duration?: string; nb_read_frames?: string };
type ExportProbe = { streams?: ExportStream[]; format?: { duration?: string } };

export function verifyLiveExport(input: { probe: ExportProbe; expectedSeconds: number; expectedFrameCount?: number; peakDbTp?: number }): QcFinding[] {
  const { probe, expectedSeconds, peakDbTp } = input;
  const video = probe.streams?.find((stream) => stream.codec_type === "video");
  const audio = probe.streams?.find((stream) => stream.codec_type === "audio");
  const duration = Number(probe.format?.duration);
  const videoDuration = Number(video?.duration);
  const audioDuration = Number(audio?.duration);
  const durationOk = Number.isFinite(expectedSeconds) && expectedSeconds > 0
    && [duration, videoDuration, audioDuration].every((n) => Number.isFinite(n) && Math.abs(n - expectedSeconds) <= 0.125);
  const frames = Number(video?.nb_read_frames);
  const frameCountOk = input.expectedFrameCount == null
    ? Number.isFinite(frames) && frames > 0 && Math.abs(frames - Math.round(expectedSeconds * 24)) <= 2
    : frames === input.expectedFrameCount;
  const finding = (id: string, verdict: QcFinding["verdict"], note: string): QcFinding =>
    ({ id, stage: "final_export", verdict, note });
  return [
    finding("export-dimensions", video?.width === 1080 && video.height === 1920 ? "pass" : "fail", "De afspeelbare export moet 1080 × 1920 zijn."),
    finding("export-duration", durationOk ? "pass" : "fail", "Video- en audioduur moeten overeenkomen met de montagetijdlijn."),
    finding("export-frame-count", frameCountOk ? "pass" : "fail", "Het aantal videoframes moet overeenkomen met de tijdlijn op 24 fps."),
    finding("export-true-peak", peakDbTp === undefined || !Number.isFinite(peakDbTp) ? "not_run" : peakDbTp >= 0 ? "fail" : "pass",
      "De eindmix mag geen piek op of boven 0 dBTP hebben. Deze meting bewijst geen verstaanbaarheid."),
    finding("export-creative-review", "needs_human", "Beoordeel identiteit, dubbele personages, verstaanbaarheid, mondstanden en leesbaarheid op de uiteindelijke export."),
  ];
}

export function measuredExportPeak(stderr: string): number | undefined {
  const value = stderr.match(/\bPeak:\s*(-?(?:\d+(?:\.\d+)?|inf))\s*dBFS/i)?.[1];
  if (!value) return undefined;
  // A silent track is not clipping; other checks determine if silence is allowed.
  return value.toLowerCase() === "-inf" ? -120 : Number(value);
}
