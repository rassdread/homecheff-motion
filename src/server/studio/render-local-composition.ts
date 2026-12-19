/**
 * Renders the local opening layout from files that already exist.
 * It does not call a provider and does not read an API key.
 */

import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { handleLine, reviewPlacedCount, reviewPlannedHeight, sceneSvg } from "@/lib/studio-2-scene";

const FRAME_W = 720;
const FRAME_H = 1280;
const ROOT = path.join(process.cwd(), ".local-media", "orders", "local-composition", "phase-51f27");
const GARDEN = path.join(process.cwd(), ".local-media", "orders", "gemini-trials", "phase-51f26-garden", "references", "garden-environment.jpg");
const RASTA = path.join(process.cwd(), ".local-media", "orders", "gemini-trials", "phase-51f26-garden", "references", "rasta-identity.jpg");
const CHEFF = path.join(process.cwd(), ".local-media", "orders", "gemini-trials", "phase-51f26-garden", "references", "cheff-identity.jpg");
const FACE = path.join(process.cwd(), ".local-media", "orders", "gemini-trials", "phase-51f26-garden", "references", "rasta-face.jpg");

function sha256(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function isBackdrop(r: number, g: number, b: number, corner: { r: number; g: number; b: number }): boolean {
  if (g > r + 8 && g > b) return false;
  if (r > 150 && r > g + 15) return false;
  if (r > 210 && g > 210 && b > 210) return false;
  if (r < 80 && g < 85 && b < 120) return false;
  return Math.hypot(r - corner.r, g - corner.g, b - corner.b) < 58;
}

async function cutout(file: string): Promise<Buffer> {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const width = info.width;
  const height = info.height;
  const cornerAt = (x: number, y: number) => {
    const offset = (y * width + x) * 4;
    return { r: data[offset], g: data[offset + 1], b: data[offset + 2] };
  };
  const samples = [cornerAt(4, 4), cornerAt(width - 5, 4), cornerAt(4, height - 5)];
  const corner = {
    r: Math.round(samples.reduce((sum, item) => sum + item.r, 0) / samples.length),
    g: Math.round(samples.reduce((sum, item) => sum + item.g, 0) / samples.length),
    b: Math.round(samples.reduce((sum, item) => sum + item.b, 0) / samples.length),
  };
  const seen = new Uint8Array(width * height);
  const stack: number[] = [];
  const push = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const index = y * width + x;
    if (seen[index]) return;
    const offset = index * 4;
    if (!isBackdrop(data[offset], data[offset + 1], data[offset + 2], corner)) return;
    seen[index] = 1;
    stack.push(index);
  };
  for (let x = 0; x < width; x += 1) {
    push(x, 0);
    push(x, height - 1);
  }
  for (let y = 0; y < height; y += 1) {
    push(0, y);
    push(width - 1, y);
  }
  while (stack.length > 0) {
    const index = stack.pop() as number;
    data[index * 4 + 3] = 0;
    const x = index % width;
    const y = (index - x) / width;
    push(x - 1, y);
    push(x + 1, y);
    push(x, y - 1);
    push(x, y + 1);
  }
  for (let y = Math.round(height * 0.78); y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 4;
      if (data[offset + 3] < 16) continue;
      const r = data[offset];
      const g = data[offset + 1];
      const b = data[offset + 2];
      if (Math.max(r, g, b) - Math.min(r, g, b) < 24 && r < 205 && r > 110) data[offset + 3] = 0;
    }
  }
  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;
  let opaque = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] < 16) continue;
      opaque += 1;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  if (opaque < width * height * 0.05) return sharp(file).png().toBuffer();
  return sharp(data, { raw: { width, height, channels: 4 } })
    .extract({ left: minX, top: minY, width: maxX - minX + 1, height: maxY - minY + 1 })
    .png()
    .toBuffer();
}

function plantSvg(width: number, height: number, variant: number): Buffer {
  const lean = (variant - 2) * 8;
  const green = ["#1f6b32", "#2f7d3a", "#24683a", "#3c8a44", "#18592c"][variant] ?? "#1f6b32";
  const leaves = [0, 1, 2, 3, 4].map((leaf) => {
    const angle = -70 + leaf * 32 + variant * 4;
    return `<ellipse cx="${width / 2 + lean}" cy="${height * 0.36}" rx="${width * 0.11}" ry="${height * 0.16}" fill="${green}" transform="rotate(${angle} ${width / 2 + lean} ${height * 0.36})"/>`;
  }).join("");
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <ellipse cx="${width / 2}" cy="${height - 6}" rx="${width * 0.28}" ry="7" fill="rgba(0,0,0,0.28)"/>
    <path d="M${width * 0.28} ${height * 0.74} L${width * 0.72} ${height * 0.74} L${width * 0.64} ${height - 4} L${width * 0.36} ${height - 4} Z" fill="#a5683c"/>
    <ellipse cx="${width / 2}" cy="${height * 0.74}" rx="${width * 0.22}" ry="7" fill="#5a3220"/>
    <rect x="${width / 2 - 3 + lean}" y="${height * 0.42}" width="6" height="${height * 0.34}" fill="#2c5a28"/>
    ${leaves}
  </svg>`);
}

async function background(): Promise<Buffer> {
  const sky = await sharp(GARDEN).extract({ left: 0, top: 0, width: 1024, height: 170 }).resize(FRAME_W, 340, { fit: "cover" }).toBuffer();
  const fence = await sharp(GARDEN).extract({ left: 0, top: 188, width: 1024, height: 78 }).resize(FRAME_W, 130, { fit: "fill" }).toBuffer();
  const lawn = await sharp(GARDEN).extract({ left: 180, top: 300, width: 844, height: 176 }).resize(FRAME_W, 860, { fit: "cover" }).toBuffer();
  const flowers = await sharp(GARDEN).extract({ left: 0, top: 300, width: 260, height: 176 }).resize(200, 130).toBuffer();
  return sharp({ create: { width: FRAME_W, height: FRAME_H, channels: 3, background: "#6f9a45" } })
    .composite([
      { input: sky, top: 0, left: 0 },
      { input: fence, top: 300, left: 0 },
      { input: lawn, top: 420, left: 0 },
      { input: flowers, top: 1120, left: 0 },
    ])
    .png()
    .toBuffer();
}

async function main() {
  const session = { scene: null, past: [], future: [] };
  const line = "Ze zijn nog steeds te klein. Zet vier grote planten naast elkaar en de vijfde iets ervoor. Rasta geeft alleen die ene water. Ze moeten echt ongeveer tot zijn schouders komen. Laat CHEFF er gewoon bij staan.";
  const result = handleLine(session, line, [{ name: "Rasta" }, { name: "CHEFF" }]);
  if (!result.scene) throw new Error("NO_SCENE");
  await mkdir(ROOT, { recursive: true });
  const plate = await background();
  const rastaCut = await cutout(RASTA);
  const cheffCut = await cutout(CHEFF);
  await sharp(rastaCut).resize({ height: 480 }).png().toFile(path.join(ROOT, "rasta-cut.png"));
  await sharp(cheffCut).resize({ height: 480 }).png().toFile(path.join(ROOT, "cheff-cut.png"));
  const layers: sharp.OverlayOptions[] = [];
  const plants = result.scene.objects.filter((item) => item.objectType === "plant").sort((a, b) => b.depth - a.depth);
  const backSlots = [
    { left: 8, top: 500, width: 116, height: 390 },
    { left: 132, top: 520, width: 116, height: 370 },
    { left: 256, top: 510, width: 116, height: 380 },
    { left: 380, top: 530, width: 110, height: 360 },
  ];
  const frontSlot = { left: 150, top: 820, width: 124, height: 400 };
  const drawn = new Map<string, { left: number; top: number; width: number; height: number }>();
  const plantLayers: sharp.OverlayOptions[] = [];
  let backIndex = 0;
  plants.forEach((plant, index) => {
    const box = plant.active ? frontSlot : backSlots[backIndex++];
    if (!box) return;
    drawn.set(plant.objectId, box);
    const layer = { input: plantSvg(box.width, box.height, index), top: box.top, left: box.left };
    if (plant.active) plantLayers.push(layer);
    else layers.push(layer);
  });
  const can = result.scene.objects.find((item) => item.objectType === "gieter");
  const front = plants.find((item) => item.active);
  if (can && front) {
    const box = { left: 250, top: 1040, width: 90, height: 70 };
    const pot = drawn.get(front.objectId) ?? frontSlot;
    plantLayers.push({
      input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${box.width}" height="${box.height}"><path d="M4 ${box.height * 0.35} H${box.width * 0.7} V${box.height * 0.8} H4 Z" fill="#b7bdc4"/><polygon points="${box.width * 0.7},${box.height * 0.4} ${box.width},${box.height * 0.55} ${box.width * 0.7},${box.height * 0.62}" fill="#8d959c"/></svg>`),
      top: box.top,
      left: box.left,
    });
    plantLayers.push({
      input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="80" height="40"><ellipse cx="20" cy="20" rx="10" ry="4" fill="#9fd4ea"/><ellipse cx="48" cy="24" rx="8" ry="3" fill="#9fd4ea"/></svg>`),
      top: pot.top + Math.round(pot.height * 0.7),
      left: pot.left + Math.round(pot.width * 0.45),
    });
  }
  const people: Record<string, { left: number; top: number; height: number }> = {
    rasta: { left: 300, top: 760, height: 470 },
    cheff: { left: 455, top: 800, height: 430 },
  };
  for (const [file, id] of [[rastaCut, "rasta"], [cheffCut, "cheff"]] as const) {
    const person = result.scene.objects.find((item) => item.objectId.includes(id));
    if (!person) continue;
    const box = people[id];
    const targetHeight = box.height;
    const scaled = await sharp(file).resize({ height: targetHeight }).png().toBuffer();
    const meta = await sharp(scaled).metadata();
    const scaledWidth = meta.width ?? 250;
    const maxWidth = 250;
    const fitted = scaledWidth > maxWidth
      ? await sharp(scaled).extract({ left: Math.round((scaledWidth - maxWidth) / 2), top: 0, width: maxWidth, height: targetHeight }).png().toBuffer()
      : scaled;
    const placedWidth = Math.min(scaledWidth, maxWidth);
    layers.push({
      input: fitted,
      top: Math.max(0, Math.min(box.top, FRAME_H - targetHeight)),
      left: Math.max(0, Math.min(box.left, FRAME_W - placedWidth)),
    });
  }
  const concept = await sharp(plate).composite([...layers, ...plantLayers]).png().toBuffer();
  await sharp(concept).toFile(path.join(ROOT, "concept.png"));
  const markSvg = plants.map((plant, index) => {
    const box = drawn.get(plant.objectId);
    if (!box) return "";
    return `<rect x="${box.left}" y="${box.top}" width="${box.width}" height="${box.height}" fill="none" stroke="#d11" stroke-width="4"/><text x="${box.left + 6}" y="${box.top + 28}" font-size="28" fill="#d11">${index + 1}</text>`;
  }).join("");
  await sharp(concept).composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${FRAME_W}" height="${FRAME_H}">${markSvg}</svg>`), left: 0, top: 0 }]).png().toFile(path.join(ROOT, "marks.png"));
  const shoulderTop = people.rasta.top + Math.round(people.rasta.height * (1 - 0.78));
  const heightSvg = plants.map((plant) => {
    const box = drawn.get(plant.objectId);
    if (!box) return "";
    return `<line x1="${box.left}" y1="${box.top}" x2="${box.left + box.width}" y2="${box.top}" stroke="#146" stroke-width="3"/>`;
  }).join("") + `<line x1="40" y1="${shoulderTop}" x2="${FRAME_W - 40}" y2="${shoulderTop}" stroke="#d11" stroke-width="4"/>`;
  await sharp(concept).composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${FRAME_W}" height="${FRAME_H}">${heightSvg}</svg>`), left: 0, top: 0 }]).png().toFile(path.join(ROOT, "height.png"));
  const objectSheet = sharp({ create: { width: 900, height: 320, channels: 3, background: "#f4f1ea" } });
  await objectSheet.composite(plants.map((plant, index) => ({ input: plantSvg(140, 280, index), left: 20 + index * 175, top: 20 }))).png().toFile(path.join(ROOT, "objects.png"));
  if (front) {
    const a = { left: people.rasta.left, top: people.rasta.top, width: 250, height: people.rasta.height };
    const b = drawn.get(front.objectId) ?? frontSlot;
    const left = Math.max(0, Math.min(a.left, b.left) - 20);
    const top = Math.max(0, Math.min(a.top, b.top) - 20);
    const width = Math.min(FRAME_W - left, Math.max(a.left + a.width, b.left + b.width) - left + 20);
    const height = Math.min(FRAME_H - top, Math.max(a.top + a.height, b.top + b.height) - top + 20);
    await sharp(concept).extract({ left, top, width, height }).toFile(path.join(ROOT, "interaction.png"));
  }
  await sharp(concept).resize({ width: 390 }).toFile(path.join(ROOT, "phone.png"));
  await sharp(Buffer.from(sceneSvg(result.scene, false))).png().toFile(path.join(ROOT, "customer-plain.png"));
  const cakes = handleLine({ scene: null, past: [], future: [] }, "Zet vijf taarten op een rij.", []).scene;
  if (cakes) await sharp(Buffer.from(sceneSvg(cakes, false))).png().toFile(path.join(ROOT, "other-product.png"));
  const count = reviewPlacedCount(result.scene, "plant");
  const height = front ? reviewPlannedHeight(result.scene, front.objectId) : null;
  const conceptBytes = await readFile(path.join(ROOT, "concept.png"));
  const refs = [
    { role: "composition", file: conceptBytes, name: "concept.png" },
    { role: "character", file: await readFile(RASTA), name: "rasta-identity.jpg" },
    { role: "character", file: await readFile(FACE), name: "rasta-face.jpg" },
    { role: "character", file: await readFile(CHEFF), name: "cheff-identity.jpg" },
    { role: "location", file: await readFile(GARDEN), name: "garden-environment.jpg" },
  ];
  const parts = refs.map((item) => ({ type: "image" as const, role: item.role, name: item.name, sha256: sha256(item.file), bytes: item.file.length }));
  const attached = parts.some((item) => item.role === "composition" && item.sha256 === sha256(conceptBytes));
  if (!attached) throw new Error("COMPOSITION_MISSING");
  await writeFile(path.join(ROOT, "scene.json"), JSON.stringify({ scene: result.scene, count, height, poseWarning: result.scene.poseWarning }, null, 2));
  await writeFile(path.join(ROOT, "dry-run.json"), JSON.stringify({
    sent: false,
    providerRequests: 0,
    model: "gemini-nano-banana-3",
    aspectRatio: "9:16",
    imageSize: "2K",
    compositionAttached: attached,
    parts,
    excluded: ["phase-51f25-garden/scene.png", "phase-51f26-garden/scene.png", "phase-51f24-plants/raw.png", "phase-51f24-plants/composite-water.png", "orders/references/garden-request.jpg", "composition-sketch.png", "count-check.png"],
    limitation: "De officiële voorbeelden sturen afbeeldingen als invoer zonder rolveld, gewicht of maskerparameter. Een compositie kan daardoor worden nagetekend. Daarom is dit verzoek niet verstuurd.",
    instruction: "Image 1 is the spatial layout only. Keep exactly five plants, four behind and one in front, at shoulder height. Replace the temporary plant drawings with photorealistic plants. Do not copy the thumbs-up pose. The dreadlocked character waters only the front plant.",
  }, null, 2));
  console.log(JSON.stringify({ plants: count.observed, height: height?.status, attached, pose: Boolean(result.scene.poseWarning) }));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "FAILED");
  process.exit(1);
});
