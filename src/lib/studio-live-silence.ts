/**
 * Unexpected silence detection for every customer mix.
 * Directed comic pauses stay allowed when they are marked on the timeline.
 */

export type SilenceWindow = {
  start: number;
  end: number;
  duration: number;
};

export type DirectedSilence = {
  start: number;
  end: number;
  reason: string;
};

export function parseSilenceDetect(log: string): SilenceWindow[] {
  const starts: number[] = [];
  const windows: SilenceWindow[] = [];
  for (const line of log.split(/\r?\n/)) {
    const start = /silence_start:\s*([0-9.]+)/.exec(line);
    if (start) starts.push(Number(start[1]));
    const end = /silence_end:\s*([0-9.]+)\s*\|\s*silence_duration:\s*([0-9.]+)/.exec(line);
    if (end) {
      const stop = Number(end[1]);
      const duration = Number(end[2]);
      const begin = starts.pop() ?? Math.max(0, stop - duration);
      windows.push({ start: begin, end: stop, duration });
    }
  }
  return windows;
}

export function unexpectedSilences(input: {
  windows: SilenceWindow[];
  directed?: DirectedSilence[];
  minDuration?: number;
  ignoreTailSeconds?: number;
  durationSeconds: number;
}): SilenceWindow[] {
  const minDuration = input.minDuration ?? 0.45;
  const tail = input.ignoreTailSeconds ?? 0.35;
  const directed = mergeDirectedSilences(input.directed ?? []);
  return input.windows.filter((window) => {
    if (window.duration < minDuration) return false;
    if (window.start >= input.durationSeconds - tail) return false;
    return !directed.some((pause) => window.start >= pause.start - 0.05 && window.end <= pause.end + 0.05);
  });
}

function mergeDirectedSilences(directed: DirectedSilence[]): DirectedSilence[] {
  const sorted = [...directed].sort((left, right) => left.start - right.start);
  const merged: DirectedSilence[] = [];
  for (const pause of sorted) {
    const last = merged.at(-1);
    if (last && pause.start <= last.end + 0.15) {
      last.end = Math.max(last.end, pause.end);
      continue;
    }
    merged.push({ ...pause });
  }
  return merged;
}

export function rmsSilenceWindows(samples: Array<{ time: number; rms: number }>, threshold = 0.008, minDuration = 0.45): SilenceWindow[] {
  const windows: SilenceWindow[] = [];
  let open: number | null = null;
  for (const sample of samples) {
    if (sample.rms < threshold) {
      if (open == null) open = sample.time;
      continue;
    }
    if (open != null) {
      const duration = sample.time - open;
      if (duration >= minDuration) windows.push({ start: open, end: sample.time, duration });
      open = null;
    }
  }
  if (open != null && samples.length) {
    const end = samples[samples.length - 1]?.time ?? open;
    const duration = end - open;
    if (duration >= minDuration) windows.push({ start: open, end, duration });
  }
  return windows;
}
