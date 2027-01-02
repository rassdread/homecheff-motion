import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { authenticatedProjectMediaUrl } from "@/lib/studio-customer-project-view";
import { parseCharacterLooks } from "@/lib/studio-2-character";
import { existingCaptionCues } from "@/lib/studio-live-caption-revision";
import { capabilityHc } from "@/lib/studio-universal-capability-registry";
import { assertRegisteredExecutableCapability } from "@/lib/studio-universal-director";
import { planLiveTimelineEdit } from "@/lib/studio-live-timeline-edit";
import { localMontageMedia } from "@/lib/studio-local-montage-status";
import { parseOwnedMontageSource } from "@/lib/studio-owned-montage";
import { applyEditorCaptionChanges, editorCaptionCues, planEditorTimeline, prepareEditorTimeline,
  type EditorChange, type EditorView, type EditorWork } from "@/lib/studio-production-editor";
import { readLiveProductionState, type LiveProductionState } from "@/server/studio/live-montage-job";
import { privateVersionPlate } from "@/server/studio/owned-media";

const object = (value: unknown) => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
const text = (value: unknown) => typeof value === "string" && value.trim() ? value : null;
const number = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? value : null;
const captionsAvailable = (live: LiveProductionState) => Boolean(live.srt && live.durationSeconds && editorCaptionCues(live).length);

export async function readEditorVersion(ownerId: string, projectId: string, sourceVersion: number) {
  const project = await prisma.animationProject.findFirst({
    where: { ownerId, id: projectId },
    select: {
      title: true, studioHandoffJson: true,
      renderVersions: { where: { status: "completed", finalVideoUrl: { not: null } },
        orderBy: { renderVersionNumber: "desc" },
        select: { isDefault: true, renderVersionNumber: true, finalVideoUrl: true } },
    },
  });
  const row = project?.renderVersions.find((row) => row.renderVersionNumber === sourceVersion);
  if (!project || !row?.finalVideoUrl) return null;
  const source = await prisma.projectRenderVersion.findFirst({
    where: { projectId, project: { ownerId }, status: "completed", renderVersionNumber: sourceVersion },
    select: { settingsSnapshot: true },
  });
  if (!source) return null;
  const live = readLiveProductionState(project.studioHandoffJson);
  const settings = object(source.settingsSnapshot);
  const activeVersion = live?.previewVersion && project.renderVersions.some((row) =>
    row.isDefault && row.renderVersionNumber === live.previewVersion) ? live.previewVersion : null;
  const isLive = Boolean(live && (text(settings.fullUrl) || text(settings.liveMasterUrl)));
  const canEdit = Boolean(isLive && live && activeVersion && ["completed", "awaiting_final_approval"].includes(live.status));
  let timeline: LiveProductionState | null = null;
  if (canEdit && live?.ownedMontage) {
    try { timeline = prepareEditorTimeline(live, sourceVersion, settings); }
    catch { /* An incomplete snapshot is a read-only export. */ }
  }
  const isPrivateExport = (value: unknown) => {
    try {
      const url = new URL(text(value) ?? "");
      return url.protocol === "https:" && url.hostname.endsWith(".private.blob.vercel-storage.com") &&
        url.pathname.startsWith(`/studio/${ownerId}/live/${projectId}/`);
    } catch { return false; }
  };
  const captionSource = canEdit && live && !live.ownedMontage && row.isDefault && live.brandedUrl === settings.brandedUrl &&
    isPrivateExport(settings.brandedUrl) && isPrivateExport(settings.standaloneUrl ?? settings.brandedUrl)
    && captionsAvailable(live) ? live : null;
  return { title: project.title, versions: project.renderVersions.map((row) => row.renderVersionNumber), settings,
    isLive, live, activeVersion, timeline, captionSource };
}

export async function readStudioEditor(ownerId: string, projectId: string, sourceVersion: number): Promise<EditorView | null> {
  const source = await readEditorVersion(ownerId, projectId, sourceVersion);
  if (!source) return null;
  const { activeVersion, settings, timeline, captionSource } = source;
  const saved = object(settings.editableTimeline);
  const from = timeline ?? captionSource;
  const shots = timeline?.shots ?? (Array.isArray(saved.shots) ? saved.shots : []);
  const sceneCharacters = (shot: unknown) => {
    const characters = object(shot).characters;
    return Array.isArray(characters) ? characters.filter((name): name is string => typeof name === "string" && name.length > 0) : [];
  };
  const names = [...new Set(shots.flatMap(sceneCharacters))].slice(0, 48);
  const variations = names.length ? await prisma.studioCharacter.findMany({
    where: { ownerId, name: { in: names, mode: "insensitive" } },
    select: { name: true, appearanceMemory: true },
  }) : [];
  const sceneHasSource = new Set<string>();
  if (timeline) {
    const ids = [...new Set(shots.flatMap((shot) => {
      const pinned = typeof shot.motionUrl === "string" ? parseOwnedMontageSource(shot.motionUrl) : null;
      return pinned ? [pinned.assetId] : [];
    }))];
    if (ids.length) {
      const rows = await prisma.studioLibraryAsset.findMany({ where: { ownerId, id: { in: ids }, deletedAt: null, status: { not: "deleted" } },
        select: { id: true } });
      for (const asset of rows) sceneHasSource.add(asset.id);
    }
  }
  const changesScene = (edit: Parameters<typeof planLiveTimelineEdit>[1]) => {
    if (!timeline) return false;
    const result = planLiveTimelineEdit(timeline, edit);
    return result.ok && result.changed;
  };
  const media = source.isLive ? localMontageMedia(projectId, sourceVersion) : (() => {
    const previewUrl = authenticatedProjectMediaUrl(projectId, sourceVersion)!;
    return { previewUrl, downloadUrl: `${previewUrl}&download=1` };
  })();
  const captions = from ? editorCaptionCues(from) : (() => {
    try { return existingCaptionCues(text(saved.srt) ?? "", number(saved.durationSeconds) ?? 0); }
    catch { return []; }
  })();
  const audio = object(saved.audioLayers);
  const savedStyle = object(saved.styleEdit);
  return {
    projectId, title: text(saved.title) ?? source.title ?? "Productie", version: sourceVersion, activeVersion, versions: source.versions,
    ...media, libraryAssetId: text(settings.editSourceId) ?? text(settings.editorAssetId) ?? undefined, editable: timeline ? "timeline" : captionSource ? "captions" : "view",
    scenes: shots.flatMap((raw, index) => {
      const shot = object(raw);
      const seconds = number(shot.seconds);
      if (!seconds || seconds < 0) return [];
      const scene = index + 1;
      const asset = typeof shot.motionUrl === "string" ? parseOwnedMontageSource(shot.motionUrl)?.assetId : null;
      const effects = (timeline?.sfxCues ?? (Array.isArray(saved.sfxCues) ? saved.sfxCues : [])).flatMap((raw) => {
        const cue = object(raw);
        if (cue.shotId !== shot.id) return [];
        return [{ label: text(cue.label) ?? "Geluidseffect", offsetSeconds: number(cue.offsetSeconds) ?? 0,
          durationSeconds: number(cue.durationSeconds) ?? 0, volume: number(cue.volume) ?? 0 }];
      });
      const replace = timeline && asset && sceneHasSource.has(asset) ? timeline.shots.flatMap((candidate, i) => {
        const pinned = parseOwnedMontageSource(candidate.motionUrl ?? "");
        return i !== index && pinned && sceneHasSource.has(pinned.assetId) && changesScene({ kind: "replace", scene, source: i + 1 })
          ? [i + 1] : [];
      }) : [];
      const characters = sceneCharacters(shot);
      return [{
        seconds, characters, variants: characters.flatMap((character) => {
          const row = variations.find((option) => option.name.toLowerCase() === character.toLowerCase());
          const looks = row ? parseCharacterLooks(row.appearanceMemory).looks
            .filter((look) => look.status === "approved" || (look.isDefault && look.status == null)).map((look) => look.name) : [];
          return looks.length ? [{ character, looks }] : [];
        }),
        video: asset && sceneHasSource.has(asset) ? `/api/studio/library/media/${encodeURIComponent(asset)}` : null,
        image: scene <= 99 && privateVersionPlate(ownerId, shot.plateUrl)
          ? `/api/studio/owned-media?projectId=${encodeURIComponent(projectId)}&kind=live-version-plate&id=${sourceVersion}-${scene}` : null,
        transition: text(shot.transitionType),
        speaker: text(shot.speaker), speech: text(shot.speech),
        hasVoice: Boolean(shot.speechUrl || (Array.isArray(shot.speechTurnUrls) && shot.speechTurnUrls.length)), hasClipAudio: shot.embeddedAudio === true,
        effects, replace, trim: changesScene({ kind: "trim", scene, seconds: 1 / 24 }),
        voice: timeline?.shots.flatMap((_, i) => i !== index && changesScene({ kind: "voice", scene, source: i + 1 }) ? [i + 1] : []) ?? [],
        hadEffects: changesScene({ kind: "sfx", scene }),
      }];
    }),
    captions, subtitleScale: captions.length ? number(from?.styleEdit?.subtitleScale ?? savedStyle.subtitleScale) ?? 1 : null,
    endCard: timeline || saved.endCard === true || settings.endCard === true ? {
      text: text(timeline?.localEndCardText ?? saved.endCardText), seconds: number(timeline?.localEndCardSeconds ?? saved.endCardSeconds),
      editable: Boolean(timeline),
    } : null,
    followCta: text(timeline?.followCtaText ?? saved.followCtaText),
    branding: timeline || object(saved.format).branding === "studio" ? "HomeCheff Studio" : null,
    music: (timeline?.standaloneMusicUrl || saved.standaloneMusicUrl || settings.standaloneMusicUrl) ? {
      title: text(object(timeline?.music ?? saved.music).title), volume: number(timeline?.audioLayers?.standaloneMusicVolume ?? audio.standaloneMusicVolume),
      editable: Boolean(timeline && (changesScene({ kind: "music", change: "zachter" }) ||
        changesScene({ kind: "music", change: "harder" }) || changesScene({ kind: "music", change: "weg" }))),
    } : null,
  };
}

export function editorHc(mode: "timeline" | "captions") {
  const hc = capabilityHc(assertRegisteredExecutableCapability(mode === "timeline" ? "montage_local" : "text_layers_local"));
  if (hc == null) throw new Error("FREE_MONTAGE_PRICE_REQUIRED");
  return hc;
}

function description(edit: EditorChange): string {
  switch (edit.kind) {
    case "replace": return `Beeld van scène ${edit.scene} vervangen door beeld uit scène ${edit.source}`;
    case "voice": return `Stemopname uit scène ${edit.source} hergebruiken`;
    case "move": return `Scène ${edit.scene} vóór scène ${edit.before} plaatsen`;
    case "trim": return `Scène ${edit.scene} inkorten`;
    case "sfx": return `Effecten in scène ${edit.scene} verwijderen`;
    case "music": return edit.change === "weg" ? "Achtergrondmuziek verwijderen" : `Achtergrondmuziek ${edit.change} zetten`;
    case "end": return "Duur van de eindkaart aanpassen";
    case "endText": return "Tekst op de eindkaart aanpassen";
    case "subtitleScale": return "Grootte van de ondertiteling aanpassen";
    case "caption": return `Ondertitel ${edit.cue + 1} aanpassen`;
  }
}

export function editorQuoteHash(projectId: string, work: EditorWork, hc: number) {
  return createHash("sha256").update(JSON.stringify([projectId, work, hc])).digest("hex");
}

export async function quoteStudioEditor(ownerId: string, projectId: string, work: EditorWork) {
  const source = await readEditorVersion(ownerId, projectId, work.sourceVersion);
  if (!source) throw new Error("PROJECT_NOT_FOUND");
  if (source.activeVersion !== work.activeVersion) throw new Error("STALE_REVIEW_VERSION");
  const mode = source.timeline ? "timeline" : source.captionSource ? "captions" : null;
  if (!mode) throw new Error("TIMELINE_SOURCE_UNAVAILABLE");
  if (source.timeline) planEditorTimeline(source.timeline, work);
  else {
    if (work.changes.some((edit) => edit.kind !== "caption" && edit.kind !== "subtitleScale")) throw new Error("TIMELINE_SOURCE_UNAVAILABLE");
    const scale = work.changes.find((item) => item.kind === "subtitleScale");
    if (!applyEditorCaptionChanges(editorCaptionCues(source.captionSource!), work.changes).changed &&
        (!scale || scale.scale === (source.captionSource?.styleEdit?.subtitleScale ?? 1))) throw new Error("EDITOR_NO_CHANGES");
  }
  const hc = editorHc(mode);
  return { mode, hc, hash: editorQuoteHash(projectId, work, hc), summary: work.changes.map(description) };
}
