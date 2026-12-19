import assert from "node:assert/strict";
import test from "node:test";
import { emptyDraft } from "@/lib/studio-2-customer-draft";
import { readCustomerIntent } from "@/lib/studio-2-customer-intent";
import { buildCustomerProposal } from "@/lib/studio-2-customer-proposal";
import { applySharedEdit, planLocalEdit, revisionIdempotencyKey } from "@/lib/studio-customer-edit";

const MEDIA = { separateAudio: true, bakedText: false, hasMusicStem: true, hasVoiceStem: true, hasPicture: true };

test("one chat line changes the subtitle, the music and the website together", () => {
  const line = "Verander de ondertiteling, zet de achtergrondmuziek iets zachter en voeg aan het einde mijn website toe.";
  const intent = readCustomerIntent(line, "nl");
  assert.equal(intent.workflow, "edit_video");
  assert.equal(intent.parts.includes("subtitles"), true);
  assert.equal(intent.parts.includes("music_level"), true);
  assert.equal(intent.parts.includes("website"), true);
  const proposal = buildCustomerProposal({ messages: [line], references: [], locale: "nl" });
  assert.match(proposal.summary, /ondertiteling/);
  assert.match(proposal.summary, /achtergrondmuziek/);
  assert.equal(proposal.costs.some((cost) => cost.action === "local_edit" && cost.hc === 0), true);
  assert.equal(proposal.providerCalls, 0);
  const draft = applySharedEdit({
    ...emptyDraft("project", "version", 1),
    subtitle: "GROWN, mon ami. Niet blowen!",
    spoken: "GROWN, mon ami. Niet blown!",
    baselineSpoken: "GROWN, mon ami. Niet blown!",
    baselineSubtitle: "GROWN, mon ami. Niet blown!",
    website: "homecheff.eu",
  }, line);
  assert.equal(draft.spoken, "GROWN, mon ami. Niet blown!");
  assert.equal(draft.subtitle, "GROWN, mon ami. Niet blowen!");
  assert.equal(draft.musicVolume < 1, true);
  const plan = planLocalEdit(draft, line, MEDIA);
  assert.equal(plan.executable, true);
  assert.equal(plan.spokenRequiresGeneration, false);
  assert.equal(plan.providerCalls, 0);
  assert.equal(plan.hcReserved, 0);
});

test("a later chat line changes the same text and leaves the music volume in place", () => {
  const first = applySharedEdit({
    ...emptyDraft("project", "version", 1),
    subtitle: "GROWN, mon ami. Niet blowen!",
    musicVolume: 0.7,
    lastTextTarget: "subtitle",
  }, "Maak die tekst ook wat groter en zet hem hoger.");
  assert.equal(first.subtitle, "GROWN, mon ami. Niet blowen!");
  assert.equal(first.textSize, 5);
  assert.equal(first.textY < 0.82, true);
  assert.equal(first.musicVolume, 0.7);
});

test("a music line does not wipe a manual subtitle", () => {
  const next = applySharedEdit({
    ...emptyDraft("project", "version", 1),
    subtitle: "GROWN, mon ami. Niet blowen!",
    musicVolume: 1,
  }, "Maak de muziek iets zachter.");
  assert.equal(next.subtitle, "GROWN, mon ami. Niet blowen!");
  assert.equal(next.musicVolume < 1, true);
});

test("a changed spoken line is prepared and not executed", () => {
  const draft = {
    ...emptyDraft("project", "version", 1),
    spoken: "Een andere zin",
    baselineSpoken: "GROWN, mon ami. Niet blown!",
    subtitle: "GROWN, mon ami. Niet blowen!",
  };
  const plan = planLocalEdit(draft, "Deze zin moet anders.", MEDIA);
  assert.equal(plan.spokenRequiresGeneration, true);
  assert.equal(plan.changes.some((change) => change.providerWork === "voice_and_lipsync" && change.hc === null), true);
});

test("mixed audio still exports the subtitle and the website", () => {
  const draft = {
    ...emptyDraft("project", "version", 1),
    subtitle: "GROWN, mon ami. Niet blowen!",
    baselineSubtitle: "GROWN, mon ami. Niet blown!",
    website: "homecheff.eu",
    musicVolume: 0.7,
  };
  const plan = planLocalEdit(draft, "Verander de ondertiteling en voeg mijn website toe. Zet de muziek zachter.", {
    ...MEDIA,
    separateAudio: false,
    hasMusicStem: false,
    bakedText: true,
  });
  assert.equal(plan.executable, true);
  assert.equal(plan.changes.some((change) => change.id === "music" && change.local === false), true);
  assert.equal(plan.changes.some((change) => change.id === "subtitle" && change.local === true), true);
});

test("mixed audio does not promise a separate music change", () => {
  const draft = { ...emptyDraft("project", "version", 1), musicVolume: 0.7 };
  const plan = planLocalEdit(draft, "Zet de achtergrondmuziek iets zachter.", {
    ...MEDIA,
    separateAudio: false,
    hasMusicStem: false,
  });
  assert.equal(plan.executable, false);
  assert.match(plan.blockedReason ?? "", /gemengde audiotrack|niet als aparte bron/);
});

test("the same edit keeps the same version key", () => {
  const input = {
    projectId: "p",
    versionId: "v",
    subtitle: "GROWN, mon ami. Niet blowen!",
    musicVolume: 0.7,
    website: "homecheff.eu",
    studioCredit: true,
    timecode: null,
    timecodeEnd: null,
    textSize: 4,
    textY: 0.82,
  };
  assert.equal(revisionIdempotencyKey(input), revisionIdempotencyKey(input));
  assert.notEqual(revisionIdempotencyKey(input), revisionIdempotencyKey({ ...input, studioCredit: false }));
});
