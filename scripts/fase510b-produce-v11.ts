/**
 * Phase 5.10B targeted v11 corrections.
 * Uses the customer production gates. Does not start motion, lipsync, HC or publication.
 * Street View never goes to a provider. The owner-approved location master may.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { uploadPublicBlob } from "../src/lib/vercel-blob-config";
import { inspectPlateProduction } from "../src/server/studio/live-production-qc";
import { produceGatedPlate, produceGatedSpeech } from "../src/server/studio/customer-live-production";
import { visualTreatmentPrompt, EPISODE_3_VISUAL_LOCKS } from "../src/lib/studio-visual-treatment";

function lockFor(names: string[]) {
  return visualTreatmentPrompt(EPISODE_3_VISUAL_LOCKS.filter((item) => names.includes(item.name)));
}
import { EPISODE_3_V11_COMMERCIAL_VO } from "../src/lib/studio-episode-3-v11-concept";
import { episode3ExternalProcessingAllowedForProduction, episode3PublicationStillClosed } from "../src/lib/studio-episode-3-demy-references";
import { FASE510B_CONSERVATIVE_PLATE_USD, fase510bSpentUsd, readFase510bLedger } from "../src/lib/studio-fase510b-budget";

const PROJECT_ID = "cmxuxj6n50001dhoi31whf53v";
const OWNER_ID = "cmsnergcy0000ih04f3fl6ljp";
const ROOT = path.join(process.cwd(), ".local-media", "fase510b", PROJECT_ID);
const V9 = path.join(process.cwd(), ".local-media", "v9", PROJECT_ID);
const REFS = path.join(process.cwd(), ".local-media", "references", PROJECT_ID);
const SAFE = path.join(REFS, "provider-safe");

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

function fileRef(id: string, file: string, roles: Array<"face" | "identity" | "clothing" | "location" | "composition" | "product" | "continuity">, contentType: string) {
  return {
    id,
    name: path.basename(file),
    bytes: readFileSync(file),
    contentType,
    ownerId: OWNER_ID,
    roles,
  };
}

async function savePlate(id: string, bytes: Buffer, measuredUsd: number | null, fingerprint: string) {
  mkdirSync(ROOT, { recursive: true });
  const out = path.join(ROOT, `${id}.png`);
  writeFileSync(out, bytes);
  const uploaded = await uploadPublicBlob({
    pathname: `studio/${OWNER_ID}/live/${PROJECT_ID}/v11-${id}-plate.png`,
    body: bytes,
    contentType: "image/png",
    addRandomSuffix: false,
    allowOverwrite: true,
    context: { uploadTarget: "live-production-plate", provider: "vercel_blob" },
  });
  const qc = await inspectPlateProduction({
    bytes,
    shotId: id,
    expectedHumans: id.includes("product") ? 0 : 1,
    locationId: id.includes("flashback") ? "outdoor-stall" : "living-room",
    seriesScale: !id.includes("demy"),
    expectedProductCount: id.includes("count") ? 5 : null,
    silentCharacter: true,
    clothingStage: "plate",
  });
  writeFileSync(path.join(ROOT, `${id}.json`), JSON.stringify({ url: uploaded.url, measuredUsd, fingerprint, qc: qc.findings }, null, 2));
  console.log(JSON.stringify({ done: id, url: uploaded.url, measuredUsd, fails: qc.findings.filter((finding) => finding.verdict === "fail").map((finding) => finding.id) }));
}

async function producePlates() {
  if (!episode3ExternalProcessingAllowedForProduction() || !episode3PublicationStillClosed()) throw new Error("PERMISSION_GATE");
  const jobs = [
    {
      id: "ep3-count",
      characters: ["DESIGNER"],
      clothing: ["bordeauxrode wintertrui"],
      location: "living-room",
      prompt: `${lockFor(["DESIGNER"])} Keep this exact shot, pose, plant, pot and exactly five hanging powdered oliebollen. DESIGNER keeps the burgundy winter sweater and navy beret. Remove the white gloves. Show normal bare animated hands. No apron, no tools, no logos.`,
      refs: [fileRef("ep3-count", path.join(V9, "ep3-count.png"), ["continuity", "clothing"], "image/png")],
      required: ["ep3-count"],
    },
    {
      id: "ep3-flashback-stall",
      characters: ["Sergio"],
      clothing: ["donkerblauwe half-zip"],
      location: "outdoor-stall",
      prompt: `${lockFor(["Sergio"])} Use this approved location photograph as the locked background. Do not redesign buildings, parking marks, stall angle or distances. Add exactly one realistic adult man, Sergio, walking toward the wooden stall. He has no paper bag yet. Dark-blue half-zip, white collar, dark jeans, white sneakers. Empty stall interior, no staff behind the counter, no customer, no mascots, no new shop fronts, no invented lettering. Sweet & Salt stays left, wooden stall center, Praxis right background.`,
      refs: [
        fileRef("location-9x16-center", path.join(ROOT, "location-9x16-center.jpg"), ["location", "composition"], "image/jpeg"),
        fileRef("ep3-sergio", path.join(V9, "ep3-sergio.png"), ["identity", "clothing"], "image/png"),
        fileRef("location-master-owner-approved", path.join(REFS, "location-master-owner-approved.jpg"), ["location", "architecture"], "image/jpeg"),
      ],
      required: ["location-9x16-center", "ep3-sergio", "location-master-owner-approved"],
    },
    {
      id: "ep3-flashback-demy",
      characters: ["Demy"],
      clothing: ["donkere werkkleding"],
      location: "outdoor-stall",
      prompt: `${lockFor(["Demy"])} Photoreal medium shot. Exactly one person: the same woman as the face photo, same eyes, same smile, same bun. Natural proportions, plain dark work top, friendly, silent, closed mouth. She stands physically behind the glass counter, large enough in frame to recognize her face. No body through wood or glass. No cartoon. No Sergio, no mascots, no extra worker, no customer. Keep this wooden stall, vitrine and products. Do not duplicate menu boards.`,
      refs: [
        fileRef("location-9x16-center", path.join(ROOT, "location-9x16-center.jpg"), ["location", "composition"], "image/jpeg"),
        fileRef("demy-face", existsSync(path.join(SAFE, "demy-face.jpg")) ? path.join(SAFE, "demy-face.jpg") : path.join(REFS, "demy-face.jpg"), ["face", "identity"], "image/jpeg"),
        fileRef("stall-detail", path.join(REFS, "stall-20261029_164554.jpg"), ["product", "location"], "image/jpeg"),
      ],
      required: ["location-9x16-center", "demy-face"],
    },
    {
      id: "ep3-flashback-leave",
      characters: ["Sergio"],
      clothing: ["donkerblauwe half-zip"],
      location: "outdoor-stall",
      prompt: `${lockFor(["Sergio"])} Use this approved location photograph as the locked background. Do not redesign buildings or parking. Exactly one realistic adult man, Sergio, walks away holding a full paper bag of oliebollen. Same clothes as the living room. Empty stall, no extra staff, no mascots. No invented stall text such as Versgebakken. Keep Sweet & Salt, the wooden stall and Praxis recognizable.`,
      refs: [
        fileRef("location-9x16-stall-praxis", path.join(ROOT, "location-9x16-stall-praxis.jpg"), ["location", "composition"], "image/jpeg"),
        fileRef("ep3-sergio", path.join(V9, "ep3-sergio.png"), ["identity", "clothing"], "image/png"),
        fileRef("location-master-owner-approved", path.join(REFS, "location-master-owner-approved.jpg"), ["location"], "image/jpeg"),
      ],
      required: ["location-9x16-stall-praxis", "ep3-sergio"],
    },
  ];
  for (const job of jobs) {
    const existing = path.join(ROOT, `${job.id}.png`);
    const repair = process.argv.includes("repair") || process.env.FASE510B_REPAIR === job.id || (process.env.FASE510B_REPAIR ?? "").split(",").includes(job.id);
    if (existsSync(existing) && existsSync(path.join(ROOT, `${job.id}.json`)) && !repair) {
      console.log(JSON.stringify({ skip: job.id, reason: "already_produced_this_phase" }));
      continue;
    }
    if (existsSync(existing) && repair) {
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      writeFileSync(path.join(ROOT, `${job.id}.rejected-${stamp}.png`), readFileSync(existing));
    }
    const result = await produceGatedPlate({
      ownerId: OWNER_ID,
      projectOwnerId: OWNER_ID,
      projectId: PROJECT_ID,
      version: 11,
      shotId: job.id,
      characters: job.characters,
      clothing: job.clothing,
      location: job.location,
      prompt: job.prompt,
      refs: job.refs,
      requiredReferenceIds: job.required,
      consentOk: true,
    });
    await savePlate(job.id, result.bytes, result.measuredUsd, result.fingerprint);
  }
}

async function produceVoice() {
  const out = path.join(ROOT, "emma-commercial-v11.mp3");
  if (existsSync(out)) return;
  const spoken = await produceGatedSpeech({
    text: EPISODE_3_V11_COMMERCIAL_VO,
    speaker: "Emma",
    ownerEmail: "sergio@homecheff.eu",
    shotId: "ep3-commercial",
  });
  writeFileSync(out, spoken.bytes);
  const uploaded = await uploadPublicBlob({
    pathname: `studio/${OWNER_ID}/live/${PROJECT_ID}/v11-emma-commercial.mp3`,
    body: spoken.bytes,
    contentType: "audio/mpeg",
    addRandomSuffix: false,
    allowOverwrite: true,
    context: { uploadTarget: "live-production-speech", provider: "vercel_blob" },
  });
  writeFileSync(path.join(ROOT, "emma-commercial-v11.json"), JSON.stringify({ url: uploaded.url, text: EPISODE_3_V11_COMMERCIAL_VO, estimatedUsd: spoken.estimatedUsd }, null, 2));
  console.log(JSON.stringify({ voice: uploaded.url, estimatedUsd: spoken.estimatedUsd }));
}

async function main() {
  loadEnvFile(".env");
  loadEnvFile(".env.local");
  process.env.STUDIO_PAID_PHASE_A = "1";
  delete process.env.STUDIO_PAID_LIVE_MOTION;
  mkdirSync(ROOT, { recursive: true });
  const mode = process.argv[2] ?? "all";
  if (mode === "plates" || mode === "all") await producePlates();
  if (mode === "voice" || mode === "all") await produceVoice();
  const ledger = readFase510bLedger();
  console.log(JSON.stringify({ spentUsd: fase510bSpentUsd(ledger), conservativePlate: FASE510B_CONSERVATIVE_PLATE_USD, rows: ledger.length }, null, 2));
}

void main();
