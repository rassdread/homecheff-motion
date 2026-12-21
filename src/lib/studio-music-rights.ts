/**
 * Platform-independent music source rights.
 * TikTok Commercial Music Library stays Direct Post only.
 */

export type MusicSourceKind =
  | "tiktok_cml"
  | "studio_library"
  | "own_upload"
  | "ai_generated"
  | "future_licensed";

export type MusicRights = {
  source: MusicSourceKind;
  commercialUse: boolean;
  adUse: boolean;
  allowedPlatforms: string[];
  downloadAllowed: boolean;
  editAllowed: boolean;
  analysis: {
    officialMetadata: boolean;
    previewPlayback: boolean;
    localAudioMeasurement: boolean;
    bpmFromProvider: boolean;
  };
  bakeIntoDownloadableMp4: boolean;
  notesNl: string;
  notesEn: string;
};

export function musicRightsFor(source: MusicSourceKind): MusicRights {
  if (source === "tiktok_cml") {
    return {
      source,
      commercialUse: true,
      adUse: true,
      allowedPlatforms: ["tiktok"],
      downloadAllowed: false,
      editAllowed: false,
      analysis: {
        officialMetadata: true,
        previewPlayback: true,
        localAudioMeasurement: false,
        bpmFromProvider: false,
      },
      bakeIntoDownloadableMp4: false,
      notesNl: "TikTok Commercial Music Library is vooraf vrijgegeven voor TikTok. Direct Post neemt alleen song_clip_id over als music_sound_id. Volume, startpunt en beat-sync worden door deze Content Posting-route niet meegestuurd.",
      notesEn: "TikTok Commercial Music Library is pre-cleared for TikTok. Direct Post only receives song_clip_id as music_sound_id. Volume, start point and beat-sync are not sent on this Content Posting route.",
    };
  }
  if (source === "studio_library") {
    return {
      source,
      commercialUse: true,
      adUse: true,
      allowedPlatforms: ["tiktok", "instagram", "facebook", "youtube", "studio"],
      downloadAllowed: true,
      editAllowed: true,
      analysis: {
        officialMetadata: true,
        previewPlayback: true,
        localAudioMeasurement: true,
        bpmFromProvider: false,
      },
      bakeIntoDownloadableMp4: true,
      notesNl: "Studio-bibliotheekmuziek mag in de montage, zolang de catalogusrechten dat toestaan.",
      notesEn: "Studio library music may be mixed when the catalog rights allow it.",
    };
  }
  if (source === "own_upload") {
    return {
      source,
      commercialUse: true,
      adUse: true,
      allowedPlatforms: ["tiktok", "instagram", "facebook", "youtube", "studio"],
      downloadAllowed: true,
      editAllowed: true,
      analysis: {
        officialMetadata: false,
        previewPlayback: true,
        localAudioMeasurement: true,
        bpmFromProvider: false,
      },
      bakeIntoDownloadableMp4: true,
      notesNl: "Eigen upload blijft van de klant. Studio meet alleen wat lokaal uit het bestand te lezen is.",
      notesEn: "An own upload stays with the customer. Studio only measures what the local file actually contains.",
    };
  }
  if (source === "ai_generated") {
    return {
      source,
      commercialUse: true,
      adUse: true,
      allowedPlatforms: ["tiktok", "instagram", "facebook", "youtube", "studio"],
      downloadAllowed: true,
      editAllowed: true,
      analysis: {
        officialMetadata: true,
        previewPlayback: true,
        localAudioMeasurement: true,
        bpmFromProvider: false,
      },
      bakeIntoDownloadableMp4: true,
      notesNl: "AI-muziek volgt de bestaande Studio-muziekgeneratie. Het huidige ElevenLabs-abonnement en de exacte klantrechten blijven UNVERIFIED tot het plan is uitgelezen.",
      notesEn: "AI music follows the existing Studio music generation. The current ElevenLabs plan and exact customer rights stay UNVERIFIED until the plan is read.",
    };
  }
  return {
    source: "future_licensed",
    commercialUse: false,
    adUse: false,
    allowedPlatforms: [],
    downloadAllowed: false,
    editAllowed: false,
    analysis: {
      officialMetadata: false,
      previewPlayback: false,
      localAudioMeasurement: false,
      bpmFromProvider: false,
    },
    bakeIntoDownloadableMp4: false,
    notesNl: "Toekomstige licentieproviders worden pas gebruikt als hun rechten bekend zijn.",
    notesEn: "Future license providers are used only after their rights are known.",
  };
}

export function musicNeedsAlternative(source: MusicSourceKind, platforms: string[]): boolean {
  const rights = musicRightsFor(source);
  return platforms.some((platform) => !rights.allowedPlatforms.includes(platform));
}

export function alternativeMusicAdvice(source: MusicSourceKind, platforms: string[], locale: "nl" | "en" = "nl"): string | null {
  if (!musicNeedsAlternative(source, platforms)) return null;
  return locale === "en"
    ? "This TikTok track may stay on TikTok. For Instagram, Facebook or YouTube, choose Studio library music, an own upload, or AI music. The picture edit can stay the same."
    : "Dit TikTok-nummer mag op TikTok blijven. Kies voor Instagram, Facebook of YouTube muziek uit de Studio-bibliotheek, een eigen upload of AI-muziek. De beeldmontage kan hetzelfde blijven.";
}
