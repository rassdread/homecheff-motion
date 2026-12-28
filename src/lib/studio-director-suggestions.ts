/**
 * Chat-budget suggestions for the existing AI director.
 * No paid generation starts from a suggestion.
 */

import { officialVoiceIdForSpeaker } from "@/lib/studio-character-voice-binding";

export function improveCustomerPrompt(prompt: string): { improved: string; replyNl: string } {
  const source = prompt.trim();
  const improved = [
    source,
    "Houd personages, kleding, merkspelling en camerastandpunt consistent.",
    "Gebruik bestaande goedgekeurde referenties wanneer die er zijn.",
    "Start geen betaalde generatie zonder expliciete goedkeuring.",
  ].filter(Boolean).join(" ");
  return {
    improved,
    replyNl: `Verbeterde prompt: ${improved} Dit blijft binnen het chatbudget, 0 HC extra.`,
  };
}

export function suggestVoices(message: string): { voices: Array<{ speaker: string; voiceId: string }>; replyNl: string } {
  const speakers = ["cheff", "designer", "rasta", "sergio"].filter((speaker) =>
    message.toLocaleLowerCase("nl").includes(speaker) || /stem|voice/.test(message.toLocaleLowerCase("nl")),
  );
  const chosen = (speakers.length ? speakers : ["cheff", "designer"]).slice(0, 4);
  const voices = chosen
    .map((speaker) => {
      const voiceId = officialVoiceIdForSpeaker(speaker);
      return voiceId ? { speaker, voiceId } : null;
    })
    .filter((item): item is { speaker: string; voiceId: string } => Boolean(item));
  return {
    voices,
    replyNl: `Voorgestelde bestaande stemmen: ${voices.map((item) => `${item.speaker} (${item.voiceId})`).join(", ")}. Er start geen nieuwe stemgeneratie.`,
  };
}

export function suggestMusic(message: string, tracks: Array<{ id: string; title: string; category?: string | null }>): {
  tracks: Array<{ id: string; title: string }>;
  replyNl: string;
} {
  const text = message.toLocaleLowerCase("nl");
  const ranked = [...tracks].sort((a, b) => {
    const score = (track: { title: string; category?: string | null }) => {
      const hay = `${track.title} ${track.category ?? ""}`.toLocaleLowerCase("nl");
      return (text.includes("spannend") && /cinematic|drama|dark/.test(hay) ? 2 : 0)
        + (text.includes("vrolijk") && /happy|upbeat|fun/.test(hay) ? 2 : 0)
        + (hay.includes("home") ? 1 : 0);
    };
    return score(b) - score(a);
  });
  const picked = ranked.slice(0, 3).map((track) => ({ id: track.id, title: track.title }));
  return {
    tracks: picked,
    replyNl: picked.length
      ? `Toegestane muziek uit de bibliotheek: ${picked.map((track) => track.title).join(", ")}. Er start geen nieuwe muziekgeneratie.`
      : "De toegestane muziekbibliotheek is nu niet beschikbaar. Er start geen betaalde muziekgeneratie.",
  };
}
