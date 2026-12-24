/**
 * One confirmed scene plate for the signed-in customer's project.
 * References are real files. A failed call is not repeated.
 */

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { priceImageEditUsage, pngDimensions } from "@/lib/internal-reference-edit";
import {
  fetchOpenAiImageEdits,
  fetchOpenAiImageGenerations,
  prepareOpenAiImageGenerationsBody,
  resolveLiveImageEditModel,
  resolveLiveImageModel,
} from "@/lib/openai-image-generation";
import { localCreativeFixtureEnabled } from "@/lib/local-creative-fixture";
import { recordGenerationAttempt, type AttemptStore } from "@/lib/studio-2-continuity";
import { LOCAL_TEST_CUSTOMER_EMAIL } from "@/server/auth/local-test-customer";
import { assertLocalTestDatabase } from "@/server/studio/customer-local-revision";
import { productionLockPromptForCharacters } from "@/lib/studio-character-production-lock";

const SERIES_LOCK = productionLockPromptForCharacters([
  { id: "cheff", name: "CHEFF" },
  { id: "rasta", name: "Rasta" },
  { id: "designer", name: "DESIGNER" },
  { id: "sergio", name: "Sergio" },
]);

const PHASE_CEILING_USD = 0.8;
const REPAIR_CEILING_USD = 0.24;
const REPAIR_KINDS = new Set(["plate:garden-water-repair", "plate:garden-meet-repair"]);
const PLATE_SIZE = "1024x1536";

type SceneKind = "generate" | "edit";

type ScenePlate = {
  id: string;
  title: string;
  kind: SceneKind;
  prompt: string;
  base?: string;
  references: string[];
};

const ROOT = path.join(process.cwd(), ".local-media");
const REF = path.join(ROOT, "orders", "references");
const GARDEN = path.join(REF, "garden-request.jpg");
const RASTA = path.join(process.cwd(), ".local-media/cmxs0o6w50000dh5miesiz8h9/e654705104d3abaf76f3da3f26294070c5b33c0b6346f1a99df5ad2972e6902c.png");
const CHEFF = path.join(REF, "cheff-original.png");
const DESIGNER = path.join(ROOT, "orders/twee-beelden-echt/designer.png");
const SERGIO = path.join(ROOT, "orders/twee-beelden-echt/sergio.png");

const WORLD = "Photoreal environment, materials, shadows and daylight. The mascots stay high-quality stylized 3D cartoons. No text, no subtitles, no logo, no watermark, no extra people.";

const PLATES: ScenePlate[] = [
  {
    id: "atelier",
    title: "Atelier van DESIGNER",
    kind: "generate",
    references: [],
    prompt: `${WORLD} An empty warm photorealistic creative studio. Wooden worktable, a clear lamp above it, beads, wire and hand tools on the table. Attractive, tidy, enough open floor for four people later. No characters. No copy of a specific handmade product.`,
  },
  {
    id: "garden-water",
    title: "Rasta geeft water",
    kind: "edit",
    base: GARDEN,
    references: [RASTA, CHEFF],
    prompt: `${WORLD} Keep this exact garden, fence, grass and light. Rasta, the attached mascot with dreadlocks, olive shirt, white undershirt, navy trousers and white sneakers, waters five small plants with a real watering can. CHEFF, the attached broad cartoon chef with white hat and green apron, stands nearby. DESIGNER is not in frame. Leave space for Rasta to turn. Correct hands. No campus, no bystanders.`,
  },
  {
    id: "garden-meet",
    title: "DESIGNER komt aan",
    kind: "edit",
    base: GARDEN,
    references: [RASTA, CHEFF, DESIGNER],
    prompt: `${WORLD} Keep this exact garden. DESIGNER, the attached adult cartoon woman with a navy beret, lilac blouse, navy trousers, heeled ankle boots and long wavy brown hair with blonde highlights, has arrived. Rasta has turned toward her. CHEFF watches, curious. Faces separated, no overlap. No campus.`,
  },
  {
    id: "garden-water-repair",
    title: "Rasta geeft vijf grote planten water",
    kind: "edit",
    base: path.join(ROOT, "orders/scene-plates/garden-water/plate.png"),
    references: [RASTA, CHEFF],
    prompt: `${WORLD} Keep this exact plate: the same fence, lawn, daylight, camera and the two mascots. Rasta keeps his face, dreadlocks, olive overshirt, white undershirt, navy trousers and white sneakers. He holds the metal watering can and cheerfully waters the bed. CHEFF stays beside him in the same pose. In that same bed, replace the small plants with exactly five large mature plants of the same kind, about waist to chest height, each one separately visible. Replace every other plant of that kind along the fence, in the foreground and in the background with hydrangeas, flowers, ornamental grasses and ordinary green shrubs. No sixth plant of that kind. No bouquet and no loose buds. No text.`,
  },
  {
    id: "garden-meet-repair",
    title: "Ontmoeting met dezelfde vijf planten",
    kind: "edit",
    base: path.join(ROOT, "orders/scene-plates/garden-meet/plate.png"),
    references: [RASTA, CHEFF, DESIGNER, path.join(ROOT, "orders/scene-plates/garden-water-repair/plate.png")],
    prompt: `${WORLD} Keep this exact plate: the same camera, light, faces, dreadlocks, body shapes, DESIGNER and CHEFF. Rasta wears the olive overshirt, white undershirt, navy trousers and white sneakers. His hands are empty. The metal watering can stands on the grass beside him. Match the attached corrected garden: the same five large plants stay in the same bed, and the fence and background stay hydrangeas, flowers, ornamental grasses and ordinary green shrubs. No other plant of that kind. No bouquet. No text.`,
  },
  {
    id: "garden-meet-final",
    title: "Ontmoeting met DESIGNER",
    kind: "edit",
    base: path.join(ROOT, "orders/scene-plates/garden-meet/plate.png"),
    references: [path.join(ROOT, "orders/scene-plates/garden-water-repair/plate.png"), RASTA, CHEFF, DESIGNER],
    prompt: `${WORLD} Keep all three mascots fully visible. Rasta stays on the left, CHEFF stays in the middle, and DESIGNER stays on the right. DESIGNER is the attached woman with the navy beret, long wavy brown hair with blonde highlights, lilac blouse, navy trousers and heeled ankle boots. Do not remove her, do not crop her, and do not replace her face. Rasta keeps his face, beard and natural dark dreadlocks, with no hair clips, beads, logos or a small chef hat. His clothes become the olive overshirt, white undershirt, navy trousers and white sneakers. His hands are empty, with no bouquet and no plants. The metal watering can stands on the grass beside him. CHEFF keeps the attached broad build, white hat, green apron, white clothes and dark shoes. Use the attached corrected garden only for the wooden fence, sunny light, hydrangeas, ornamental grasses and shrubs. In the same bed, place exactly five separate adult plants, one stem each, with space between them, and with the tops between Rasta's chest and his shoulders. Do not copy the shorter plants from the reference. No sixth plant, and none along the fence or in the foreground. Same season, same place, no text.`,
  },
  {
    id: "atelier-group",
    title: "Gezamenlijke pose",
    kind: "edit",
    base: path.join(ROOT, "orders/scene-plates/atelier/plate.png"),
    references: [RASTA, CHEFF, DESIGNER, SERGIO],
    prompt: `${WORLD} Keep this atelier. All four attached people are present. DESIGNER stands proudly by the table. Rasta looks surprised. CHEFF looks amused. Sergio is the photoreal man in an off-white polo, navy chinos and white sneakers, arms crossed, no watch, no jewelry, closed mouth, slight smile. Leave clear space above them for a later title. No text.`,
  },
];

function attemptPath(): string {
  return path.join(ROOT, "orders/edit-attempts.json");
}

function readAttempts(): AttemptStore {
  try {
    return JSON.parse(readFileSync(attemptPath(), "utf8")) as AttemptStore;
  } catch {
    return {};
  }
}

function ledgerPath(): string {
  return path.join(ROOT, "orders/phase-51f15.json");
}

function phaseSpent(): number {
  try {
    const saved = JSON.parse(readFileSync(ledgerPath(), "utf8")) as { spentUsd?: number };
    return Math.round((saved.spentUsd ?? 0) * 10000) / 10000;
  } catch {
    return 0;
  }
}

function repairKindSpent(kind: string): number {
  try {
    const saved = JSON.parse(readFileSync(ledgerPath(), "utf8")) as { entries?: Array<{ kind?: string; costUsd?: number }> };
    const total = (saved.entries ?? []).reduce((sum, entry) => sum + (entry.kind === kind ? entry.costUsd ?? 0 : 0), 0);
    return Math.round(total * 10000) / 10000;
  } catch {
    return 0;
  }
}

function repairSpent(): number {
  try {
    const saved = JSON.parse(readFileSync(ledgerPath(), "utf8")) as { entries?: Array<{ kind?: string; costUsd?: number }> };
    const total = (saved.entries ?? []).reduce((sum, entry) => sum + (REPAIR_KINDS.has(entry.kind ?? "") ? entry.costUsd ?? 0 : 0), 0);
    return Math.round(total * 10000) / 10000;
  } catch {
    return 0;
  }
}

function recordSpend(costUsd: number, kind: string): number {
  const saved = existsSync(ledgerPath())
    ? JSON.parse(readFileSync(ledgerPath(), "utf8")) as { spentUsd?: number; entries?: Array<{ kind: string; costUsd: number; at: string }> }
    : {};
  const spentUsd = Math.round(((saved.spentUsd ?? 0) + costUsd) * 10000) / 10000;
  mkdirSync(path.dirname(ledgerPath()), { recursive: true });
  writeFileSync(ledgerPath(), JSON.stringify({
    ceilingUsd: PHASE_CEILING_USD,
    spentUsd,
    entries: [...(saved.entries ?? []), { kind, costUsd, at: new Date().toISOString() }],
  }));
  return spentUsd;
}

function plateDir(id: string): string {
  return path.join(ROOT, "orders/scene-plates", id);
}

function readPlateRecord(id: string): { status?: string; costUsd?: number; file?: string } | null {
  const file = path.join(plateDir(id), "record.json");
  if (!existsSync(file)) return null;
  return JSON.parse(readFileSync(file, "utf8")) as { status?: string; costUsd?: number; file?: string };
}

export function readScenePlate(id: string): Buffer | null {
  const file = path.join(plateDir(id), "plate.png");
  if (!existsSync(file)) return null;
  return readFileSync(file);
}

function imagePart(file: string): { buffer: Buffer; filename: string; contentType: string } | null {
  if (!existsSync(file)) return null;
  const buffer = readFileSync(file);
  if (buffer.length < 1000 || buffer.length > 8_000_000) return null;
  const lower = file.toLowerCase();
  return {
    buffer,
    filename: path.basename(file),
    contentType: lower.endsWith(".jpg") || lower.endsWith(".jpeg") ? "image/jpeg" : "image/png",
  };
}

export async function runScenePlate(
  email: string,
  input: { confirmed?: boolean; projectId?: string; sceneId?: string }
): Promise<{ status: number; body: Record<string, unknown> }> {
  let localDatabase = true;
  try {
    assertLocalTestDatabase();
  } catch {
    localDatabase = false;
  }
  const localOwner = localDatabase && localCreativeFixtureEnabled() && email === LOCAL_TEST_CUSTOMER_EMAIL;
  const plate = PLATES.find((item) => item.id === input.sceneId);
  if (!localOwner || input.projectId !== "local-episode-onder-de-lampen" || !plate) {
    return { status: 403, body: { ok: false, sent: false, providerCalls: 0, code: "NOT_YOUR_PROJECT" } };
  }
  if (input.confirmed !== true) {
    return { status: 200, body: { ok: false, sent: false, providerCalls: 0, code: "NOT_CONFIRMED", sceneId: plate.id } };
  }
  const existing = readPlateRecord(plate.id);
  if (existing?.status === "COMPLETED" && existing.file && existsSync(existing.file)) {
    return { status: 200, body: { ok: true, sent: true, providerCalls: 0, duplicate: true, costUsd: existing.costUsd ?? 0, sceneId: plate.id } };
  }
  if (existing?.status === "FAILED" || existing?.status === "RUNNING") {
    return { status: 409, body: { ok: false, sent: false, providerCalls: 0, code: "NO_RETRY", sceneId: plate.id } };
  }
  if (plate.id === "garden-meet-repair" && !existsSync(path.join(plateDir("garden-water-repair"), "visual-ok.json"))) {
    return { status: 409, body: { ok: false, sent: false, providerCalls: 0, code: "WATER_NOT_ACCEPTED", sceneId: plate.id } };
  }
  if (REPAIR_KINDS.has(`plate:${plate.id}`) && repairSpent() + 0.12 > REPAIR_CEILING_USD) {
    return { status: 409, body: { ok: false, sent: false, providerCalls: 0, code: "REPAIR_CEILING", spentUsd: repairSpent(), ceilingUsd: REPAIR_CEILING_USD } };
  }
  if (plate.id === "garden-meet-final") {
    const spentFinal = repairKindSpent("plate:garden-meet-final");
    if (spentFinal + 0.12 > 0.12) {
      return { status: 409, body: { ok: false, sent: false, providerCalls: 0, code: "MEET_FINAL_CEILING", spentUsd: spentFinal, ceilingUsd: 0.12 } };
    }
  }
  const missing = [plate.base, ...plate.references].filter((file): file is string => typeof file === "string" && file.length > 0 && !existsSync(file));
  if (missing.length) {
    return { status: 409, body: { ok: false, sent: false, providerCalls: 0, code: "REFERENCE_MISSING", missing: missing.map((file) => path.basename(file)) } };
  }
  const spent = phaseSpent();
  if (spent + 0.12 > PHASE_CEILING_USD) {
    return { status: 409, body: { ok: false, sent: false, providerCalls: 0, code: "BUDGET_REMAINING", spentUsd: spent } };
  }
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key) return { status: 409, body: { ok: false, sent: false, providerCalls: 0, code: "PROVIDER_KEY_MISSING" } };
  const attempt = recordGenerationAttempt(readAttempts(), plate.id, true);
  writeFileSync(attemptPath(), JSON.stringify(attempt.store));
  if (!attempt.allowed) {
    return { status: 409, body: { ok: false, sent: false, providerCalls: 0, code: "ATTEMPT_LIMIT", sceneId: plate.id, attempts: attempt.attempts } };
  }
  const dir = plateDir(plate.id);
  mkdirSync(dir, { recursive: true });
  const lock = path.join(dir, "batch.lock");
  try {
    writeFileSync(lock, JSON.stringify({ status: "RUNNING", at: new Date().toISOString() }), { flag: "wx" });
  } catch {
    return { status: 409, body: { ok: false, sent: false, providerCalls: 0, code: "NO_RETRY", sceneId: plate.id } };
  }
  writeFileSync(path.join(dir, "record.json"), JSON.stringify({ status: "RUNNING", sceneId: plate.id, references: plate.references.map((file) => path.basename(file)) }));
  const model = plate.kind === "generate" ? resolveLiveImageModel() : resolveLiveImageEditModel();
  let response: Response;
  if (plate.kind === "generate") {
    response = await fetchOpenAiImageGenerations({
      apiKey: key,
      body: prepareOpenAiImageGenerationsBody({ model, prompt: plate.references.length ? `${plate.prompt} ${SERIES_LOCK}` : plate.prompt, size: PLATE_SIZE, n: 1 }),
      logContext: { helperPath: "runScenePlate", route: "customer-scene-plate", model },
    });
  } else {
    const base = imagePart(plate.base ?? "");
    const extras = plate.references.map((file) => imagePart(file)).filter((item): item is NonNullable<typeof item> => item !== null);
    if (!base || extras.length !== plate.references.length) {
      writeFileSync(path.join(dir, "record.json"), JSON.stringify({ status: "FAILED", code: "REFERENCE_UNREADABLE" }));
      return { status: 409, body: { ok: false, sent: false, providerCalls: 0, code: "REFERENCE_UNREADABLE" } };
    }
    response = await fetchOpenAiImageEdits({
      apiKey: key,
      forceLiveProvider: true,
      edit: {
        model,
        prompt: `${plate.prompt} ${SERIES_LOCK}`,
        size: PLATE_SIZE,
        quality: "medium",
        imageBuffer: base.buffer,
        imageFilename: base.filename,
        imageContentType: base.contentType,
        additionalImages: extras.map((item) => ({ buffer: item.buffer, filename: item.filename, contentType: item.contentType, role: "reference" as const })),
        n: 1,
        outputFormat: "png",
      },
      logContext: { helperPath: "runScenePlate", route: "customer-scene-plate" },
    });
  }
  const payload = (await response.json().catch(() => null)) as { data?: Array<{ b64_json?: string }>; usage?: unknown; error?: { message?: string } } | null;
  const encoded = payload?.data?.[0]?.b64_json;
  if (!response.ok || !encoded) {
    writeFileSync(path.join(dir, "record.json"), JSON.stringify({ status: "FAILED", httpStatus: response.status, error: payload?.error?.message ?? "no-image" }));
    return { status: 502, body: { ok: false, sent: false, providerCalls: 1, code: "PROVIDER_UNCLEAR", sceneId: plate.id } };
  }
  const bytes = Buffer.from(encoded, "base64");
  const file = path.join(dir, "plate.png");
  writeFileSync(file, bytes);
  const cost = priceImageEditUsage(payload?.usage);
  const size = pngDimensions(bytes);
  if (!cost) {
    writeFileSync(path.join(dir, "record.json"), JSON.stringify({ status: "COMPLETED", billing: "unclear", file, width: size?.width ?? null, height: size?.height ?? null, hash: createHash("sha256").update(bytes).digest("hex").slice(0, 16) }));
    return { status: 200, body: { ok: true, sent: true, providerCalls: 1, billing: "unclear", sceneId: plate.id, width: size?.width ?? null, height: size?.height ?? null } };
  }
  const costUsd = Math.round(cost.usd * 10000) / 10000;
  const phaseSpentUsd = recordSpend(costUsd, `plate:${plate.id}`);
  writeFileSync(path.join(dir, "record.json"), JSON.stringify({ status: "COMPLETED", costUsd, phaseSpentUsd, file, width: size?.width ?? null, height: size?.height ?? null, model }));
  return { status: 200, body: { ok: true, sent: true, providerCalls: 1, costUsd, phaseSpentUsd, sceneId: plate.id, width: size?.width ?? null, height: size?.height ?? null } };
}
