/**
 * Local plate inspection. Uses the on-device Vision helper when it is available.
 * A missing helper never becomes an automatic pass.
 */

import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { plateQcFromObservation, type PlateObservation, type PlateQcFinding } from "@/lib/studio-live-plate-qc";

function run(command: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { shell: false, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => { stdout += String(chunk); });
    child.stderr.on("data", (chunk) => { stderr += String(chunk); });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve(stdout);
      else reject(new Error(stderr || `VISION_${code}`));
    });
  });
}

export async function observePlateFile(filePath: string): Promise<PlateObservation | null> {
  const helper = path.join(process.cwd(), "scripts", "studio-local-vision.swift");
  try {
    const raw = await run("swift", [helper, filePath]);
    const parsed = JSON.parse(raw) as PlateObservation[];
    return parsed[0] ?? null;
  } catch {
    return null;
  }
}

export async function inspectPlateBytes(input: {
  bytes: Buffer;
  shotId: string;
  expectedHumans: number;
  locationId?: string | null;
  seriesScale?: boolean;
}): Promise<PlateQcFinding[]> {
  const dir = await mkdtemp(path.join(tmpdir(), "hc-plate-qc-"));
  try {
    const filePath = path.join(dir, `${input.shotId}.png`);
    await writeFile(filePath, input.bytes);
    const observation = await observePlateFile(filePath);
    if (!observation) {
      const { inspectPlateProduction } = await import("@/server/studio/live-production-qc");
      return (await inspectPlateProduction(input)).findings;
    }
    return plateQcFromObservation({
      shotId: input.shotId,
      observation,
      expectedHumans: input.expectedHumans,
      locationId: input.locationId,
      seriesScale: input.seriesScale,
      forbiddenOcr: input.locationId && input.locationId !== "living-room" ? ["woonkamer"] : [],
    });
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}
