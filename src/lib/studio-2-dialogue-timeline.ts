/**
 * A dialogue timeline keeps each speaker on the original plate.
 * A shorter lipsync result replaces only its own time window.
 */

export type DialogueTurn = {
  characterId: string;
  voiceProfileId: string | null;
  audioAssetId: string | null;
  start: number;
  end: number;
  speechSeconds: number;
  listenUntil: number | null;
  gaze: "left" | "right" | "camera";
  layer: string;
  lipsync: boolean;
  reuseMotion: boolean;
};

export function placeSpeechWindow(plateSeconds: number, speechSeconds: number, start: number): { start: number; end: number; replacesPlate: false } {
  const safeStart = Math.max(0, Math.min(start, plateSeconds));
  return {
    start: safeStart,
    end: Math.min(plateSeconds, safeStart + Math.max(0, speechSeconds)),
    replacesPlate: false,
  };
}

export function buildDialogueTimeline(input: {
  turns: Array<{ characterId: string; text: string; voiceProfileId?: string | null; audioAssetId?: string | null }>;
  plateSeconds: number;
}): DialogueTurn[] {
  let cursor = 0.4;
  return input.turns.map((turn, index) => {
    const speechSeconds = Math.max(1, Math.min(5, turn.text.trim().split(/\s+/).length * 0.35));
    const window = placeSpeechWindow(input.plateSeconds, speechSeconds, cursor);
    cursor = window.end;
    return {
      characterId: turn.characterId,
      voiceProfileId: turn.voiceProfileId ?? null,
      audioAssetId: turn.audioAssetId ?? null,
      start: window.start,
      end: window.end,
      speechSeconds,
      listenUntil: index === 0 ? null : window.start,
      gaze: index % 2 === 0 ? "left" : "right",
      layer: turn.characterId,
      lipsync: true,
      reuseMotion: true,
    };
  });
}
