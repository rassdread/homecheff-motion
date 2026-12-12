/**
 * Replicate Sonic talking photo. SadTalker cannot find landmarks on the
 * approved stylized characters. Same Replicate account. The finished voice
 * file is reused. HC is charged by the caller only after a video exists.
 */

import sharp from "sharp";
import { persistQuotaCheckedBlob } from "@/server/studio-account/studio-storage-enforcement";
import {
  createReplicatePrediction,
  isReplicateConfigured,
} from "@/server/admin/replicate-client";

const MODEL_PATH = "zf-kbot/sonic";
let cachedVersionId: { id: string; at: number } | null = null;

export function talkingHeadCropRect(
  width: number,
  height: number,
  focus: "upper" | "face" = "upper"
): { left: number; top: number; size: number } {
  const fraction = focus === "face" ? 0.36 : 0.625;
  const topFraction = focus === "face" ? 0.12 : 0.013;
  const size = Math.min(width, height, Math.round(width * fraction));
  const left = Math.max(0, Math.round((width - size) / 2));
  const top = Math.max(0, Math.min(height - size, Math.round(height * topFraction)));
  return { left, top, size };
}

async function resolveSonicVersionId(): Promise<string | null> {
  if (cachedVersionId && Date.now() - cachedVersionId.at < 30 * 60_000) {
    return cachedVersionId.id;
  }
  const token = process.env.REPLICATE_API_TOKEN?.trim();
  if (!token) return null;
  const res = await fetch(`https://api.replicate.com/v1/models/${MODEL_PATH}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) return null;
  const body = (await res.json()) as { latest_version?: { id?: string } };
  const id = body.latest_version?.id?.trim() || null;
  if (id) cachedVersionId = { id, at: Date.now() };
  return id;
}

export async function cropTalkingHeadStill(
  imageUrl: string,
  focus: "upper" | "face" = "upper"
): Promise<Buffer> {
  const response = await fetch(imageUrl);
  if (!response.ok) throw new Error("LIPSYNC_IMAGE_FETCH_FAILED");
  const source = Buffer.from(await response.arrayBuffer());
  const meta = await sharp(source).metadata();
  const width = meta.width ?? 0;
  const height = meta.height ?? 0;
  if (width < 64 || height < 64) throw new Error("LIPSYNC_IMAGE_TOO_SMALL");
  const rect = talkingHeadCropRect(width, height, focus);
  return sharp(source)
    .extract({ left: rect.left, top: rect.top, width: rect.size, height: rect.size })
    .png()
    .toBuffer();
}

export async function startReplicateSonicLipsync(input: {
  ownerId: string;
  projectId: string;
  imageUrl: string;
  audioUrl: string;
  name: string;
}): Promise<{ ok: true; providerJobId: string } | { ok: false; code: string; message: string }> {
  try {
    if (!isReplicateConfigured()) {
      return { ok: false, code: "REPLICATE_NOT_CONFIGURED", message: "Replicate is not configured." };
    }
    const version = await resolveSonicVersionId();
    if (!version) {
      return { ok: false, code: "SONIC_VERSION_UNAVAILABLE", message: "Could not resolve the Sonic model version." };
    }
    const focus = input.name.includes("cheff") ? "face" : "upper";
    const head = await cropTalkingHeadStill(input.imageUrl, focus);
    const storedHead = await persistQuotaCheckedBlob(input.ownerId, {
      pathname: `studio/${input.ownerId}/comedy/${input.projectId}/${input.name}-head.png`,
      body: head,
      contentType: "image/png",
      allowOverwrite: true,
      context: { projectId: input.projectId, uploadTarget: input.name, provider: "replicate" },
    });
    const created = await createReplicatePrediction({
      version,
      input: {
        image: storedHead.url,
        audio: input.audioUrl,
        keep_resolution: true,
        min_resolution: 512,
        inference_steps: 20,
      },
    });
    if (!created.ok) {
      return { ok: false, code: "SONIC_SUBMIT_FAILED", message: created.error };
    }
    return { ok: true, providerJobId: created.prediction.id };
  } catch (error) {
    const message = error instanceof Error ? error.message : "SONIC_FAILED";
    return { ok: false, code: "SONIC_FAILED", message: message.slice(0, 180) };
  }
}
