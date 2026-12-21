import { readFileSync, writeFileSync } from "node:fs";
import { prisma } from "../src/lib/prisma";
import { readLiveProductionState } from "../src/server/studio/live-montage-job";
import { episode3PhaseBudgets, productionPriceScenarios } from "../src/lib/studio-live-phase-budget";
import { fase57dCostModel } from "../src/lib/studio-live-cost-split";
import { listNotifications, listSimulatedMail, signReviewToken } from "../src/server/studio/live-notification-store";
import { shouldSendReadyNotice } from "../src/lib/studio-live-notifications";

function loadEnvFile(file: string) {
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

async function main() {
  loadEnvFile(".env");
  const project = await prisma.animationProject.findFirst({
    where: { id: "cmxuxj6n50001dhoi31whf53v" },
    select: { studioHandoffJson: true },
  });
  const state = readLiveProductionState(project?.studioHandoffJson);
  const estimated = (state?.providers ?? []).reduce((sum, row) => sum + (row.estimatedUsd ?? 0), 0);
  const actualKnown = (state?.providers ?? []).filter((row) => row.actualUsd != null);
  const actualNull = (state?.providers ?? []).filter((row) => row.actualUsd == null).length;
  const phase = episode3PhaseBudgets();
  const model = fase57dCostModel({
    phaseAEstimatedUsd: 0.9845,
    plateUsd: phase.phaseA.plateUsd,
    speechUsd: phase.phaseA.speechUsd,
    musicUsd: phase.phaseA.audioUsd,
    localQcUsd: phase.phaseA.localQcUsd,
    infraUsd: phase.phaseA.infraUsd,
    multimodalUsd: 0.18,
    blindSetUsd: 0.144,
    laterInspectUsd: 0.024,
    phaseBUsd: phase.phaseB.estimatedUsd,
    repairReserveUsd: phase.phaseC.repairReserveUsd,
  });
  const notes = await listNotifications("cmsnergcy0000ih04f3fl6ljp");
  const mail = await listSimulatedMail("cmsnergcy0000ih04f3fl6ljp");
  const projectNotes = notes.filter((item) => item.projectId === "cmxuxj6n50001dhoi31whf53v");
  const staleToken = signReviewToken({ ownerId: "cmsnergcy0000ih04f3fl6ljp", projectId: "cmxuxj6n50001dhoi31whf53v", stage: "preproduction", version: 6 });
  const report = {
    providerEstimatedUsd: Math.round(estimated * 10000) / 10000,
    actualNullCount: actualNull,
    actualKnownCount: actualKnown.length,
    phase,
    prices: productionPriceScenarios(),
    model,
    notices: projectNotes.map((item) => ({ kind: item.kind, href: item.href, createdAt: item.createdAt, emailSimulated: item.emailSimulated })),
    mail: mail.filter((item) => item.href.includes("cmxuxj6n50001dhoi31whf53v")).slice(0, 5),
    readyWithoutQc: shouldSendReadyNotice({ kind: "preproduction_ready", internalQcPassed: false, incomplete: false, rejected: false }),
    staleToken,
    emailProvider: {
      resend: Boolean(process.env.RESEND_API_KEY),
      smtp: Boolean(process.env.SMTP_URL || process.env.EMAIL_SERVER),
      simulatedOnly: true,
    },
  };
  writeFileSync("/tmp/fase57d-v8/costs-notify.json", JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}

void main().finally(() => prisma.$disconnect());
