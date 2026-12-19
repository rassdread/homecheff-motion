import { NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { requireActiveUser } from "@/server/auth/permissions";

export const runtime = "nodejs";

const ROOT = path.join(process.cwd(), ".local-media", "orders", "local-composition", "phase-51f27");
const FILES = new Set([
  "concept.png",
  "marks.png",
  "height.png",
  "objects.png",
  "interaction.png",
  "phone.png",
  "customer-plain.png",
  "other-product.png",
  "rasta-cut.png",
  "cheff-cut.png",
  "scene.json",
  "dry-run.json",
]);

export async function GET(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const file = new URL(request.url).searchParams.get("file");
  if (!file || !FILES.has(file)) return NextResponse.json({ ok: false }, { status: 404 });
  try {
    const bytes = await readFile(path.join(ROOT, file));
    const type = file.endsWith(".png") ? "image/png" : "application/json";
    return new NextResponse(bytes, { headers: { "Content-Type": type, "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ ok: false, code: "NOT_READY" }, { status: 404 });
  }
}
