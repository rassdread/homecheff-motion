/**
 * Isolated local Steve for homecheff_phase4d1.
 * Links the owner's existing comedy files. It does not copy them and does not open production.
 *
 * STEVE_ACTION=dry-run | apply | rollback
 * DATABASE_URL must already point at 127.0.0.1/homecheff_phase4d1.
 */
import { createHash, randomBytes, scryptSync } from "node:crypto";
import { copyFileSync, existsSync, linkSync, mkdirSync, readFileSync, statSync, unlinkSync } from "node:fs";
import path from "node:path";

const database = process.env.DATABASE_URL ?? "";
if (!database.includes("127.0.0.1") && !database.includes("localhost")) {
  throw new Error("LOCAL_DATABASE_REQUIRED");
}
if (!database.includes("homecheff_phase4d1")) {
  throw new Error("LOCAL_DATABASE_REQUIRED");
}

const action = process.env.STEVE_ACTION ?? "apply";
const email = "steve@homecheff.eu";
const centralUserId = "local-steve-homecheff";
const comedyPrompt = "creative-preset:alles-uit-eigen-tuin";
const stemPrompt = "creative-preset:steve-separate-stems";
const marker = "local-steve-import";
const mediaRoot = process.env.HC_ACCEPTANCE_MEDIA_DIR || "/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private";
const repo = process.cwd();

function passwordHash(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function place(ownerId: string, source: string): { storageKey: string; copied: boolean } {
  const ext = (path.extname(source).slice(1).toLowerCase().replace(/[^a-z0-9]/g, "") || "bin");
  const fileName = `${createHash("sha256").update(source).digest("hex")}.${ext}`;
  const dir = path.join(repo, ".local-media", ownerId);
  mkdirSync(dir, { recursive: true });
  const dest = path.join(dir, fileName);
  let copied = false;
  if (!existsSync(dest)) {
    try {
      linkSync(source, dest);
    } catch {
      copyFileSync(source, dest);
      copied = true;
    }
  }
  return { storageKey: `local-media/${ownerId}/${fileName}`, copied };
}

type AssetPlan = {
  slug: string;
  family: string;
  title: string;
  source: string;
  mimeType: string;
};

function readTimeline(): unknown {
  const file = path.join(mediaRoot, "phase4f9/film/timeline.json");
  return JSON.parse(readFileSync(file, "utf8")) as unknown;
}

async function main() {
  const { PrismaClient } = await import("@prisma/client");
  const prisma = new PrismaClient();
  try {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing && existing.role !== "user") throw new Error("CUSTOMER_ROLE_REQUIRED");
  const comedyFile = (name: string) => path.join(mediaRoot, "phase4f9/film", name);
  const versions = [
    { number: 1, file: comedyFile("4f17/definitief.mp4"), note: "4F.17" },
    { number: 2, file: comedyFile("4f18/definitief.mp4"), note: "4F.18 afgekeurde positie op de kraag" },
    { number: 3, file: comedyFile("4f19/definitief.mp4"), note: "4F.19 definitief" },
  ];
  const portraits: AssetPlan[] = [
    { slug: "cheff-master", family: "image", title: "CHEFF", source: path.join(mediaRoot, "sergio-references/HomeCheff-The-Journey-CHEFF-source.jpg"), mimeType: "image/jpeg" },
    { slug: "rasta-master", family: "image", title: "Rasta", source: path.join(mediaRoot, "ref-rasta.png"), mimeType: "image/png" },
    { slug: "sergio-master", family: "image", title: "Sergio", source: path.join(mediaRoot, "sergio-references/sergio-face-master.png"), mimeType: "image/png" },
    { slug: "rasta-kleding", family: "image", title: "Rasta kleding", source: path.join(mediaRoot, "phase4f4m/rasta-outfit.png"), mimeType: "image/png" },
    { slug: "tuin", family: "image", title: "Tuin", source: path.join(mediaRoot, "phase4f9/cheff-garden-plate-v3.png"), mimeType: "image/png" },
    { slug: "logo", family: "brand", title: "HomeCheff-logo", source: path.join(mediaRoot, "phase4f9/film/4f17/parts/logo.png"), mimeType: "image/png" },
    { slug: "sergio-voice", family: "voice", title: "Sergio Nederlands", source: path.join(mediaRoot, "sergio-nl-voice/sergio-nl-training.mp3"), mimeType: "audio/mpeg" },
    { slug: "cheff-line", family: "voice", title: "CHEFF opgenomen regel", source: path.join(mediaRoot, "phase4f9/audio/cheff-produce.mp3"), mimeType: "audio/mpeg" },
    { slug: "rasta-line", family: "voice", title: "Rasta opgenomen regel", source: path.join(mediaRoot, "phase4f9/audio/rasta-grown.mp3"), mimeType: "audio/mpeg" },
    { slug: "reggae", family: "music", title: "Reggae", source: path.join(mediaRoot, "phase4f9/film/reggae-cc0-oga.mp3"), mimeType: "audio/mpeg" },
  ];
  for (const file of [...versions.map((row) => row.file), ...portraits.map((row) => row.source)]) {
    if (!statSync(file).isFile()) throw new Error(`missing ${file}`);
  }
  const stemDir = path.join(repo, ".local-media/creative/cmxoxj28500072jb1lk2bet8y");
  const stemPicture = path.join(stemDir, "picture.mp4");
  const stemVoice = path.join(stemDir, "voice.m4a");
  const stemMusic = path.join(stemDir, "music.m4a");
  const stemVideo = path.join(stemDir, "version-1.mp4");
  for (const file of [stemPicture, stemVoice, stemMusic, stemVideo]) {
    if (!statSync(file).isFile()) throw new Error(`missing ${file}`);
  }

  if (action === "dry-run") {
    console.log(JSON.stringify({
      action,
      database: "homecheff_phase4d1",
      email,
      existingUser: Boolean(existing),
      comedyVersions: versions.map((row) => row.note),
      assets: portraits.map((row) => row.title),
      productionWrite: false,
    }, null, 2));
    return;
  }

  if (action === "rollback") {
    if (!existing) {
      console.log(JSON.stringify({ removedProjects: 0, removedAssets: 0 }));
      return;
    }
    const projects = await prisma.animationProject.findMany({
      where: { ownerId: existing.id, userPrompt: { in: [comedyPrompt, stemPrompt] } },
      select: { id: true },
    });
    const ids = projects.map((row) => row.id);
    if (ids.length) {
      await prisma.projectRenderVersion.deleteMany({ where: { projectId: { in: ids } } });
      await prisma.animationProject.deleteMany({ where: { id: { in: ids } } });
    }
    const assets = await prisma.studioLibraryAsset.findMany({
      where: { ownerId: existing.id, sourceKind: "local_steve_link" },
      select: { id: true, storageKey: true },
    });
    for (const asset of assets) {
      const fileName = asset.storageKey.split("/").pop() ?? "";
      const file = path.join(repo, ".local-media", existing.id, fileName);
      if (fileName && existsSync(file)) unlinkSync(file);
    }
    await prisma.studioLibraryAsset.deleteMany({ where: { ownerId: existing.id, sourceKind: "local_steve_link" } });
    await prisma.studioCharacter.deleteMany({ where: { ownerId: existing.id, continuityNotes: marker } });
    await prisma.studioLocation.deleteMany({ where: { ownerId: existing.id, continuityNotes: marker } });
    await prisma.studioBrandKit.deleteMany({ where: { ownerId: existing.id, description: marker } });
    console.log(JSON.stringify({ removedProjects: ids.length, removedAssets: assets.length, userKept: true, filesKept: mediaRoot }));
    return;
  }

  const user = existing ?? await prisma.user.create({
    data: {
      email,
      role: "user",
      isActive: true,
      centralUserId,
      passwordHash: passwordHash("local-only"),
    },
  });
  if (!existing && user.centralUserId !== centralUserId) throw new Error("STEVE_IDENTITY_MISMATCH");
  await prisma.studioAccount.upsert({
    where: { userId: user.id },
    update: {},
    create: { userId: user.id, accountType: "free", studioPlan: "free", accountStatus: "active" },
  });
  const wallet = await prisma.studioWallet.findUnique({ where: { userId: user.id } });
  if (!wallet) {
    await prisma.studioWallet.create({ data: { userId: user.id, balance: 0 } });
  }

  const previewFor = async (plan: AssetPlan): Promise<string> => {
    const found = await prisma.studioLibraryAsset.findUnique({
      where: { ownerId_sourceKind_sourceId: { ownerId: user.id, sourceKind: "local_steve_link", sourceId: plan.slug } },
    });
    if (found?.previewUrl) return found.previewUrl;
    const stored = place(user.id, plan.source);
    const row = found ?? await prisma.studioLibraryAsset.create({
      data: {
        ownerId: user.id,
        family: plan.family,
        title: plan.title,
        origin: "imported",
        status: "active",
        previewUrl: "",
        downloadUrl: "",
        storageKey: stored.storageKey,
        mimeType: plan.mimeType,
        backingStore: "local_media",
        sourceKind: "local_steve_link",
        sourceId: plan.slug,
        metadataJson: { localSteveImport: true, sourcePath: plan.source, copied: stored.copied },
      },
    });
    const previewUrl = `/api/studio/library/media/${row.id}`;
    if (row.previewUrl !== previewUrl) {
      await prisma.studioLibraryAsset.update({ where: { id: row.id }, data: { previewUrl, downloadUrl: `${previewUrl}?download=1` } });
    }
    return previewUrl;
  };

  const previews: Record<string, string> = {};
  for (const plan of portraits) previews[plan.slug] = await previewFor(plan);

  async function character(name: string, slug: string, imageSlug: string, voice: { enabled: boolean; language: string; profile: string }) {
    const current = await prisma.studioCharacter.findUnique({ where: { ownerId_slug: { ownerId: user.id, slug } } });
    if (current) return current.id;
    const created = await prisma.studioCharacter.create({
      data: {
        ownerId: user.id,
        name,
        slug,
        role: "human",
        referenceImageUrl: previews[imageSlug] ?? "",
        referenceStorageKey: imageSlug,
        voiceEnabled: voice.enabled,
        voiceLanguage: voice.language,
        voiceProfile: voice.profile,
        voiceNotes: "Lokale opname gekoppeld. Geen providerverzoek.",
        continuityNotes: marker,
      },
    });
    return created.id;
  }

  const cheffId = await character("CHEFF", "cheff", "cheff-master", { enabled: true, language: "nl", profile: "recorded-lines" });
  const rastaId = await character("Rasta", "rasta", "rasta-master", { enabled: true, language: "nl", profile: "recorded-lines" });
  const sergioId = await character("Sergio", "sergio", "sergio-master", { enabled: true, language: "nl", profile: "sergio-nl-local" });

  const location = await prisma.studioLocation.findUnique({ where: { ownerId_slug: { ownerId: user.id, slug: "tuin" } } });
  const locationId = location?.id ?? (await prisma.studioLocation.create({
    data: {
      ownerId: user.id,
      name: "Tuin",
      slug: "tuin",
      category: "garden",
      referenceImageUrl: previews.tuin,
      referenceStorageKey: "tuin",
      continuityNotes: marker,
    },
  })).id;

  const brand = await prisma.studioBrandKit.findFirst({ where: { ownerId: user.id, description: marker } });
  const brandId = brand?.id ?? (await prisma.studioBrandKit.create({
    data: {
      ownerId: user.id,
      name: "HomeCheff",
      description: marker,
      kitJson: { logoUrl: previews.logo, website: "homecheff.eu" },
    },
  })).id;

  let stem = await prisma.animationProject.findFirst({ where: { ownerId: user.id, userPrompt: stemPrompt } });
  if (!stem) {
    stem = await prisma.animationProject.create({
      data: {
        ownerId: user.id,
        title: "Rode loper moment",
        status: "completed",
        userPrompt: stemPrompt,
        studioHandoffJson: {
          localSteveImport: true,
          creativeProduction: {
            customerLayers: {
              spoken: "GROWN, mon ami. Niet blown!",
              subtitle: "GROWN, mon ami. Niet blowen!",
              website: "",
              separateAudio: true,
              bakedText: false,
              musicVolume: 1,
              voiceVolume: 1,
              picturePath: stemPicture,
              voicePath: stemVoice,
              musicPath: stemMusic,
            },
            versions: [{ number: 1, path: stemVideo }],
          },
        },
      },
    });
    await prisma.projectRenderVersion.create({
      data: {
        projectId: stem.id,
        renderVersionNumber: 1,
        kind: "initial",
        status: "completed",
        sourceImageSetId: "local-steve-stems",
        isDefault: true,
        finalVideoUrl: `/api/studio/creative-production/media?projectId=${stem.id}&version=1`,
        promptSnapshot: { localSteveImport: true },
        storyboardSnapshot: { spoken: "GROWN, mon ami. Niet blown!", subtitle: "GROWN, mon ami. Niet blowen!" },
        settingsSnapshot: { localSteveImport: true },
        versionNote: "Losse beeld-, stem- en muziekbron",
        completedAt: new Date(),
      },
    });
  }

  let comedy = await prisma.animationProject.findFirst({ where: { ownerId: user.id, userPrompt: comedyPrompt } });
  if (!comedy) {
    const timeline = readTimeline();
    comedy = await prisma.animationProject.create({
      data: {
        ownerId: user.id,
        title: "Alles uit eigen tuin",
        status: "completed",
        userPrompt: comedyPrompt,
        studioHandoffJson: {
          localSteveImport: true,
          creativeProduction: {
            timeline,
            characters: { cheffId, rastaId, sergioId },
            locationId,
            brandId,
            customerLayers: {
              spoken: "GROWN, mon ami. Niet blown!",
              subtitle: "GROWN, mon ami. Niet blowen!",
              website: "",
              separateAudio: false,
              bakedText: true,
              musicVolume: 1,
              picturePath: versions[0].file,
              creditHideAt: 29.125,
            },
            versions: versions.map((row) => ({ number: row.number, path: row.file })),
          },
        },
      },
    });
    for (const row of versions) {
      await prisma.projectRenderVersion.create({
        data: {
          projectId: comedy.id,
          renderVersionNumber: row.number,
          kind: "initial",
          status: "completed",
          sourceImageSetId: "local-steve-comedy",
          isDefault: row.number === 3,
          finalVideoUrl: `/api/studio/creative-production/media?projectId=${comedy.id}&version=${row.number}`,
          promptSnapshot: { localSteveImport: true, note: row.note },
          storyboardSnapshot: { timeline: true },
          settingsSnapshot: { localSteveImport: true, note: row.note },
          versionNote: row.note,
          completedAt: new Date(Date.now() + row.number * 1000),
        },
      });
    }
  }

  const balance = await prisma.studioWallet.findUnique({ where: { userId: user.id }, select: { balance: true } });
  console.log(JSON.stringify({
    userId: user.id,
    email: user.email,
    role: user.role,
    centralUserId: user.centralUserId,
    balance: balance?.balance ?? null,
    comedyId: comedy.id,
    stemId: stem.id,
    characters: { cheffId, rastaId, sergioId },
    locationId,
    brandId,
    productionWrite: false,
  }));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
