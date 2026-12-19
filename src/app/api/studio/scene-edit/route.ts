import { NextResponse } from "next/server";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { requireActiveUser } from "@/server/auth/permissions";

export const runtime = "nodejs";

const ROOT = path.join(process.cwd(), ".local-media", "orders", "local-composition", "phase-51f28");
const FILE = path.join(ROOT, "scene.json");

export async function GET() {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  try {
    const body = await readFile(FILE, "utf8");
    return NextResponse.json(JSON.parse(body));
  } catch {
    return NextResponse.json({ scene: null });
  }
}

export async function POST(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const body = await request.json().catch(() => null) as { scene?: unknown } | null;
  if (!body?.scene || typeof body.scene !== "object") return NextResponse.json({ ok: false }, { status: 400 });
  await mkdir(ROOT, { recursive: true });
  await writeFile(FILE, JSON.stringify({ scene: body.scene, savedAt: new Date().toISOString(), providerRequests: 0 }));
  return NextResponse.json({ ok: true, ordered: false });
}
