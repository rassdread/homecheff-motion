import { mkdirSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { EPISODE_3_REFERENCE_DIR } from "../src/lib/studio-episode-3-demy-references";

const OUT = path.join(process.cwd(), ".local-media", "references", "cmxuxj6n50001dhoi31whf53v", "provider-safe");

async function cropStall(fileName: string, leftRatio: number) {
  const source = path.join(EPISODE_3_REFERENCE_DIR, fileName);
  const image = sharp(source);
  const meta = await image.metadata();
  const width = meta.width ?? 1024;
  const height = meta.height ?? 576;
  const left = Math.round(width * leftRatio);
  await sharp(source)
    .extract({ left, top: 0, width: width - left, height })
    .jpeg({ quality: 90 })
    .toFile(path.join(OUT, fileName));
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  await cropStall("stall-20261029_164545.jpg", 0.46);
  await cropStall("stall-20261029_164550.jpg", 0.50);
  await cropStall("stall-20261029_164554.jpg", 0.42);
  await cropStall("stall-20261029_164606.jpg", 0.48);
  await sharp(path.join(EPISODE_3_REFERENCE_DIR, "demy-face.jpg"))
    .extract({ left: 210, top: 70, width: 500, height: 560 })
    .jpeg({ quality: 92 })
    .toFile(path.join(OUT, "demy-face.jpg"));
  console.log(JSON.stringify({ out: OUT, streetViewCopied: false }));
}

void main();
