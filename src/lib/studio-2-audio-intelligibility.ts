/**
 * Loudness of the exported dialogue.
 * A quiet line is corrected from the existing recording. It does not order a new voice.
 */

export type DialogueLevel = { id: string; lufs: number };

export function dialogueIntelligibility(levels: DialogueLevel[], spreadDb = 6): {
  passed: boolean;
  quiet: string[];
  spread: number;
} {
  if (levels.length === 0) return { passed: true, quiet: [], spread: 0 };
  const sorted = [...levels].sort((a, b) => a.lufs - b.lufs);
  const median = sorted[Math.floor(sorted.length / 2)]?.lufs ?? 0;
  const quiet = levels.filter((level) => median - level.lufs > spreadDb).map((level) => level.id);
  const spread = (sorted[sorted.length - 1]?.lufs ?? 0) - (sorted[0]?.lufs ?? 0);
  return { passed: quiet.length === 0, quiet, spread: Math.round(spread * 10) / 10 };
}
