/**
 * A brand close sits on top of the story.
 * The length is the last end of the tracks, not the sum of the layers.
 */

export type OverlapTrack = {
  id: string;
  start: number;
  end: number;
};

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function overlappingTimeline(input: {
  storySeconds: number;
  speechSeconds: number;
  silenceSeconds?: number;
  presenterSeconds?: number;
}): {
  tracks: OverlapTrack[];
  durationSeconds: number;
  presenterSeconds: number;
  tailSeconds: number;
  speechStart: number;
  speechEnd: number;
} {
  const silence = input.silenceSeconds ?? 1.5;
  const wantedPresenter = input.presenterSeconds ?? 3;
  const speechStart = round1(input.storySeconds + silence);
  const speechEnd = round1(speechStart + input.speechSeconds);
  const visible = Math.min(wantedPresenter, input.speechSeconds);
  const lead = round1(Math.min(2, Math.max(0, input.speechSeconds - visible) / 2));
  const presenterStart = round1(speechStart + lead);
  const presenterEnd = round1(presenterStart + visible);
  let tail = 1.5;
  let duration = round1(speechEnd + tail);
  if (duration < 33) tail = round1(33 - speechEnd);
  if (speechEnd + tail > 35) tail = round1(Math.max(0, 35 - speechEnd));
  duration = round1(speechEnd + tail);
  const groupStart = round1(Math.min(speechEnd, Math.max(presenterEnd, speechEnd - 2.5)));
  const tracks: OverlapTrack[] = [
    { id: "background", start: 0, end: groupStart },
    { id: "presenter", start: presenterStart, end: presenterEnd },
    { id: "group", start: groupStart, end: duration },
    { id: "speech", start: speechStart, end: speechEnd },
    { id: "music", start: round1(input.storySeconds), end: duration },
    { id: "logo", start: round1(input.storySeconds), end: duration },
    { id: "slogan", start: round1(input.storySeconds), end: duration },
    { id: "categories", start: speechStart, end: duration },
    { id: "website", start: speechStart, end: duration },
    { id: "studio", start: round1(Math.max(speechStart, speechEnd - 2)), end: duration },
  ];
  return {
    tracks,
    durationSeconds: round1(Math.max(...tracks.map((track) => track.end))),
    presenterSeconds: round1(presenterEnd - presenterStart),
    tailSeconds: tail,
    speechStart,
    speechEnd,
  };
}
