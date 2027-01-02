import test from "node:test";
import assert from "node:assert/strict";
import { editorSpeechPlan, speechApproval } from "./editor-voice";
import { resolveElevenLabsVoiceId } from "@/lib/elevenlabs-voice";
import { EVA_DUTCH_VOICE } from "@/lib/studio-affiliate-film-budget";
import { HOMECHEFF_SERIES_OWNER_EMAILS } from "@/lib/studio-homecheff-brand-voice";

test("editor speech binds the locked HC price to the authorized voice, source, text, language and expiry", () => {
  const input = {speaker:"EVA",language:"en",script:"Your photo. Your dream. Become the star."};
  const owner = HOMECHEFF_SERIES_OWNER_EMAILS[1];
  assert.equal(editorSpeechPlan("other@example.invalid",input),null);
  assert.equal(editorSpeechPlan(owner,{...input,speaker:"library:untrusted"}),null);
  assert.equal(editorSpeechPlan(owner,{...input,script:"x".repeat(501)}),null);
  const plan=editorSpeechPlan(owner,input)!;
  assert.equal(resolveElevenLabsVoiceId(plan.voiceProfile), EVA_DUTCH_VOICE.voiceId);
  assert.equal(plan.request.model_id,"eleven_multilingual_v2");
  assert.equal(plan.request.language_code,"en");
  assert.equal(plan.request.text,input.script);
  assert.equal(plan.hc,8);
  const approval=speechApproval("fixture","owner","source",plan,123);
  for (const change of [{language:"nl"},{script:"Another message."}]) {
    const other=editorSpeechPlan(owner,{...input,...change})!;
    assert.notEqual(speechApproval("fixture","owner","source",other,123),approval);
  }
  assert.notEqual(speechApproval("fixture","owner","source",{...plan,hc:0},123),approval);
  assert.notEqual(speechApproval("fixture","owner","another",plan,123),approval);
  assert.notEqual(speechApproval("fixture","other","source",plan,123),approval);
  assert.notEqual(speechApproval("fixture","owner","source",plan,124),approval);
});
