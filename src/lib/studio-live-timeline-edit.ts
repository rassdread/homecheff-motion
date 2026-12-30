import { sameLiveShotPicture } from "@/lib/studio-live-shot-reuse";
import { shotSpeechTurns } from "@/lib/studio-live-speech-turns";
import { musicRightsFor } from "@/lib/studio-music-rights";
import { defaultAudioLayers } from "@/lib/studio-audio-layers";
import type { LiveProductionState } from "@/server/studio/live-montage-job";

type TimelineEdit =
  | { kind: "music"; change: "zachter" | "harder" | "weg" }
  | { kind: "sfx"; scene: number }
  | { kind: "voice" | "replace"; scene: number; source: number }
  | { kind: "trim"; scene: number; seconds: number }
  | { kind: "move"; scene: number; before: number }
  | { kind: "end"; seconds: number }
  | { kind: "remount" };

export function parseLiveTimelineEdit(instruction: string): TimelineEdit | null {
  const text = instruction.trim().toLocaleLowerCase("nl").replace(/[.!]$/, "");
  const music = /^(?:maak|zet) (?:de )?(?:achtergrond)?muziek (?:iets )?(zachter|harder)$/.exec(text);
  if (music) return { kind: "music", change: music[1] === "harder" ? "harder" : "zachter" };
  if (/^verwijder (?:de )?(?:achtergrond)?muziek$/.test(text)) return { kind: "music", change: "weg" };
  const sfx = /^verwijder (?:de )?geluidseffecten (?:uit|van|in) sc[eè]ne ([1-9]\d?)$/.exec(text);
  if (sfx) return { kind: "sfx", scene: Number(sfx[1]) };
  const voice = /^hergebruik (?:de )?stemopname (?:van|uit) sc[eè]ne ([1-9]\d?) in sc[eè]ne ([1-9]\d?)$/.exec(text);
  if (voice) return { kind: "voice", source: Number(voice[1]), scene: Number(voice[2]) };
  const replace = /^vervang (?:alleen )?sc[eè]ne ([1-9]\d?) door (?:(?:de )?bestaande )?sc[eè]ne ([1-9]\d?)$/.exec(text);
  if (replace) return { kind: "replace", scene: Number(replace[1]), source: Number(replace[2]) };
  const trim = /^kort sc[eè]ne ([1-9]\d?) in tot ([1-9]\d?(?:[,.]\d{1,2})?) seconden?$/.exec(text);
  if (trim) return { kind: "trim", scene: Number(trim[1]), seconds: Number(trim[2]!.replace(",", ".")) };
  const move = /^verplaats sc[eè]ne ([1-9]\d?) v[oó][oó]r sc[eè]ne ([1-9]\d?)$/.exec(text);
  if (move) return { kind: "move", scene: Number(move[1]), before: Number(move[2]) };
  const end = /^laat (?:de )?eindkaart ([2-6]) seconden? staan$/.exec(text);
  if (end) return { kind: "end", seconds: Number(end[1]) };
  if (/^monteer (?:deze|de) (?:productie|film) opnieuw$/.test(text)) return { kind: "remount" };
  return null;
}

export function liveTimelineEditSummary(edit: TimelineEdit): string {
  switch (edit.kind) {
    case "music": return `Ik ${edit.change === "weg" ? "verwijder de achtergrondmuziek" : `zet de bestaande achtergrondmuziek ${edit.change}`}. Beeld, spraak en effecten blijven.`;
    case "sfx": return `Ik verwijder alleen de effecten uit scène ${edit.scene}.`;
    case "voice": return `Ik hergebruik de passende opname uit scène ${edit.source} in scène ${edit.scene}. De tekst blijft gelijk.`;
    case "replace": return `Ik vervang alleen het beeld van scène ${edit.scene} door het bestaande beeld uit scène ${edit.source}.`;
    case "trim": return `Ik kort alleen scène ${edit.scene} in. Er wordt geen dialoog afgeknipt.`;
    case "move": return `Ik plaats scène ${edit.scene} vóór scène ${edit.before}. Stemmen, effecten en ondertiteling volgen hun scène.`;
    case "end": return `Ik pas alleen de weergaveduur van de bestaande eindkaart aan naar ${edit.seconds} seconden.`;
    case "remount": return "Ik monteer de bestaande tijdlijn opnieuw met dezelfde beeld- en audiobronnen.";
  }
}

type TimelineResult = { ok: true; state: LiveProductionState; changed: boolean } | { ok: false; reason: string };
const reject = (reason: string): TimelineResult => ({ ok: false, reason });

export function planLiveTimelineEdit(source: LiveProductionState, edit: TimelineEdit): TimelineResult {
  if ("affiliateRevision" in source || "recovery" in source || source.captionOnlyRevision ||
      /affiliatefilm|alles uit eigen tuin|onder de lampen|dennenboom|episode 3|aflevering 3/i.test(source.title) ||
      source.shots.some((shot) => shot.id.includes("final-pose") || shot.speaker === "Emma")) {
    return reject("Deze productie heeft een eigen eindmontage of tekstlaag. Studio kan deze niet veilig reconstrueren uit de scèneplanning.");
  }
  if (!source.previewVersion || !source.brandedUrl || !["completed", "awaiting_final_approval"].includes(source.status) ||
      !source.shots.length || source.shots.some((shot) => !(shot.lipsyncUrl || shot.motionUrl) || (shotSpeechTurns(shot).length > 0 && !shot.speechUrl))) {
    return reject("Een complete tijdlijn met bestaand beeld en bestaande gesproken opnames is nodig. Er wordt niets besteld.");
  }
  const cues = source.sfxCues ?? source.audioLayers?.cues;
  if (!cues || cues.some((cue) => !cue.url && cue.family !== "footstep" && cue.family !== "whoosh")) {
    return reject("De opgeslagen effectlaag ontbreekt of is niet compleet. Studio maakt daarvoor geen nieuwe geluiden zonder akkoord.");
  }
  const state = structuredClone(source);
  state.sfxCues = [...cues];
  state.audioLayers = { ...(state.audioLayers ?? defaultAudioLayers()), cues: state.sfxCues };
  const success = (changed = true): TimelineResult => ({ ok: true, state, changed });
  if (edit.kind === "music") {
    if (!source.standaloneMusicUrl || source.musicIntent === "REMOVE_MUSIC") return reject("Er is geen bestaande achtergrondmuziek om aan te passen.");
    if (edit.change === "weg") {
      state.musicIntent = "REMOVE_MUSIC";
      state.standaloneMusicUrl = undefined;
      return success();
    }
    // Platform-only rights on a selected track do not authorize a new downloadable mix.
    if (source.music && !musicRightsFor(source.music.source).bakeIntoDownloadableMp4) {
      return reject("De geselecteerde muziek mag niet opnieuw in een downloadbare mix worden verwerkt.");
    }
    const current = state.audioLayers.standaloneMusicVolume;
    const next = Math.round(Math.max(0.06, Math.min(0.4, current * (edit.change === "zachter" ? 0.7 : 1.25))) * 1000) / 1000;
    state.audioLayers.standaloneMusicVolume = next;
    state.musicVolumeAdjusted = true;
    state.musicIntent = "KEEP_EXISTING_MUSIC";
    return success(next !== current);
  }
  if (source.standaloneMusicUrl && source.music && !musicRightsFor(source.music.source).bakeIntoDownloadableMp4) {
    return reject("Deze montage heeft muziek zonder bewezen recht op hergebruik in een nieuwe download.");
  }
  if (source.standaloneMusicUrl && state.musicIntent !== "REMOVE_MUSIC") state.musicIntent = "KEEP_EXISTING_MUSIC";
  if (edit.kind === "remount") return success();
  if (edit.kind === "end") {
    const last = state.shots.at(-1)!;
    if (!state.ownedMontage && !last.speech && !last.lipsync) return reject("De eindkaart is onderdeel van een bestaand beeldfragment; Studio kan de kaartduur niet afzonderlijk aanpassen.");
    const changed = (state.localEndCardSeconds ?? 3) !== edit.seconds;
    state.localEndCardSeconds = edit.seconds;
    return success(changed);
  }
  const shot = state.shots[edit.scene - 1];
  if (!shot) return reject("De opgegeven scène bestaat niet in deze versie.");
  if (edit.kind === "sfx") {
    const next = cues.filter((cue) => cue.shotId !== shot.id);
    state.sfxCues = next;
    if (state.audioLayers) {
      state.audioLayers.cues = next;
      if (!next.some((cue) => cue.id === state.audioLayers?.musicReturnAfterCueId)) state.audioLayers.musicReturnAfterCueId = null;
    }
    return success(next.length !== cues.length);
  }
  if (edit.kind === "trim") {
    const seconds = Math.round(edit.seconds * 24) / 24;
    if (seconds >= shot.seconds || shotSpeechTurns(shot).length || shot.speechUrl || shot.embeddedAudio || shot.lipsync ||
        (!state.ownedMontage && state.shots.at(-1) === shot) || shot.captionCues?.some((cue) => cue.end > seconds) ||
        cues.some((cue) => cue.shotId === shot.id && cue.offsetSeconds + cue.durationSeconds > seconds)) {
      return reject("Kies een kortere duur voor een scène zonder dialoog of afgesneden effect. De eindkaart blijft staan.");
    }
    shot.seconds = seconds;
    return success();
  }
  if (edit.kind === "move") {
    const before = state.shots[edit.before - 1];
    if (!before || (!state.ownedMontage && shot === state.shots.at(-1))) return reject("Kies een bestaande doelscène en laat de laatste scène staan.");
    if (before === shot || edit.before === edit.scene + 1) return success(false);
    state.shots.splice(edit.scene - 1, 1);
    state.shots.splice(state.shots.indexOf(before), 0, shot);
    return success();
  }
  const from = state.shots[edit.source - 1];
  if (!from) return reject("De gewenste bronscène bestaat niet in deze versie.");
  if (edit.kind === "voice") {
    const toTurns = shotSpeechTurns(shot);
    const fromTurns = shotSpeechTurns(from);
    if (!from.speechUrl || !from.voiceId || from.voiceId !== shot.voiceId || !shot.offScreen ||
        shot.lipsync || toTurns.length !== 1 || fromTurns.length !== 1 ||
        fromTurns[0]?.speaker !== toTurns[0]?.speaker || fromTurns[0]?.speech !== toTurns[0]?.speech ||
        !from.speechSeconds || from.speechSeconds > shot.seconds) {
      return reject("De stemopname moet passen bij dezelfde stem, spreker, tekst en duur van een scène zonder lipsync.");
    }
    const changed = shot.speechUrl !== from.speechUrl;
    shot.speechUrl = from.speechUrl;
    shot.speechSeconds = from.speechSeconds;
    return success(changed);
  }
  if (!from.motionUrl || from.plateApproved === false || from.endPlateApproved === false || from.lipsync || shot.lipsync ||
      from.embeddedAudio || shot.embeddedAudio || from.speechUrl || shot.speechUrl ||
      (state.ownedMontage && (!shot.continuityGroup || shot.continuityGroup !== from.continuityGroup ||
        Boolean(shot.captionCues?.length || from.captionCues?.length))) ||
      from.motionMode !== shot.motionMode || from.endPrompt !== shot.endPrompt ||
      JSON.stringify(from.endCharacters ?? []) !== JSON.stringify(shot.endCharacters ?? []) ||
      shotSpeechTurns(shot).length || shotSpeechTurns(from).length ||
      from.seconds < shot.seconds || !sameLiveShotPicture(shot, { ...from, prompt: shot.prompt }) ||
      cues.some((cue) => cue.shotId === shot.id)) {
    return reject("Het vervangende beeld moet passen bij dezelfde personages en locatie, lang genoeg zijn en geen bestaande dialoog of effecten verstoren.");
  }
  const changed = shot.motionUrl !== from.motionUrl;
  shot.motionUrl = from.motionUrl;
  return success(changed);
}
