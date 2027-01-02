import { createHmac } from "node:crypto";
import { NextResponse } from "next/server";
import { buildVoiceRequest, resolveElevenLabsVoiceId, synthesizeElevenLabsSpeech } from "@/lib/elevenlabs-voice";
import { formatLibraryVoiceProfileRef } from "@/lib/studio-voice-profile-ref";
import { resolveLiveVoice } from "@/lib/studio-live-voice";
import { paidLiveGenerationAllowed } from "@/lib/studio-live-paid-gate";
import { quoteLockedSpeechCharge } from "@/lib/elevenlabs-audio-pricing";
import { activeActionHc } from "@/lib/studio-production-price-catalog";
import { isPrivateBlobConfigured } from "@/lib/vercel-blob-config";
import type { SessionUser } from "@/server/auth/session";
import { previewStudioCreditAuthorization } from "@/server/studio-account/studio-credit-authorization";
import { billProviderAction } from "@/server/studio-account/bill-provider-action";
import { createGenerationJob, runSynchronousGenerationJob } from "@/server/studio-generation/generation-orchestrator";
import { ingestCustomerMedia, readCustomerMediaEdit } from "./studio-2-media-store";

function voices(email: string) {
  const options = new Map<string,string>();
  for (const speaker of ["EVA","Emma","Cheff","Designer","Sergio"]) {
    try {
      const voice = resolveLiveVoice({speaker,ownerEmail:email});
      if (voice.modelId === "eleven_multilingual_v2") options.set(speaker,voice.voiceId);
    } catch { /* Restricted Studio voices are not selectable. */ }
  }
  if (!process.env.ELEVENLABS_VOICE_ID?.trim()) {
    options.set("Verteller",resolveElevenLabsVoiceId("warm_narrator"));
    options.set("Documentaire",resolveElevenLabsVoiceId("documentary"));
  }
  return options;
}

export function editorSpeechPlan(email:string, body:Record<string,unknown>) {
  const speaker = String(body.speaker);
  const id = voices(email).get(speaker);
  const lang = String(body.language);
  const script = typeof body.script === "string" ? body.script.trim() : "";
  if (!id || !["nl","en","fr","de","es"].includes(lang) || !script || script.length > 500) return null;
  const voiceProfile = formatLibraryVoiceProfileRef(id);
  const request = buildVoiceRequest({script,voiceLanguage:lang,voiceProfile:"warm_narrator",modelId:"eleven_multilingual_v2",narrationMode:"narration"});
  if (!request.text || request.text !== script) return null;
  const quote = quoteLockedSpeechCharge({characterCount:request.text.length,modelId:request.model_id,variants:1});
  if (!quote.chargeHc || quote.chargeHc !== activeActionHc("voice_generation")) return null;
  return {speaker,voiceProfile,request,hc:quote.chargeHc};
}

export function speechApproval(secret:string, ownerId:string, assetId:string, plan:NonNullable<ReturnType<typeof editorSpeechPlan>>, expires:number) {
  return createHmac("sha256",secret).update(JSON.stringify(["editor-voice",ownerId,assetId,plan,expires])).digest("hex");
}

export async function editorVoice(user:SessionUser, assetId:string, body:Record<string,unknown>) {
  const reject = (messageNl:string,status=422) => NextResponse.json({messageNl},{status});
  const secret = process.env.AUTH_SECRET;
  if (!secret || !process.env.ELEVENLABS_API_KEY?.trim() || !isPrivateBlobConfigured() || !paidLiveGenerationAllowed("speech",user.email))
    return reject("Nieuwe stemmen zijn hier niet beschikbaar.",403);
  const source = await readCustomerMediaEdit(user.id,assetId);
  if (!source?.mimeType.startsWith("video/")) return reject("Video niet beschikbaar.",404);
  if (body.op === "voice-options") return NextResponse.json({speakers:[...voices(user.email).keys()]});
  const plan = editorSpeechPlan(user.email,body);
  if (!plan) return reject("Controleer de stem en gebruik een kortere, onopgemaakte tekst.");
  const expires = body.op === "voice-quote" ? Date.now()+300000 : Number(body.expires);
  const token = speechApproval(secret,user.id,assetId,plan,expires);
  if (body.op !== "voice-quote" && (body.op !== "voice-order" || body.confirmed !== true || body.hc !== plan.hc ||
      !Number.isSafeInteger(expires) || expires <= Date.now() || body.token !== token))
    return reject("Vraag opnieuw de prijs op en bevestig.",409);
  const billing = {user,actionType:"voice_generation" as const};
  const preview = await previewStudioCreditAuthorization(billing);
  if (preview.meter !== "central_hc" || preview.requiredCredits !== plan.hc || !preview.allowed)
    return reject("Geen bevestigde HC-prijs of onvoldoende saldo.",403);
  if (body.op === "voice-quote") return NextResponse.json({hc:plan.hc,token,expires});
  const {job,kind} = await createGenerationJob({ownerId:user.id,capability:"VOICE_TTS",idempotencyKey:"edit-voice-"+token,
    creditCostOverride:plan.hc,inputSnapshot:{assetId,language:plan.request.language_code,speaker:plan.speaker}});
  if (kind !== "created") {
    if (job.status === "succeeded" && job.outputAssetId) return NextResponse.json({id:job.outputAssetId,reused:true});
    return reject("Opdracht al ontvangen. Controleer je opnamen.",409);
  }
  const run = await runSynchronousGenerationJob({job,executeBilled:async()=>{
    const billed = await billProviderAction({...billing,overrideCredits:plan.hc,confirmed:true,relatedJobId:job.id,
      storage:{kind:"none"},execute:async()=>{
        const audio = await synthesizeElevenLabsSpeech({request:plan.request,voiceProfile:plan.voiceProfile});
        const saved = await ingestCustomerMedia({ownerId:user.id,generatedVoiceJob:{id:job.id,hc:plan.hc},fileName:`${plan.speaker}-${plan.request.language_code}-${job.id}.mp3`,bytes:audio.audioBuffer});
        if (!saved.ok) throw new Error("VOICE_STORAGE_FAILED");
        return saved.asset.id;
      }});
    if ("blocked" in billed) return {ok:false as const,errorCode:"PROVIDER_REJECTED" as const};
    return {ok:true as const,result:billed.result,outputAssetId:billed.result,creditsCharged:billed.billing.captured ? billed.billing.estimatedCredits : 0};
  }});
  return run.ok ? NextResponse.json({id:run.job.outputAssetId}) : reject("Opname niet bevestigd. Controleer je bibliotheek.",409);
}
