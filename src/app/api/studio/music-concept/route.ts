import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireActiveUser } from "@/server/auth/permissions";
import { parseSelectedMusic, selectedMusicFromTikTok, type SelectedMusic } from "@/lib/studio-selected-music";
import { searchTrendingCatalog } from "@/lib/tiktok/catalog";
import { tiktokConfigReady } from "@/lib/tiktok/config";
import { planMusicStoryboard, replaceMusicKeepPicture, type MusicStoryboard } from "@/lib/studio-music-storyboard";
import { musicConceptPrompt, type MusicConceptRecord } from "@/lib/studio-music-concept";
import {
  EPISODE_3_CHARACTERS,
  EPISODE_3_TITLE,
  episode3FallbackMusic,
  episode3Request,
  episode3Storyboard,
  episode3Variants,
  isEpisode3Title,
} from "@/lib/studio-episode-3-kerstballen";

export const dynamic = "force-dynamic";

function asMusic(value: unknown): SelectedMusic | null {
  if (!value || typeof value !== "object") return null;
  return parseSelectedMusic(JSON.stringify(value));
}

export async function GET(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const projectId = new URL(request.url).searchParams.get("projectId");
  if (!projectId) {
    const projects = await prisma.animationProject.findMany({
      where: { ownerId: user.id, userPrompt: { startsWith: "creative-preset:music-concept" } },
      orderBy: { updatedAt: "desc" },
      take: 20,
      select: { id: true, title: true, updatedAt: true, studioHandoffJson: true },
    });
    return NextResponse.json({
      ok: true,
      projects: projects.map((project) => ({
        id: project.id,
        title: project.title,
        updatedAt: project.updatedAt,
        concept: project.studioHandoffJson,
      })),
      providerCalls: 0,
      hcReserved: 0,
      hcConsumed: 0,
    });
  }
  const project = await prisma.animationProject.findFirst({
    where: { id: projectId, ownerId: user.id },
    select: { id: true, title: true, studioHandoffJson: true, userPrompt: true },
  });
  if (!project) return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
  return NextResponse.json({ ok: true, project, providerCalls: 0, hcReserved: 0, hcConsumed: 0 });
}

export async function POST(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const body = (await request.json().catch(() => null)) as {
    projectId?: string;
    title?: string;
    request?: string;
    music?: unknown;
    references?: Array<{ kind: string; id: string; name?: string }>;
    platforms?: string[];
    episode3?: boolean;
    variantId?: string;
    keepPicture?: boolean;
    storyboard?: MusicStoryboard;
    manualMarkers?: Array<{ seconds: number; label: string }>;
  } | null;
  const episode3 = body?.episode3 === true;
  const requestedMusic = asMusic(body?.music);
  let music = episode3
    ? (requestedMusic?.title === "A Very Reggae Christmas" ? requestedMusic : episode3FallbackMusic())
    : requestedMusic;
  if (episode3 && tiktokConfigReady()) {
    try {
      const catalog = await searchTrendingCatalog({
        countryCode: "NL",
        genre: "HOLIDAY_MUSIC",
        dateRange: "7DAY",
        query: "A Very Reggae Christmas",
      });
      const track = catalog.tracks.find((item) => /very reggae christmas/i.test(item.title));
      if (track) {
        const clip = track.trendingSongClip ?? track.fullDurationSongClip;
        music = selectedMusicFromTikTok({
          title: track.title,
          artist: track.artist,
          durationSeconds: track.duration,
          clipDurationSeconds: clip?.duration ?? track.duration,
          thumbnailUrl: track.thumbnailUrl,
          previewUrl: clip?.previewUrl || track.previewUrl,
          commercialMusicId: track.commercialMusicId,
          songClipId: clip?.songClipId ?? null,
          clipKind: track.trendingSongClip ? "trending" : "full",
          rankPosition: track.rankPosition,
          countryCode: "NL",
          genre: track.genres[0] ?? "HOLIDAY_MUSIC",
          dateRange: "7DAY",
        });
      }
    } catch {
      music = music ?? episode3FallbackMusic();
    }
  }
  if (!music) return NextResponse.json({ ok: false, error: "music_required" }, { status: 400 });
  const existingId = typeof body?.projectId === "string" ? body.projectId : "";
  const existing = existingId
    ? await prisma.animationProject.findFirst({ where: { id: existingId, ownerId: user.id } })
    : null;
  const existingRecord = existing?.studioHandoffJson as MusicConceptRecord | null;
  const keepEpisode3 = episode3 || Boolean(existingRecord?.variants?.length) || isEpisode3Title(existing?.title);
  const requestText = keepEpisode3 ? episode3Request() : (body?.request?.trim() || existingRecord?.request || "");
  const references = keepEpisode3
    ? EPISODE_3_CHARACTERS.map((item) => ({ kind: "character", id: item.id, name: item.name }))
    : ((body?.references && body.references.length > 0) ? body.references : (existingRecord?.references ?? []));
  const storyboard = body?.storyboard?.scenes
    ? body.storyboard
    : keepEpisode3
      ? episode3Storyboard(music)
      : body?.keepPicture && existingRecord?.storyboard
        ? replaceMusicKeepPicture({ board: existingRecord.storyboard, music, locale: "nl" })
        : planMusicStoryboard({
            music,
            request: requestText || `Maak een video op ${music.title}`,
            characters: references.filter((item) => item.kind === "character").map((item) => item.name || item.id),
            products: references.filter((item) => item.kind === "prop" || item.kind === "image").map((item) => item.name || item.id),
            platforms: body?.platforms ?? ["tiktok"],
            manualMarkers: body?.manualMarkers,
          });
  const variants = keepEpisode3 ? episode3Variants() : existingRecord?.variants;
  if (keepEpisode3 && body?.variantId) {
    const variant = variants?.find((item) => item.id === body.variantId);
    if (variant) {
      storyboard.scenes = storyboard.scenes.map((scene, index) => ({
        ...scene,
        dialogue: variant.script[index] ?? scene.dialogue,
        subtitle: variant.script[index] ?? scene.subtitle,
      }));
    }
  }
  const record: MusicConceptRecord = {
    kind: "music-concept",
    music,
    request: requestText,
    storyboard,
    references,
    variants,
    platforms: body?.platforms ?? ["tiktok"],
    savedAt: new Date().toISOString(),
  };
  const title = body?.title?.trim() || (keepEpisode3 ? EPISODE_3_TITLE : music.title);
  const project = existing
    ? await prisma.animationProject.update({
        where: { id: existing.id },
        data: {
          title,
          studioHandoffJson: record,
          instantOutputDurationSeconds: storyboard.seconds,
        },
      })
    : await prisma.animationProject.create({
        data: {
          ownerId: user.id,
          title,
          status: "draft",
          projectType: "instant_premium",
          userPrompt: musicConceptPrompt(episode3 ? "kerstballen" : music.songClipId || music.libraryAssetId || "session"),
          aspectRatio: "9:16",
          studioHandoffJson: record,
          instantOutputDurationSeconds: storyboard.seconds,
        },
      });
  return NextResponse.json({
    ok: true,
    projectId: project.id,
    concept: record,
    projectUrl: `/studio/app/projects/${project.id}`,
    storyboardUrl: `/studio/app/proposal?musicConcept=${project.id}`,
    providerCalls: 0,
    hcReserved: 0,
    hcConsumed: 0,
  });
}
