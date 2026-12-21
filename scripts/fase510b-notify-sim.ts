import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { prisma } from "../src/lib/prisma";
import { listNotifications, listSimulatedMail, publishStudioNotification } from "../src/server/studio/live-notification-store";
import { shouldSendReadyNotice } from "../src/lib/studio-live-notifications";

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

async function main() {
  loadEnvFile(".env");
  loadEnvFile(".env.local");
  const ownerId = "cmsnergcy0000ih04f3fl6ljp";
  const projectId = "cmxuxj6n50001dhoi31whf53v";
  const blocked = await publishStudioNotification({
    ownerId,
    email: "fase510b-notify@example.test",
    projectId,
    kind: "preproduction_ready",
    eventKey: "fase510b-notify-blocked",
    internalQcPassed: false,
    incomplete: false,
    rejected: false,
    previewVersion: 11,
  });
  const ready = await publishStudioNotification({
    ownerId,
    email: "fase510b-notify@example.test",
    projectId,
    kind: "preproduction_ready",
    eventKey: "fase510b-notify-ready-v11",
    internalQcPassed: true,
    incomplete: false,
    rejected: false,
    previewVersion: 11,
  });
  const again = await publishStudioNotification({
    ownerId,
    email: "fase510b-notify@example.test",
    projectId,
    kind: "preproduction_ready",
    eventKey: "fase510b-notify-ready-v11",
    internalQcPassed: true,
    incomplete: false,
    rejected: false,
    previewVersion: 11,
  });
  const other = await listNotifications("fase510b-other-owner");
  const notes = await listNotifications(ownerId);
  const mail = await listSimulatedMail(ownerId);
  const report = {
    blockedCreated: blocked.created,
    readyCreated: ready.created,
    duplicateCreated: again.created,
    href: ready.notification?.href ?? null,
    versionInHref: Boolean(ready.notification?.href.includes("version=11")),
    projectInHref: Boolean(ready.notification?.href.includes(projectId)),
    notes: notes.length,
    mail: mail.map((item) => ({ to: item.to, simulated: item.simulated, href: item.href })),
    otherOwnerNotes: other.length,
    readyWithoutQc: shouldSendReadyNotice({ kind: "preproduction_ready", internalQcPassed: false, incomplete: false, rejected: false }),
    realMailProvider: Boolean(process.env.RESEND_API_KEY || process.env.SMTP_URL || process.env.EMAIL_SERVER),
    pushTransport: "NOT_IMPLEMENTED_IN_STORE",
  };
  writeFileSync("/tmp/fase510b-reports/notify-sim.json", JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}

void main().finally(() => prisma.$disconnect());
