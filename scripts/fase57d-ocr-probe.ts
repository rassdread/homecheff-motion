import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { foliageScore } from "../src/server/studio/live-hanging-count";

function run(command: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { shell: false, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => { stdout += String(chunk); });
    child.stderr.on("data", (chunk) => { stderr += String(chunk); });
    child.on("error", reject);
    child.on("close", (code) => code === 0 ? resolve(stdout) : reject(new Error(stderr || command)));
  });
}

async function main() {
  const files = [
    "/tmp/hc-fase56/ep3/t1.3.jpg",
    "/tmp/hc-fase56/ep3/t3.3.jpg",
    "/tmp/hc-fase56/ep3/t8.jpg",
    "/tmp/hc-fase56/ep3/t18.2.jpg",
    "/tmp/hc-fase56/ep3/t23.5.jpg",
    "/tmp/fase57c-v7/frames/t36.jpg",
  ];
  const dir = await mkdtemp(path.join(tmpdir(), "ocr-"));
  for (const file of files) {
    const bytes = readFileSync(file);
    const out = path.join(dir, path.basename(file) + ".png");
    await sharp(bytes).resize({ width: 1400 }).grayscale().normalize().png().toFile(out);
    const ocr = await run("tesseract", [out, "stdout", "-l", "eng+nld", "--psm", "11"]);
    const { data } = await sharp(bytes).resize(40, 70, { fit: "fill" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    let green = 0;
    for (let i = 0; i < data.length; i += 3) {
      const r = data[i] ?? 0, g = data[i + 1] ?? 0, b = data[i + 2] ?? 0;
      if (g > r && g > b && g > 40) green += 1;
    }
    console.log(JSON.stringify({
      file,
      foliage: await foliageScore(bytes),
      looseGreen: green / (data.length / 3),
      ocr: ocr.split(/\s+/).filter(Boolean).slice(0, 40),
    }));
  }
}

void main();
