/**
 * Sequential dialogue turns inside one shared picture.
 * Short lines stay in one scene. Each visible speaker still gets a separate voice and lipsync.
 */

export type LiveSpeechTurn = {
  speaker: string;
  speech: string;
  subtitle: string;
};

export type SpeechTurnWindow = {
  start: number;
  duration: number;
};

export function shotSpeechTurns(shot: {
  speaker?: string | null;
  speech?: string | null;
  subtitle?: string | null;
  speechTurns?: LiveSpeechTurn[] | null;
}): LiveSpeechTurn[] {
  if (shot.speechTurns?.length) return shot.speechTurns.filter((turn) => turn.speaker && turn.speech);
  if (shot.speaker && shot.speech) {
    return [{ speaker: shot.speaker, speech: shot.speech, subtitle: shot.subtitle || shot.speech }];
  }
  return [];
}

export function joinedSpeech(turns: LiveSpeechTurn[]): string {
  return turns.map((turn) => turn.speech).join(" ");
}

export function speechTurnWindows(turnSeconds: number[], shotSeconds: number): SpeechTurnWindow[] {
  const gap = 0.12;
  const padded = turnSeconds.map((seconds) => Math.max(0.35, seconds) + gap);
  const rawTotal = padded.reduce((sum, value) => sum + value, 0) || shotSeconds;
  const scale = rawTotal > shotSeconds ? shotSeconds / rawTotal : 1;
  let cursor = 0;
  return padded.map((value, index) => {
    const duration = index === padded.length - 1
      ? Math.max(0.35, shotSeconds - cursor)
      : Math.max(0.35, value * scale);
    const window = { start: cursor, duration };
    cursor += duration;
    return window;
  });
}

export function shotPictureReady(shot: {
  lipsync?: boolean;
  lipsyncUrl?: string | null;
  motionUrl?: string | null;
  localPicture?: boolean;
  plateUrl?: string | null;
}): boolean {
  if (shot.localPicture) return Boolean(shot.motionUrl);
  return Boolean(shot.lipsyncUrl || (!shot.lipsync && shot.motionUrl));
}
