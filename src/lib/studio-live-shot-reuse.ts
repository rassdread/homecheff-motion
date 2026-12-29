import type { LiveShot } from "@/lib/studio-live-shot-plan";
import { shotSpeechTurns } from "@/lib/studio-live-speech-turns";
import type { LiveShotState } from "@/server/studio/live-montage-job";

const same = (left: unknown, right: unknown) => JSON.stringify(left ?? null) === JSON.stringify(right ?? null);

export function sameLiveShotPicture(a: LiveShot, b: LiveShot): boolean {
  return a.prompt === b.prompt && a.locationId === b.locationId
    && a.locationDescription === b.locationDescription && a.locationType === b.locationType && a.indoorOutdoor === b.indoorOutdoor
    && a.continuityGroup === b.continuityGroup && a.transitionType === b.transitionType && a.returnToLocationId === b.returnToLocationId
    && a.localPicture === b.localPicture && a.plateEdit === b.plateEdit && a.plateReuseFrom === b.plateReuseFrom
    && same(a.characters, b.characters) && same(a.characterReferenceIds, b.characterReferenceIds)
    && same(a.locationReferenceIds, b.locationReferenceIds) && same(a.productReferenceIds, b.productReferenceIds)
    && same(a.requiredEnvironmentElements, b.requiredEnvironmentElements)
    && same(a.forbiddenEnvironmentElements, b.forbiddenEnvironmentElements)
    && same(a.binding, b.binding);
}

export function reuseLiveShot(input: {
  proposed: LiveShot;
  prior?: LiveShotState;
  voiceMatches: boolean;
  allowCertifiedStartPlate?: boolean;
}): LiveShotState {
  const { proposed, prior, voiceMatches } = input;
  if (!prior || prior.id !== proposed.id) return proposed;
  const sameSpeech = voiceMatches && same(
    shotSpeechTurns(prior).map(({ speaker, speech }) => [speaker, speech]),
    shotSpeechTurns(proposed).map(({ speaker, speech }) => [speaker, speech]),
  );
  const samePicture = sameLiveShotPicture(prior, proposed);
  const approvedStart = prior.plateApproved !== false;
  const approvedEnd = prior.endPlateApproved !== false;
  const reusePlate = approvedStart && (samePicture || input.allowCertifiedStartPlate === true);
  const sameEnd = prior.endPrompt === proposed.endPrompt && same(prior.endCharacters, proposed.endCharacters);
  const reuseMotion = approvedStart && samePicture && sameEnd
    && prior.motionMode === proposed.motionMode && prior.seconds === proposed.seconds
    && prior.lipsync === proposed.lipsync && (proposed.motionMode !== "start_end" || approvedEnd);
  const reuseLip = reuseMotion && sameSpeech && prior.offScreen === proposed.offScreen;
  return {
    ...proposed,
    ...(reusePlate ? { plateUrl: prior.plateUrl, plateApproved: prior.plateApproved, plateNeutralized: prior.plateNeutralized } : {}),
    ...(samePicture && sameEnd && approvedEnd ? { endPlateUrl: prior.endPlateUrl, endPlateApproved: prior.endPlateApproved } : {}),
    ...(sameSpeech ? { speechUrl: prior.speechUrl, speechSeconds: prior.speechSeconds, voiceId: prior.voiceId,
      speechTurnUrls: prior.speechTurnUrls, speechTurnSeconds: prior.speechTurnSeconds, speechTurnVoiceIds: prior.speechTurnVoiceIds } : {}),
    ...(reuseMotion ? { motionUrl: prior.motionUrl } : {}),
    ...(reuseLip ? { lipsyncUrl: prior.lipsyncUrl, lipsyncTurnUrls: prior.lipsyncUrl ? prior.lipsyncTurnUrls : undefined } : {}),
  };
}
