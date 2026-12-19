import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { comparisonBudget, PREPARED_EDITS } from "@/lib/studio-2-image-providers";
import { geminiCredentialStatus } from "@/server/studio/gemini-image-client";

const FILES: Record<string, string> = {
  "hair-mask": "hair-mask.png",
  "plants-mask": "plants-mask.png",
  "meeting-mask": "meeting-mask.png",
  "product-mask": "product-mask.png",
  "shoes-mask": "shoes-mask.png",
  "pixel-proof": "pixel-proof.png",
  "hair-overlay": "hair-overlay.png",
  "hair-crop": "hair-crop.png",
  "plants-future-zone": "plants-future-zone.png",
  "plants-height-preview": "plants-height-preview.png",
};

export async function GET(request: Request) {
  const asset = new URL(request.url).searchParams.get("asset");
  if (asset) {
    const file = FILES[asset];
    if (!file) return NextResponse.json({ error: "UNKNOWN_ASSET" }, { status: 404 });
    const full = path.join(process.cwd(), ".local-media", "orders", "comparisons", file);
    try {
      const bytes = await readFile(full);
      return new NextResponse(bytes, { headers: { "Content-Type": "image/png", "Cache-Control": "no-store" } });
    } catch {
      return NextResponse.json({ error: "ASSET_MISSING" }, { status: 404 });
    }
  }
  return NextResponse.json({
    credential: geminiCredentialStatus(),
    budget: comparisonBudget(),
    edits: PREPARED_EDITS,
    geminiResult: null,
  });
}
