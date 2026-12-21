import { existsSync, readFileSync } from "node:fs";
import { signReviewToken } from "../src/server/studio/live-notification-store";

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
const token = signReviewToken({
  ownerId: "cmsnergcy0000ih04f3fl6ljp",
  projectId: "cmxuxj6n50001dhoi31whf53v",
  stage: "preproduction",
  version: 11,
});
console.log(token);
console.log(`http://127.0.0.1:3010/studio/app/projects/cmxuxj6n50001dhoi31whf53v/review?stage=preproduction&token=${token}&version=11`);
