/**
 * One garden plate. A finished ledger is never sent again.
 * The call uses the existing image-edit path and records the measured cost.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { executeInternalReferenceEdit } from "@/lib/internal-reference-edit";
import { preparedImageEdit } from "@/lib/comedy-image-edit-plan";
import { LIVE_IMAGE_MODEL } from "@/lib/openai-image-generation";
import { SERGIO_FACE_QUALITY, SERGIO_FACE_SIZE } from "@/lib/sergio-face-reference";
import { BODY_BUILD_LOCK } from "@/lib/motion-identity-lock";
import { correctionPlates, filesSent } from "@/lib/comedy-correction-payload";

const ROOT = "/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private";
const OUT = path.join(ROOT, "phase4f9");
const CAP_USD = 9;

const PLACE = [
  "The garden photograph is the only location.",
  "Keep its wooden vertical-slat fence across the background, the lawn underfoot, the leafy plants at both sides, the trees behind the fence and the blue daytime sky.",
  "The sun is high and slightly behind the camera. Shadows fall forward across the grass. The light is outdoor daylight, not a grey studio.",
  "The camera stays on the lawn and looks toward the fence. It never crosses behind the fence.",
  "A closer view may soften the background, but the fence, plants and light stay recognizable.",
  "Feet stand on the grass. No floating cutout, no grey background, no extra person, no text and no watermark.",
  "Do not copy the people, clothes or gestures from the garden photograph.",
].join(" ");

const CHEFF = [
  "Output exactly one person: the cartoon chef from the first image, standing on the right side of the garden in the second image.",
  "Delete every other person. The man with dreadlocks in the garden photograph must not appear.",
  "The first image locks his identity: full white toque, white clothes, green tie, green apron, white gloves, face and drawing style. Discard its grey background.",
  "When a full-body library still is attached, that still locks his stout build. Do not invent a slimmer body from a head-and-shoulders portrait.",
  BODY_BUILD_LOCK,
  "Closed mouth. He looks toward the left of the frame.",
  "Full body.",
  PLACE,
].join(" ");

const RASTA = [
  "Output exactly one person: the cartoon man from the first image, standing on the left side of the garden in the second image.",
  "Delete the chef and every other person. Do not copy the clothes or the plant bunch from the garden photograph.",
  "Keep chest-length dreadlocks, beard, moustache, olive long-sleeve shirt, white undershirt, navy trousers and white sneakers.",
  "When a full-body library still is attached, that still locks his build. Do not invent a slimmer body from a head-and-shoulders portrait.",
  BODY_BUILD_LOCK,
  "No chef hat, no chef icon and no apron.",
  "Closed mouth. Empty hands. He looks toward the right of the frame.",
  "Full body.",
  PLACE,
].join(" ");

const SERGIO = [
  "Output exactly one real adult man in the center of the garden from the last image. Delete both cartoon people.",
  "The first image locks his face, groomed curly hair and dark polo. The second image locks his build.",
  BODY_BUILD_LOCK,
  "Stay photorealistic. No hoodie, no sunglasses and no cartoon.",
  "Closed mouth. He looks slightly toward the camera.",
  "Full body.",
  PLACE,
].join(" ");

type Plate = {
  id: string;
  prompt: string;
  files: string[];
};

function fileOf(name: string): string {
  const map: Record<string, string> = {
    "f4n-cheff-master.png": "phase4f4n/cheff-neutral-master.png",
    "f4n-cheff-original.png": "phase4f4n/cheff-original.png",
    "cheff-original.png": "phase4f4n/cheff-original.png",
    "cheff-neutral-master.png": "phase4f4n/cheff-neutral-master.png",
    "garden.png": "phase4f4l/garden.png",
    "f4n-rasta-original.png": "phase4f4n/rasta-original.png",
    "rasta-original.png": "phase4f4n/rasta-original.png",
    "rasta-neutral-master.png": "phase4f4n/rasta-neutral-master.png",
    "f4n-rasta-master.png": "phase4f4n/rasta-neutral-master.png",
    "f4l-garden.png": "phase4f4l/garden.png",
    "sergio-face-master.png": "sergio-references/sergio-face-master.png",
    "sergio-wall-full.jpg": "sergio-references/HomeCheff-Sergio-wall-full.jpg",
    "sergio-coast-profile.jpg": "sergio-references/HomeCheff-Sergio-coast-profile.jpg",
    "journey-erasmus.jpg": "sergio-references/HomeCheff-The-Journey-source-erasmus.jpg",
  };
  const relative = map[name];
  if (!relative) throw new Error(name);
  return path.join(ROOT, relative);
}

function plates(): Plate[] {
  const back = preparedImageEdit("sergio-back-plate");
  const group = preparedImageEdit("group-plate");
  return [
    { id: "cheff-garden-plate", prompt: CHEFF, files: ["f4n-cheff-master.png", "f4l-garden.png"] },
    { id: "cheff-garden-solo", prompt: CHEFF, files: ["f4n-cheff-master.png", "f4l-garden.png"] },
    { id: "rasta-garden-plate", prompt: RASTA, files: ["f4n-rasta-master.png", "f4l-garden.png"] },
    { id: "sergio-garden-plate", prompt: SERGIO, files: ["sergio-face-master.png", "sergio-wall-full.jpg", "f4l-garden.png"] },
    {
      id: back.id,
      prompt: `${back.prompt} ${PLACE} His mouth stays out of view. He stands in the center, seen from behind and slightly to the side, looking toward the fence.`,
      files: [...back.images.filter((image) => image.sends).map((image) => image.file), "f4l-garden.png"],
    },
    {
      id: group.id,
      prompt: `${group.prompt} ${PLACE} Rasta stands on the left and looks right. The real man stands in the center. CHEFF stands on the right and looks left. All three stand on the same lawn in front of the same fence.`,
      files: group.images.filter((image) => image.sends).map((image) => image.file),
    },
    {
      id: "cheff-speaking-plate",
      prompt: [
        "Output one chest-up view of the cartoon chef in the garden.",
        "The first image is the original full body and locks his stout build: neck, shoulders, chest and head-to-body ratio.",
        "The second image locks his face, closed-mouth drawing and logo-free clothing. Do not copy the apron logo from the first image.",
        "The face is large and nearly frontal. The eyes look toward the left of the frame. The head turns only slightly.",
        "The mouth stays visible, with both mouth corners in frame.",
        BODY_BUILD_LOCK,
        PLACE,
      ].join(" "),
      files: filesSent(correctionPlates["cheff-speaking-plate"].images).map((file) => path.basename(file)),
    },
    {
      id: "rasta-basket-plate",
      prompt: [
        "Output one full-body view of the cartoon man in the garden, holding a wicker basket of red tomatoes, peppers and chilies.",
        "The neutral master locks his full body, chest-length dreadlocks, beard, olive shirt, white undershirt, navy trousers and white sneakers.",
        "The original full-body still only checks those proportions. Do not copy its thumbs-up or the chef icon on the pocket.",
        BODY_BUILD_LOCK,
        PLACE,
      ].join(" "),
      files: filesSent(correctionPlates["rasta-basket-plate"].images).map((file) => path.basename(file)),
    },
    {
      id: "cheff-entrance-plate",
      prompt: [
        "Output exactly one full-body cartoon chef on the right side of the garden.",
        "The first image is the original full body and locks his stout build, short neck, wide shoulders, wide chest and head-to-body ratio.",
        "The second image locks his face and the logo-free clothing. Do not copy the apron logo from the first image.",
        "Closed mouth. He looks toward the left of the frame. Both feet stand on the grass.",
        BODY_BUILD_LOCK,
        PLACE,
      ].join(" "),
      files: ["cheff-original.png", "cheff-neutral-master.png", "garden.png"],
    },
    {
      id: "vegetable-bed",
      prompt: [
        "Keep this exact garden: wooden fence, lawn, trees, blue sky and the same daylight.",
        "Add one small wooden planter of ripe red tomatoes, cherry tomatoes, red yellow and green peppers, and red and green chilies among the existing plants.",
        "No people, no text and no watermark.",
      ].join(" "),
      files: ["garden.png"],
    },
  ];
}

function spentUsd(): number {
  const file = path.join(OUT, "spend.json");
  if (!existsSync(file)) return 0;
  const rows = JSON.parse(readFileSync(file, "utf8")) as Array<{ usd: number | null }>;
  return rows.reduce((sum, row) => sum + (row.usd ?? 0), 0);
}

function remember(id: string, usd: number | null, called: boolean) {
  const file = path.join(OUT, "spend.json");
  const rows = existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as unknown[]) : [];
  rows.push({ id, usd, called, at: new Date().toISOString() });
  writeFileSync(file, JSON.stringify(rows, null, 2));
}

function loadEnv(file: string, override: boolean) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!match) continue;
    if (!override && process.env[match[1]] !== undefined) continue;
    process.env[match[1]] = match[2].replace(/^"|"$/g, "");
  }
}

function outputPaths(id: string): { png: string; json: string } {
  for (let version = 1; version <= 4; version += 1) {
    const name = version === 1 ? id : `${id}-v${version}`;
    const json = path.join(OUT, `${name}.json`);
    if (!existsSync(json)) return { png: path.join(OUT, `${name}.png`), json };
    const record = JSON.parse(readFileSync(json, "utf8")) as { status?: string };
    if (record.status === "completed") return { png: path.join(OUT, `${name}.png`), json };
  }
  throw new Error(`unpaid failures already kept for ${id}`);
}

async function main() {
  loadEnv(".env", false);
  loadEnv(".env.local", true);
  if (process.env.VERCEL !== "1" && process.env.RENDER !== "true") {
    process.env.HC_LOCAL_CREATIVE_FIXTURE = "1";
  }
  const id = process.argv[2];
  const approvedIds = new Set(["cheff-speaking-plate", "cheff-entrance-plate", "vegetable-bed", "rasta-basket-plate"]);
  if (approvedIds.has(id ?? "") && process.env.CORRECTION_APPROVED !== "1") {
    throw new Error("correction budget not approved");
  }
  const plate = plates().find((item) => item.id === id);
  if (!plate) throw new Error("plate id");
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key) throw new Error("OPENAI_API_KEY missing");
  const spent = spentUsd();
  if (spent + 0.4 > CAP_USD) throw new Error(`budget stop ${spent.toFixed(4)}`);
  mkdirSync(OUT, { recursive: true });
  const target = outputPaths(plate.id);
  const [first, ...rest] = plate.files;
  const source = fileOf(first);
  const result = await executeInternalReferenceEdit({
    apiKey: key,
    model: LIVE_IMAGE_MODEL,
    prompt: plate.prompt,
    size: SERGIO_FACE_SIZE,
    quality: SERGIO_FACE_QUALITY,
    sourceFile: source,
    sourceBytes: readFileSync(source),
    sourceContentType: source.endsWith(".jpg") ? "image/jpeg" : "image/png",
    additionalImages: rest.map((name) => {
      const file = fileOf(name);
      return {
        filename: path.basename(file),
        bytes: readFileSync(file),
        contentType: file.endsWith(".jpg") ? "image/jpeg" : "image/png",
      };
    }),
    outputPng: target.png,
    ledgerFile: target.json,
    provenance: "phase4f9-garden-plate",
  });
  if (result.calledProvider) remember(plate.id, result.costUsd, true);
  console.log(JSON.stringify({
    id: plate.id,
    called: result.calledProvider,
    ok: result.technicalOk,
    usd: result.costUsd,
    spent: Number((spentUsd()).toFixed(4)),
    width: result.record.width ?? null,
    height: result.record.height ?? null,
    error: result.record.error ?? null,
    files: plate.files,
  }));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "plate failed");
  process.exit(1);
});
