import { NextResponse } from "next/server";
import { requireActiveUser } from "@/server/auth/permissions";
import { serializeLibraryAsset } from "@/server/studio-library/serialize";
import { ingestCustomerMedia } from "@/server/studio/studio-2-media-store";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json(
      { code: "FILE_TOO_LARGE", messageNl: "Dit bestand is groter dan de uploadgrens." },
      { status: 413 }
    );
  }
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ code: "MISSING_FILE", messageNl: "Kies een bestand." }, { status: 400 });
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  const result = await ingestCustomerMedia({
    ownerId: user.id,
    fileName: file.name || "bestand",
    bytes,
  });
  if (!result.ok) {
    return NextResponse.json({ code: result.code, messageNl: result.messageNl }, { status: result.status });
  }
  return NextResponse.json({ asset: serializeLibraryAsset(result.asset), reused: result.reused }, { status: result.reused ? 200 : 201 });
}
