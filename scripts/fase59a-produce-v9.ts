/**
 * Phase 5.9A preproduction for O DENNENBOOM.
 * Generates plates and the new Emma line within $2.00.
 * Does not start motion, lipsync, customer HC, deployment or publication.
 * Street View is never attached to a provider request.
 */

import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fetchOpenAiImageEdits, resolveLiveImageEditModel } from "../src/lib/openai-image-generation";
import { priceImageEditUsage } from "../src/lib/internal-reference-edit";
import { uploadPublicBlob } from "../src/lib/vercel-blob-config";
import { inspectPlateProduction } from "../src/server/studio/live-production-qc";
import { prisma } from "../src/lib/prisma";
import { readLiveProductionState, saveLiveProductionState, finishLiveMontage } from "../src/server/studio/live-montage-job";
import { HOMECHEFF_BRAND_VOICE } from "../src/lib/studio-homecheff-brand-voice";
import { EPISODE_3_V9_COMMERCIAL_VO } from "../src/lib/studio-episode-3-v9-concept";
import {
  episode3ExternalProcessingAllowedForProduction,
  episode3PublicationStillClosed,
  streetViewForbiddenInProviderPayload,
} from "../src/lib/studio-episode-3-demy-references";
import {
  FASE59_CONSERVATIVE_PLATE_USD,
  FASE59_CONSERVATIVE_VOICE_USD,
  fase59Allows,
  fase59SpentUsd,
  type Fase59LedgerRow,
} from "../src/lib/studio-fase59-budget";
import { episode3EventCues } from "../src/lib/studio-event-sfx";

const PROJECT_ID = "cmxuxj6n50001dhoi31whf53v";
const OWNER_ID = "cmsnergcy0000ih04f3fl6ljp";
const ROOT = path.join(process.cwd(), ".local-media", "v9", PROJECT_ID);
const SAFE = path.join(process.cwd(), ".local-media", "references", PROJECT_ID, "provider-safe");
const LEDGER = path.join(ROOT, "ledger.json");
const V8 = "https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxj6n50001dhoi31whf53v";

type ShotJob = {
  id: string;
  sourceUrl?: string;
  sourceFile?: string;
  extraFiles?: string[];
  extraUrls?: string[];
  prompt: string;
  reuseFrom?: string;
};

function loadEnvFile(file: string) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const index = trimmed.indexOf("=");
    const key = trimmed.slice(0, index).trim();
    let value = trimmed.slice(index + 1).trim();
    if ((value.startsWith("\"") && value.endsWith("\"")) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (!process.env[key]) process.env[key] = value;
  }
}

function clothingLock() {
  return [
    "Keep the established HomeCheff stylized 3D identity, faces, hair and body proportions.",
    "Sergio: dark-blue half-zip sweater, white shirt at the collar, dark jeans, neat white sneakers, no clothing logos.",
    "Rasta: dark-green knitted winter sweater, dark jeans, casual gray or brown sneakers, never white sneakers, recognizable dreadlocks, no hair accessories, no emblems, no olive jacket.",
    "DESIGNER: burgundy knitted winter sweater, dark neat trousers, elegant ankle boots, navy beret may stay. No apron, no palette, no brushes, no work tools.",
    "CHEFF: cream knitted winter sweater, dark trousers, plain white chef hat with no green mark, no logo and no emblem, no apron, no clothing text, powdered sugar around the mouth and on the sweater, full cheeks, bitten oliebol.",
    "Same decorated plant, same pot, exactly five hanging oliebollen. No cannabis word. No extra logos or captions.",
    "The first image is the shot to keep. Keep its camera, crop, location and which characters are in frame.",
    "The clothing reference only changes garments. Do not copy the group pose or add missing characters.",
  ].join(" ");
}

function jobs(): ShotJob[] {
  const lock = clothingLock();
  return [
    {
      id: "ep3-v9-group-outfit",
      sourceUrl: `${V8}/ep3-final-pose-plate.png`,
      prompt: `Edit this group plate into the definitive winter Christmas visit outfits. ${lock} Keep the festive living room, plant and paper bag. Vertical 9:16.`,
    },
    { id: "ep3-plant", sourceUrl: `${V8}/ep3-plant-plate.png`, extraFiles: ["group"], prompt: `Replace work clothes with the winter outfits from the clothing reference. ${lock} DESIGNER visits at Christmas. Vertical 9:16.` },
    { id: "ep3-oliebollen", sourceUrl: `${V8}/ep3-oliebollen-plate.png`, extraFiles: ["group"], prompt: `Keep this exact DESIGNER shot and camera. Only replace the work apron and tools with the burgundy winter sweater outfit. Do not add other characters. ${lock} Vertical 9:16.` },
    { id: "ep3-rasta", sourceUrl: `${V8}/ep3-rasta-plate.png`, extraFiles: ["group"], prompt: `Keep this exact Rasta shot. Change only the remaining wrong garments: Rasta wears casual gray sneakers, not white sneakers. Keep the dark-green winter sweater. ${lock} Vertical 9:16.` },
    { id: "ep3-count", sourceUrl: `${V8}/ep3-count-plate.png`, extraFiles: ["group"], prompt: `Replace DESIGNER work clothes with the burgundy winter sweater. ${lock} Keep exactly five hanging oliebollen. Vertical 9:16.` },
    { id: "ep3-rasta-twenty", sourceUrl: `${V8}/ep3-rasta-twenty-plate.png`, extraFiles: ["group"], prompt: `Keep this exact Rasta shot and camera. Only replace the jacket with the dark-green winter sweater and casual shoes. Do not add other characters. ${lock} Vertical 9:16.` },
    { id: "ep3-cheff", sourceUrl: `${V8}/ep3-cheff-plate.png`, extraFiles: ["group"], prompt: `Keep this exact CHEFF chewing shot and camera. Only replace the apron with the cream winter sweater. Keep chef hat with no logo, powdered sugar, bitten oliebol, full cheeks. Do not add other characters. ${lock} Vertical 9:16.` },
    { id: "ep3-sergio", sourceUrl: `${V8}/ep3-sergio-plate.png`, extraFiles: ["group"], prompt: `Keep this exact Sergio and CHEFF shot, the paper bag and the living room. Remove every green mark, leaf or logo from CHEFF's white chef hat. The hat stays plain white. ${lock} Vertical 9:16.` },
    { id: "ep3-cheff-bag", sourceUrl: `${V8}/ep3-cheff-bag-plate.png`, extraFiles: ["group"], prompt: `Replace remaining work clothes with winter outfits. CHEFF looks at the same paper bag. ${lock} Vertical 9:16.` },
    { id: "ep3-bag-closeup", sourceUrl: `${V8}/ep3-bag-closeup-plate.png`, extraFiles: ["group"], prompt: `Keep this exact close-up of the same full paper bag. Only change visible Sergio clothing to the dark-blue half-zip winter outfit. Do not widen to a group pose. ${lock} Vertical 9:16.` },
    { id: "ep3-final-pose", sourceUrl: `${V8}/ep3-final-pose-plate.png`, extraFiles: ["group"], prompt: `Final group pose in the same winter outfits as the clothing reference. ${lock} Vertical 9:16.` },
    {
      id: "ep3-flashback-stall",
      sourceFile: path.join(SAFE, "stall-20261029_164545.jpg"),
      extraFiles: ["sergio"],
      prompt: `Vertical 9:16 HomeCheff stylized 3D still. Keep this stall, Sergio and dusk lighting. Add the real neighboring shop Sweet & Salt clearly on the LEFT of the wooden stall, with its own storefront and readable Sweet & Salt sign. Do not write Sweet & Salt on the stall. Keep Praxis only as a distant landmark on the RIGHT background. Keep wooden facade, red trim, red-gold letters Oliebollen, warm lights, menu board, glass vitrine, counter and real products. Exactly one customer: Sergio, adult man, short dark curly hair, beard, dark-blue half-zip, white sneakers. Do not add Rasta, DESIGNER or CHEFF. No original customer. No living-room furniture. No Christmas plant. No miniature stall. No invented stall text.`,
    },
    {
      id: "ep3-flashback-product",
      sourceFile: path.join(SAFE, "stall-20261029_164554.jpg"),
      prompt: "Vertical 9:16 close-up of real fresh oliebollen in the glass vitrine of this same wooden stall. Warm lights, powdered sugar, human-size food. No people. No living room. No invented text.",
    },
    {
      id: "ep3-flashback-demy",
      sourceFile: path.join(SAFE, "stall-20261029_164550.jpg"),
      extraFiles: [path.join(SAFE, "demy-face.jpg")],
      prompt: "Vertical 9:16 HomeCheff stylized 3D character still. Convert the woman into the same animated series style as the HomeCheff mascots: simplified sculpted face, large expressive eyes, stylized hair, not a photograph, not photoreal pores or camera lighting on skin. Keep Demy's identity from the face reference only: dark brown hair in a tight bun, green-hazel eyes, fair skin, defined eyebrows. Ignore selfie background, plant and selfie clothing. Plain dark work top, no logo. She stands behind her own counter, smiling, silent, closed mouth. Keep the real wooden stall, menu and products at human scale. No blonde hair. No extra worker. No customer. No CHEFF.",
    },
    {
      id: "ep3-flashback-handover",
      sourceFile: path.join(SAFE, "stall-20261029_164606.jpg"),
      extraFiles: [path.join(SAFE, "demy-face.jpg"), "sergio"],
      prompt: `Vertical 9:16 HomeCheff stylized 3D still. Exactly two people. Demy from the face reference stands behind her counter: dark brown hair in a tight bun, green-hazel eyes, plain dark work top, no logo. She smiles with a closed mouth and hands Sergio a full paper bag of oliebollen. Sergio is the adult man from the identity reference, short dark curly hair, beard, dark-blue half-zip, white sneakers, knowing smile. Same paper bag. No Rasta. No DESIGNER. No CHEFF. No original customer. No talking. Keep the real stall. No Christmas plant.`,
    },
    {
      id: "ep3-flashback-leave",
      sourceFile: path.join(SAFE, "stall-20261029_164545.jpg"),
      extraFiles: ["sergio"],
      prompt: `Vertical 9:16 slightly wider outdoor HomeCheff still. Exactly one person: Sergio from the identity reference walks away with the same paper bag. Adult man, short dark curly hair, beard, dark-blue half-zip, white sneakers. Spatial layout must stay exact: a separate neighboring shop named Sweet & Salt stands on the LEFT of the wooden stall. The wooden oliebollen stall stays in the CENTER and keeps its own authentic red-gold Oliebollen lettering. Do not write Sweet & Salt on the stall. Praxis facade stays on the RIGHT background as a landmark only. No Rasta. No DESIGNER. No CHEFF. No Christmas plant. No original customer. No living room. No miniature stall. No invented stall text.`,
    },
  ];
}

function readLedger(): Fase59LedgerRow[] {
  if (!existsSync(LEDGER)) return [];
  return JSON.parse(readFileSync(LEDGER, "utf8")) as Fase59LedgerRow[];
}

function writeLedger(rows: Fase59LedgerRow[]) {
  writeFileSync(LEDGER, JSON.stringify(rows, null, 2));
}

async function download(url: string): Promise<Buffer> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`DOWNLOAD_${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

async function editPlate(job: ShotJob, groupPath: string | null): Promise<{ bytes: Buffer; measuredUsd: number | null }> {
  const attached = [
    job.sourceFile,
    ...(job.extraFiles ?? []).map((file) => file === "group" ? groupPath : file === "sergio" ? path.join(ROOT, "ep3-sergio.png") : file),
  ].filter((file): file is string => Boolean(file));
  if (streetViewForbiddenInProviderPayload(attached) || attached.some((file) => file.includes("praxis-location-overview"))) {
    throw new Error("STREET_VIEW_BLOCKED");
  }
  const sourceBytes = job.sourceFile ? readFileSync(job.sourceFile) : await download(job.sourceUrl!);
  const extras: Array<{ buffer: Buffer; contentType: string; filename: string; role: "reference" }> = [];
  for (const file of job.extraFiles ?? []) {
    const resolved = file === "group" ? groupPath : file === "sergio" ? path.join(ROOT, "ep3-sergio.png") : file;
    if (!resolved) continue;
    extras.push({ buffer: readFileSync(resolved), contentType: resolved.endsWith(".png") ? "image/png" : "image/jpeg", filename: path.basename(resolved), role: "reference" });
  }
  for (const url of job.extraUrls ?? []) {
    extras.push({ buffer: await download(url), contentType: "image/png", filename: "identity.png", role: "reference" });
  }
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) throw new Error("OPENAI_API_KEY");
  const response = await fetchOpenAiImageEdits({
    apiKey,
    forceLiveProvider: true,
    edit: {
      model: resolveLiveImageEditModel(),
      prompt: job.prompt,
      size: "1024x1536",
      quality: "medium",
      imageBuffer: sourceBytes,
      imageContentType: job.sourceFile?.endsWith(".png") ? "image/png" : job.sourceFile ? "image/jpeg" : "image/png",
      additionalImages: extras.slice(0, 3),
    },
    logContext: { helperPath: "fase59aProduceV9", route: "local-script" },
  });
  const json = await response.json() as { data?: Array<{ b64_json?: string }>; usage?: unknown; error?: { message?: string } };
  const b64 = json.data?.[0]?.b64_json;
  if (!response.ok || !b64) throw new Error(json.error?.message || `IMAGE_${response.status}`);
  return { bytes: Buffer.from(b64, "base64"), measuredUsd: priceImageEditUsage(json.usage)?.usd ?? null };
}

async function produceShots(mode: string) {
  mkdirSync(ROOT, { recursive: true });
  if (!episode3ExternalProcessingAllowedForProduction() || !episode3PublicationStillClosed()) {
    throw new Error("PERMISSION_GATE");
  }
  const ledger = readLedger();
  const selected = jobs().filter((job) => {
    if (mode === "group") return job.id === "ep3-v9-group-outfit";
    if (mode === "clothing") return job.id !== "ep3-v9-group-outfit" && !job.id.startsWith("ep3-flashback");
    if (mode === "flashback") return job.id.startsWith("ep3-flashback");
    if (mode.startsWith("repair:")) return job.id === mode.slice("repair:".length);
    return true;
  });
  const groupPath = path.join(ROOT, "ep3-v9-group-outfit.png");
  for (const job of selected) {
    const out = path.join(ROOT, `${job.id}.png`);
    if (existsSync(out) && !mode.startsWith("repair:")) {
      const meta = path.join(ROOT, `${job.id}.json`);
      const saved = existsSync(meta) ? JSON.parse(readFileSync(meta, "utf8")) as { fingerprint?: string; prompt?: string } : null;
      if (saved?.fingerprint && saved.prompt === job.prompt) {
        console.log(JSON.stringify({ skip: job.id, reason: "fingerprint_match" }));
        continue;
      }
      console.log(JSON.stringify({ skip: job.id, reason: "filename_alone_insufficient", action: "kept_existing_without_paid_regen" }));
      continue;
    }
    if (existsSync(out) && mode.startsWith("repair:")) {
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      const rejected = path.join(ROOT, `${job.id}.rejected-${stamp}.png`);
      writeFileSync(rejected, readFileSync(out));
      job.sourceFile = out;
      job.sourceUrl = undefined;
    }
    const lastMeasured = [...ledger].reverse().find((row) => row.measuredUsd != null)?.measuredUsd ?? FASE59_CONSERVATIVE_PLATE_USD;
    const nextUsd = Math.max(FASE59_CONSERVATIVE_PLATE_USD, Math.round(lastMeasured * 1.15 * 10000) / 10000);
    const gate = fase59Allows(ledger, nextUsd);
    if (!gate.allowed) {
      console.log(JSON.stringify({ stop: job.id, reason: gate.reason, remainingUsd: gate.remainingUsd }));
      break;
    }
    if (job.extraFiles?.includes("group") && !existsSync(groupPath)) throw new Error("GROUP_PLATE_REQUIRED");
    const result = await editPlate(job, existsSync(groupPath) ? groupPath : null);
    writeFileSync(out, result.bytes);
    const uploaded = await uploadPublicBlob({
      pathname: `studio/${OWNER_ID}/live/${PROJECT_ID}/v9-${job.id}-plate.png`,
      body: result.bytes,
      contentType: "image/png",
      addRandomSuffix: false,
      allowOverwrite: true,
      context: { uploadTarget: "live-production-plate", provider: "vercel_blob" },
    });
    const qc = await inspectPlateProduction({
      bytes: result.bytes,
      shotId: job.id,
      expectedHumans: job.id.includes("product") ? 0 : job.id.includes("group") || job.id.includes("final") ? 4 : job.id.includes("handover") ? 2 : 1,
      locationId: job.id.includes("flashback") ? "outdoor-stall" : "living-room",
      seriesScale: !job.id.includes("product"),
      expectedProductCount: job.id.includes("flashback") ? null : 5,
      silentCharacter: true,
      clothingStage: "plate",
    });
    ledger.push({
      purpose: "scene-plate",
      shotId: job.id,
      estimatedUsd: FASE59_CONSERVATIVE_PLATE_USD,
      measuredUsd: result.measuredUsd,
      actualUsd: null,
    });
    writeLedger(ledger);
    writeFileSync(path.join(ROOT, `${job.id}.json`), JSON.stringify({ url: uploaded.url, measuredUsd: result.measuredUsd, qc: qc.findings }, null, 2));
    console.log(JSON.stringify({ done: job.id, url: uploaded.url, measuredUsd: result.measuredUsd, spentUsd: fase59SpentUsd(ledger), fails: qc.findings.filter((finding) => finding.verdict === "fail").map((finding) => finding.id) }));
  }
}

async function produceVoice() {
  const ledger = readLedger();
  const out = path.join(ROOT, "emma-demy-commercial.mp3");
  if (existsSync(out)) return;
  const gate = fase59Allows(ledger, FASE59_CONSERVATIVE_VOICE_USD);
  if (!gate.allowed) throw new Error(gate.reason);
  const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
  if (!apiKey) throw new Error("ELEVENLABS_API_KEY");
  const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${HOMECHEFF_BRAND_VOICE.voiceId}`, {
    method: "POST",
    headers: { "xi-api-key": apiKey, "Content-Type": "application/json", Accept: "audio/mpeg" },
    body: JSON.stringify({
      text: EPISODE_3_V9_COMMERCIAL_VO,
      model_id: HOMECHEFF_BRAND_VOICE.modelId,
      language_code: HOMECHEFF_BRAND_VOICE.language,
      voice_settings: HOMECHEFF_BRAND_VOICE.settings,
    }),
  });
  if (!response.ok) throw new Error(`ELEVENLABS_${response.status}`);
  writeFileSync(out, Buffer.from(await response.arrayBuffer()));
  const uploaded = await uploadPublicBlob({
    pathname: `studio/${OWNER_ID}/live/${PROJECT_ID}/v9-emma-demy-commercial.mp3`,
    body: readFileSync(out),
    contentType: "audio/mpeg",
    addRandomSuffix: false,
    allowOverwrite: true,
    context: { uploadTarget: "live-production-speech", provider: "vercel_blob" },
  });
  ledger.push({ purpose: "commercial-voice", shotId: "ep3-commercial-closeup", estimatedUsd: FASE59_CONSERVATIVE_VOICE_USD, measuredUsd: null, actualUsd: null });
  writeLedger(ledger);
  writeFileSync(path.join(ROOT, "emma-demy-commercial.json"), JSON.stringify({ url: uploaded.url, text: EPISODE_3_V9_COMMERCIAL_VO }, null, 2));
  console.log(JSON.stringify({ voice: uploaded.url, spentUsd: fase59SpentUsd(ledger) }));
}

function plateUrl(id: string): string {
  const meta = path.join(ROOT, `${id}.json`);
  if (!existsSync(meta)) throw new Error(`PLATE_MISSING_${id}`);
  return (JSON.parse(readFileSync(meta, "utf8")) as { url: string }).url;
}

async function assemble() {
  const project = await prisma.animationProject.findFirst({ where: { id: PROJECT_ID, ownerId: OWNER_ID }, select: { studioHandoffJson: true } });
  const state = readLiveProductionState(project?.studioHandoffJson);
  if (!state) throw new Error("LIVE_STATE_MISSING");
  const byId = new Map(state.shots.map((shot) => [shot.id, shot]));
  const voice = JSON.parse(readFileSync(path.join(ROOT, "emma-demy-commercial.json"), "utf8")) as { url: string };
  const living = ["ep3-plant", "ep3-oliebollen", "ep3-rasta", "ep3-count", "ep3-rasta-twenty", "ep3-cheff", "ep3-sergio", "ep3-cheff-bag", "ep3-bag-closeup"];
  const shots = [
    ...living.map((id) => ({ ...byId.get(id)!, plateUrl: plateUrl(id) })),
    { id: "ep3-flashback-transition", seconds: 2, speaker: "Titel", speech: null, subtitle: "10 MINUTEN EERDER…", speechSeconds: 1.8, lipsync: false, offScreen: true, prompt: "Flashback title", characters: [], plateUrl: plateUrl("ep3-bag-closeup"), speechUrl: null },
    { id: "ep3-flashback-stall", seconds: 3, speaker: null, speech: null, subtitle: null, lipsync: false, offScreen: true, prompt: "Sergio at Demy stall", characters: ["Sergio"], plateUrl: plateUrl("ep3-flashback-stall"), speechUrl: null },
    { id: "ep3-flashback-product", seconds: 2, speaker: null, speech: null, subtitle: null, lipsync: false, offScreen: true, prompt: "Oliebollen close-up", characters: [], plateUrl: plateUrl("ep3-flashback-product"), speechUrl: null },
    { id: "ep3-flashback-demy", seconds: 2, speaker: null, speech: null, subtitle: null, lipsync: false, offScreen: true, prompt: "Demy behind counter", characters: ["Demy"], plateUrl: plateUrl("ep3-flashback-demy"), speechUrl: null },
    { id: "ep3-flashback-handover", seconds: 3, speaker: null, speech: null, subtitle: null, lipsync: false, offScreen: true, prompt: "Demy hands Sergio the bag", characters: ["Sergio", "Demy"], plateUrl: plateUrl("ep3-flashback-handover"), speechUrl: null },
    { id: "ep3-flashback-leave", seconds: 3, speaker: null, speech: null, subtitle: null, lipsync: false, offScreen: true, prompt: "Sergio walks away", characters: ["Sergio"], plateUrl: plateUrl("ep3-flashback-leave"), speechUrl: null },
    { id: "ep3-return-living-room", seconds: 2, speaker: null, speech: null, subtitle: null, lipsync: false, offScreen: true, prompt: "CHEFF looks at the bag", characters: ["CHEFF"], plateUrl: plateUrl("ep3-cheff-bag"), speechUrl: null },
    { ...byId.get("ep3-commercial-closeup")!, plateUrl: plateUrl("ep3-flashback-product"), speech: EPISODE_3_V9_COMMERCIAL_VO, subtitle: EPISODE_3_V9_COMMERCIAL_VO, speechUrl: voice.url, seconds: 6 },
    { ...byId.get("ep3-commercial-stall")!, plateUrl: plateUrl("ep3-flashback-demy"), speech: null, subtitle: null, speaker: null },
    { ...byId.get("ep3-commercial-fry")!, plateUrl: plateUrl("ep3-flashback-product"), speech: null, subtitle: null, speaker: null },
    { ...byId.get("ep3-commercial-pack")!, plateUrl: plateUrl("ep3-flashback-handover"), speech: null, subtitle: null, speaker: null },
    { ...byId.get("ep3-final-pose")!, plateUrl: plateUrl("ep3-final-pose") },
  ];
  const cues = episode3EventCues().map((cue) => {
    const previous = state.sfxCues?.find((item) => item.id === cue.id);
    if (cue.id === "ep3-whoosh-out") return { ...cue, ...(previous ?? {}), shotId: "ep3-flashback-transition" };
    if (cue.id === "ep3-whoosh-back") return { ...cue, ...(previous ?? {}), shotId: "ep3-return-living-room" };
    return { ...cue, url: previous?.url ?? cue.url };
  });
  cues.push({
    id: "ep3-rewind",
    kind: "scene_change",
    shotId: "ep3-flashback-transition",
    label: "Kort terugspoelgeluid",
    family: "whoosh",
    pitch: "high",
    afterSpeech: false,
    offsetSeconds: 0,
    durationSeconds: 0.45,
    volume: 0.4,
  });
  await saveLiveProductionState(PROJECT_ID, {
    ...state,
    shots,
    sfxCues: cues,
    previewVersion: 8,
    status: "generating",
  });
  const done = await finishLiveMontage({
    userId: OWNER_ID,
    projectId: PROJECT_ID,
    previewKind: "storyboard",
    force: true,
    forceNewVersion: true,
    versionNote: "Voorproductie versie 9: winterkleding, Demy-flashback en nieuwe commercial",
  });
  console.log(JSON.stringify({
    status: done.status,
    previewVersion: done.previewVersion,
    fullUrl: done.fullUrl,
    audioMasterUrl: done.audioMasterUrl,
    durationSeconds: done.durationSeconds,
    spentUsd: fase59SpentUsd(readLedger()),
  }, null, 2));
}

async function main() {
  loadEnvFile(".env");
  loadEnvFile(".env.local");
  delete process.env.STUDIO_PAID_LIVE_MOTION;
  const mode = process.argv[2] ?? "group";
  if (mode === "assemble") {
    delete process.env.STUDIO_PAID_PHASE_A;
    delete process.env.STUDIO_PAID_LIVE_GENERATION;
    await assemble();
    return;
  }
  process.env.STUDIO_PAID_PHASE_A = "1";
  if (mode === "voice") await produceVoice();
  else await produceShots(mode);
}

void main().finally(() => prisma.$disconnect());
