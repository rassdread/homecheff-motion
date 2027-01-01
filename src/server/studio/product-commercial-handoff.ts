import { localQcProductionCost, PRODUCTION_INFRA_USD_PER_MINUTE, ORCHESTRATION_USD_PER_STEP } from "@/lib/studio-live-cost-ledger";
import { estimatedMusicUsd } from "@/lib/studio-fase511-music-quote";
import { LIVE_IMAGE_EDIT_MAX_USD, OPENAI_VISION_BASE_USD } from "@/lib/studio-cost-estimates";
import { VIDU_CREDIT_USD, VIDU_Q3_TURBO_1080_CREDITS_PER_SECOND } from "@/lib/studio-2-vidu-quote";
import { createHash } from "node:crypto";
import { privateChatPhoto } from "./chat-photo-motion-quote";
import { buildCustomerProposal, type ProposalReference } from "@/lib/studio-2-customer-proposal";
import { productPreview, commercialPackage, productMusic } from "@/lib/studio-product-commercial";
import { contributionMargin, INTRO_PLANS } from "@/lib/studio-intro-pricing-economics";
import type { LiveShot } from "@/lib/studio-live-shot-plan";
import { buildViduImageToVideoRequestBody } from "@/lib/vidu-image-to-video-request";
import { fitPlateToSourceRatio } from "./chat-preset-plate";

type Photo = Pick<Awaited<ReturnType<typeof privateChatPhoto>>, "sourceHash" | "image">;
type Load = (owner: string, id: string) => Promise<Photo>;
async function loadPhoto(owner: string, id: string) {
  const photo = await privateChatPhoto(owner, id);
  if (!("family" in photo.asset) || photo.asset.family !== "image" || photo.asset.id !== id) throw new Error("SOURCE_HANDOFF_UNAVAILABLE");
  return photo;
}

// One storyboard and final montage. Four plate jobs, four motion starts,
// at least four polls and two assembly steps. Additional polls are metered separately.
function productCost(music: boolean) {
  const editUsd = 4 * LIVE_IMAGE_EDIT_MAX_USD;
  const visionUsd = 4 * OPENAI_VISION_BASE_USD;
  const motionUsd = 24 * VIDU_CREDIT_USD * VIDU_Q3_TURBO_1080_CREDITS_PER_SECOND;
  const visualUsd = editUsd + visionUsd + motionUsd;
  const musicUsd = music ? estimatedMusicUsd(24) : 0;
  const localQcUsd = localQcProductionCost(4).usd;
  const montageUsd = (2 + 3) * PRODUCTION_INFRA_USD_PER_MINUTE;
  const orchestrationUsd = 14 * ORCHESTRATION_USD_PER_STEP;
  const totalUsd = Math.round((visualUsd + musicUsd + localQcUsd + montageUsd + orchestrationUsd) * 10000) / 10000;
  if (!Number.isFinite(totalUsd) || totalUsd <= 0) throw new Error("PRICE_REQUIRED");
  return { editUsd, visionUsd, motionUsd, visualUsd, musicUsd, voiceUsd: 0, localQcUsd, montageUsd, orchestrationUsd, totalUsd };
}

export function productPlan(owner: string, messages: string[], shots: LiveShot[]) {
  const music = productMusic(messages);
  const bindings = shots.map((s, i) => {
    if (s.id !== "bound-product-" + (i + 1) || s.seconds !== 6 || !s.productSourceHash ||
        s.productReferenceIds?.length !== 1 || !s.productReferenceIds[0] || !s.prompt ||
        s.characters.length || s.speech || s.speechTurns?.length || s.speaker || s.subtitle || s.lipsync ||
        s.localPicture || s.plateReuseFrom || s.motionMode !== "img2video" || !s.plateEdit ||
        s.locationId !== s.id || s.continuityGroup) throw new Error("SOURCE_HANDOFF_UNAVAILABLE");
    return [s.id, s.productReferenceIds[0], s.productSourceHash, s.seconds, s.prompt];
  });
  if (shots.length !== 4 || new Set(bindings.map(b => b[1])).size !== 4 ||
      new Set(bindings.map(b => b[2])).size !== 4) throw new Error("SOURCE_HANDOFF_UNAVAILABLE");
  // A resumed job may already have plates and motion URLs. Price the original order.
  const quote = commercialPackage(music);
  const cost = productCost(music);
  const studio = INTRO_PLANS.studio;
  const { marginPercent } = contributionMargin({
    grossEur: studio.yearlyEur, months: 12, hcGrant: studio.monthlyHc * 12,
    discount: studio.discount, storageGb: studio.storageGb, hcPerClip: quote.totalHc, cogsUsd: cost.totalUsd,
  });
  if (!(marginPercent >= 30)) throw new Error("PRICE_REQUIRED");
  const hash = "products-" + createHash("sha256").update(JSON.stringify([owner, messages, bindings, music, quote.lines, cost])).digest("hex");
  return { hash, quote, cost, shots, music, title: "Product commercial · 24s", catalogPriced: true, sfxCues: [] };
}

export async function quoteProducts(owner: string, messages: string[], references: ProposalReference[], en: boolean,
  load: Load = loadPhoto) {
  const preview = productPreview(buildCustomerProposal({ messages, references, locale: en ? "en" : "nl" }), messages, references, en);
  const requested = messages.join(" ").replace(/\b(?:geen|zonder|no|without)\s+(?:voice[ -]?over|lip[ -]?sync|dialoog|dialogue|personages?|characters?)\b/gi, "");
  if (!preview ||
      /\b(lip[ -]?sync|dialoog|dialogue|spreekt|voice[ -]?over|narrat(?:ion|or)|verteller|inspreken|ingesproken|eva|presentator|presenter|personages?|characters?|sfx|geluidseffecten|4k)\b/i.test(requested)) {
    throw new Error("SOURCE_HANDOFF_UNAVAILABLE");
  }
  const shots: LiveShot[] = [];
  for (const scene of preview.shots) {
    const id = "bound-" + scene.id;
    const imageId = scene.productImageId!;
    const { sourceHash } = await load(owner, imageId);
    shots.push({ id, seconds: scene.seconds, speaker: null, speech: null, subtitle: null, offScreen: false,
      characters: [], lipsync: false, locationId: id, productReferenceIds: [imageId], productSourceHash: sourceHash,
      plateEdit: true, motionMode: "img2video",
      prompt: scene.camera + ". " + scene.gaze + " Only the exact supplied product. Preserve real-world scale and proportions. No people, dialogue or added lettering." });
  }
  return productPlan(owner, messages, shots);
}

export async function productPlateReference(owner: string, shot: LiveShot, load: Load = loadPhoto) {
  const id = shot.productReferenceIds?.[0];
  if (!id || shot.productReferenceIds?.length !== 1) throw new Error("SOURCE_HANDOFF_UNAVAILABLE");
  const source = await load(owner, id);
  if (source.sourceHash !== shot.productSourceHash) throw new Error("MOTION_PHOTO_CHANGED");
  const bytes = await source.image.rotate().jpeg({ quality: 95 }).toBuffer();
  return { id, name: id, bytes, contentType: "image/jpeg" };
}

export async function productPlate(bytes: Buffer) {
  return fitPlateToSourceRatio(bytes, 9 / 16);
}

export function productMotionBody(shot: LiveShot, imageUrl: string) {
  if (!shot.productSourceHash || !imageUrl || shot.seconds !== 6) throw new Error("SOURCE_HANDOFF_UNAVAILABLE");
  return buildViduImageToVideoRequestBody({ imageUrl, prompt: shot.prompt, duration: shot.seconds });
}
