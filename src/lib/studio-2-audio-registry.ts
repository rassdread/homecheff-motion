/**
 * Traceable audio assets for customer mixes.
 * A mixed master with speech must never be reused as a clean effects stem.
 */

export type AudioKind =
  | "DIALOGUE"
  | "MUSIC"
  | "AMBIENCE"
  | "SOUND_EFFECTS"
  | "MIXED_AUDIO"
  | "MASTER_AUDIO";

export type RightsStatus = "verified" | "unverified" | "cc0" | "permission-limited";

export type AudioAssetRecord = {
  audioId: string;
  projectId: string;
  customerId: string;
  kind: AudioKind;
  sourceFiles: string[];
  sourceVersions: string[];
  spokenLineIds: string[];
  containsMusic: boolean;
  containsEffects: boolean;
  duration: number;
  sampleRate: number;
  timelineVersion: string;
  checksum: string;
  generationMethod: string;
  rightsStatus: RightsStatus;
};

export type MixPlan = {
  dialogue: AudioAssetRecord[];
  music: AudioAssetRecord[];
  ambience: AudioAssetRecord[];
  effects: AudioAssetRecord[];
  masters: AudioAssetRecord[];
};

const SPEECH_KINDS: AudioKind[] = ["DIALOGUE", "MIXED_AUDIO", "MASTER_AUDIO"];

export function assetContainsSpeech(asset: AudioAssetRecord): boolean {
  return asset.spokenLineIds.length > 0 || SPEECH_KINDS.includes(asset.kind);
}

export function canUseAsEffectsStem(asset: AudioAssetRecord): boolean {
  return asset.kind === "SOUND_EFFECTS" && asset.spokenLineIds.length === 0 && !asset.containsMusic;
}

export function canUseAsMusicStem(asset: AudioAssetRecord): boolean {
  return asset.kind === "MUSIC" && asset.spokenLineIds.length === 0;
}

export function canUseAsAmbienceStem(asset: AudioAssetRecord): boolean {
  return asset.kind === "AMBIENCE" && asset.spokenLineIds.length === 0 && !asset.containsMusic;
}

export function registerMixSources(plan: MixPlan): {
  ok: boolean;
  reasons: string[];
} {
  const reasons: string[] = [];
  for (const asset of plan.effects) {
    if (!canUseAsEffectsStem(asset)) reasons.push(`contaminated-effects:${asset.audioId}`);
  }
  for (const asset of plan.music) {
    if (!canUseAsMusicStem(asset)) reasons.push(`contaminated-music:${asset.audioId}`);
  }
  for (const asset of plan.ambience) {
    if (!canUseAsAmbienceStem(asset)) reasons.push(`contaminated-ambience:${asset.audioId}`);
  }
  const activeMasters = plan.masters.filter((asset) => asset.kind === "MASTER_AUDIO" || asset.kind === "MIXED_AUDIO");
  if (activeMasters.length > 0 && plan.dialogue.length > 0) {
    reasons.push("master-alongside-dialogue");
  }
  return { ok: reasons.length === 0, reasons };
}

export function isolateCustomerAssets(assets: AudioAssetRecord[], customerId: string, projectId: string): AudioAssetRecord[] {
  return assets.filter((asset) => asset.customerId === customerId && asset.projectId === projectId);
}
