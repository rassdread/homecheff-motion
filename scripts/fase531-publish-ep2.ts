/**
 * Add a new Onder de lampen version with the product CTA.
 * Previous blobs and versions stay. No credit balance is changed.
 */
import { existsSync, readFileSync } from "node:fs";

function loadEnvFile(file: string) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const index = trimmed.indexOf("=");
    const key = trimmed.slice(0, index).trim();
    let value = trimmed.slice(index + 1).trim();
    if ((value.startsWith("\"") && value.endsWith("\"")) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (!process.env[key]) process.env[key] = value;
  }
}

loadEnvFile(".env");
loadEnvFile(".env.local");

const adminId = "cmsnergcy0000ih04f3fl6ljp";
const steveId = "cmszybweq0000jl046b7qqvt5";
const adminProjectId = "cmxuxflfu0005dhqq9e16he5i";
const steveProjectId = "cmxwnd2m000052jks28mqu4tr";
const dir = ".local-media/fase531/ep2";

async function main() {
  const databaseHost = process.env.DATABASE_URL ? new URL(process.env.DATABASE_URL).host : "missing";
  const { prisma } = await import("../src/lib/prisma");
  const { uploadPublicBlob } = await import("../src/lib/vercel-blob-config");

  async function upload(ownerId: string, projectId: string, name: string, file: string, contentType: string) {
    return uploadPublicBlob({
      pathname: `studio/${ownerId}/live/${projectId}/fase531-${name}`,
      body: readFileSync(file),
      contentType,
      addRandomSuffix: false,
      allowOverwrite: false,
      context: { uploadTarget: "fase531-ep2-product-cta", provider: "vercel_blob" },
    });
  }

  async function nextVersion(projectId: string, ownerId: string) {
    const project = await prisma.animationProject.findFirst({
      where: { id: projectId, ownerId },
      select: { renderVersions: { select: { renderVersionNumber: true } } },
    });
    if (!project) throw new Error(`PROJECT_MISSING_${projectId}`);
    return Math.max(0, ...project.renderVersions.map((row) => row.renderVersionNumber)) + 1;
  }

  async function attach(projectId: string, ownerId: string, version: number, note: string, snapshot: Record<string, unknown>) {
    await prisma.projectRenderVersion.updateMany({
      where: { projectId },
      data: { isDefault: false },
    });
    await prisma.projectRenderVersion.create({
      data: {
        projectId,
        renderVersionNumber: version,
        kind: "revision",
        status: "completed",
        sourceImageSetId: projectId,
        isDefault: true,
        finalVideoUrl: `/api/studio/creative-production/media?projectId=${projectId}&version=${version}`,
        cleanVideoUrl: `/api/studio/creative-production/media?projectId=${projectId}&version=${version}&clean=1`,
        promptSnapshot: { live: true, voice: "denzel-e", cta: "discover-trees" },
        storyboardSnapshot: { title: "Onder de lampen", cta: "discover-trees" },
        settingsSnapshot: snapshot,
        versionNote: note,
        completedAt: new Date(),
      },
    });
  }

  const full = await upload(adminId, adminProjectId, "ep2-product-full.mp4", `${dir}/onder-de-lampen-e-product.mp4`, "video/mp4");
  const master = await upload(adminId, adminProjectId, "ep2-product-master.mp4", `${dir}/onder-de-lampen-e-product-master.mp4`, "video/mp4");
  const mobile = await upload(adminId, adminProjectId, "ep2-product-mobile.mp4", `${dir}/onder-de-lampen-e-product-mobile.mp4`, "video/mp4");
  const last10 = await upload(adminId, adminProjectId, "ep2-product-last10.mp4", `${dir}/onder-de-lampen-e-product-last10.mp4`, "video/mp4");
  const end = await upload(adminId, adminProjectId, "ep2-product-end.jpg", `${dir}/end.jpg`, "image/jpeg");
  const snapshot = {
    liveMasterUrl: full.url,
    fullUrl: full.url,
    importedMasterUrl: full.url,
    brandedUrl: full.url,
    standaloneUrl: full.url,
    archiveUrl: master.url,
    masterUrl: master.url,
    mobileUrl: mobile.url,
    last10Url: last10.url,
    endCardUrl: end.url,
    durationSeconds: 52.388,
    width: 1080,
    height: 1920,
    voice: "denzel-e",
    cta: "discover-trees",
    productUrl: "https://homecheff.eu/product/b0cfeaa5-9978-47cf-b7bd-7a4d2ba0d0e9",
    orderable: false,
    outro: "HomeCheff Official Series Outro v1",
  };
  const adminVersion = await nextVersion(adminProjectId, adminId);
  const steveVersion = await nextVersion(steveProjectId, steveId);
  await attach(adminProjectId, adminId, adminVersion, "Onder de lampen: producttekst ontdek de boompjes. Vorige versie behouden.", snapshot);
  await attach(steveProjectId, steveId, steveVersion, "Onder de lampen: producttekst ontdek de boompjes. Vorige versie behouden.", {
    ...snapshot,
    sourceAdminProjectId: adminProjectId,
    sourceAdminVersion: adminVersion,
  });
  console.log(JSON.stringify({
    databaseHost,
    adminVersion,
    steveVersion,
    full: full.url,
    master: master.url,
    mobile: mobile.url,
    last10: last10.url,
  }, null, 2));
  await prisma.$disconnect();
}

void main().catch(async (error) => {
  console.error(error instanceof Error ? error.message : "PUBLISH_FAILED");
  process.exit(1);
});
