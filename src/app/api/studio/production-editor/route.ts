import { NextResponse } from "next/server";
import { requireActiveUser } from "@/server/auth/permissions";
import { parseEditorWork } from "@/lib/studio-production-editor";
import { enqueueLocalMontage, readLocalMontageJob } from "@/server/studio/local-montage-queue";
import { quoteStudioEditor, readStudioEditor } from "@/server/studio/production-editor";

const noCache = { "Cache-Control": "private, no-store" };
const messages: Record<string, string> = {
  PROJECT_NOT_FOUND: "Deze videoversie is niet beschikbaar.",
  INVALID_MONTAGE_INPUT: "Controleer je wijzigingen en probeer opnieuw.",
  STALE_REVIEW_VERSION: "Er is intussen een nieuwe versie opgeslagen. Open de editor opnieuw om je wijzigingen te beoordelen.",
  TIMELINE_SOURCE_UNAVAILABLE: "Deze combinatie kan niet veilig met de opgeslagen lagen worden opgebouwd. Er is niets gestart.",
  CAPTIONS_SOURCE_MISSING: "Deze ondertitel is niet beschikbaar in de gekozen versie.",
  CAPTION_TEXT_TOO_LONG: "Maak deze ondertitel iets korter.",
  EDITOR_NO_CHANGES: "Er is nog niets gewijzigd.",
  QUOTE_CHANGED: "De offerte is niet meer geldig. Vraag eerst een nieuwe offerte aan.",
  FREE_MONTAGE_PRICE_REQUIRED: "Deze editor mag alleen hergebruik tegen 0 HC uitvoeren. Er is niets gestart.",
};
const json = (body: object, status = 200) => NextResponse.json(body, { status, headers: noCache });
function failure(error: unknown) {
  const reason = error instanceof Error ? error.message : "";
  const code = Object.hasOwn(messages, reason) ? reason : "EDITOR_UNAVAILABLE";
  return json({ ok: false, code, message: messages[code] ?? "Studio kan dit nu niet afronden. Controleer de voortgang of probeer opnieuw." },
    code === "PROJECT_NOT_FOUND" ? 404 : code === "INVALID_MONTAGE_INPUT" ? 400 : code === "EDITOR_UNAVAILABLE" ? 503 : 409);
}
const projectIdValue = (value: unknown) => typeof value === "string" && /^[A-Za-z0-9_-]{1,120}$/.test(value) ? value : null;

export async function GET(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const search = new URL(request.url).searchParams;
  const projectId = projectIdValue(search.get("projectId"));
  const sourceVersion = Number(search.get("version"));
  if (!projectId || !Number.isSafeInteger(sourceVersion) || sourceVersion < 1 || sourceVersion > 2_147_483_647) {
    return failure(new Error("INVALID_MONTAGE_INPUT"));
  }
  try {
    const project = await readStudioEditor(user.id, projectId, sourceVersion);
    if (!project) return failure(new Error("PROJECT_NOT_FOUND"));
    return json({ ok: true, project, job: await readLocalMontageJob(user.id, projectId) });
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  try {
    if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) throw new Error("INVALID_MONTAGE_INPUT");
    const body = await request.json() as { projectId?: unknown; work?: unknown; confirmation?: unknown };
    const projectId = projectIdValue(body?.projectId);
    if (!projectId) throw new Error("INVALID_MONTAGE_INPUT");
    const work = parseEditorWork(body?.work);
    if (body.confirmation === undefined) {
      return json({ ok: true, quote: await quoteStudioEditor(user.id, projectId, work) });
    }
    const confirm = body.confirmation as { hash?: unknown; mode?: unknown } | null;
    if (typeof confirm?.hash !== "string" || !/^[a-f0-9]{64}$/.test(confirm.hash) ||
        (confirm.mode !== "timeline" && confirm.mode !== "captions")) throw new Error("INVALID_MONTAGE_INPUT");
    const result = await enqueueLocalMontage(user.id, projectId, { kind: "editor", work, mode: confirm.mode, quoteHash: confirm.hash });
    return json(result, result.queued ? 202 : 200);
  } catch (error) {
    return failure(error);
  }
}
