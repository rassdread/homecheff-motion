import { writeFileSync } from "node:fs";
import { quoteAllPresets } from "../src/lib/studio-commercial-quote";
import { usdToEur, ECB_FX_DATE } from "../src/lib/studio-fx";

const rows = quoteAllPresets();
const header = [
  "id",
  "name",
  "category",
  "uploads",
  "generatedImages",
  "reusedImages",
  "scenes",
  "durationSeconds",
  "animationSeconds",
  "lipsyncShots",
  "voiceCharacters",
  "music",
  "baseUsd",
  "realisticUsd",
  "conservativeUsd",
  "realisticEurEcb",
  "advisedHc",
  "indicativeEur",
  "marginAtReferencePack",
  "marginAtStudioGrant",
  "active",
  "fxDate",
].join(",");

const lines = rows.map((row) => [
  row.id,
  JSON.stringify(row.name),
  row.category,
  row.uploads,
  row.generatedImages,
  row.reusedImages,
  row.scenes,
  row.durationSeconds,
  row.animationSeconds,
  row.lipsyncShots,
  row.voiceCharacters,
  row.music,
  row.baseUsd,
  row.realisticUsd,
  row.conservativeUsd,
  usdToEur(row.realisticUsd).toFixed(4),
  row.advisedHc,
  row.indicativeEur,
  row.marginAtReferencePack,
  row.marginAtStudioGrant,
  row.active,
  ECB_FX_DATE,
].join(","));

writeFileSync("docs/STUDIO-PRESET-PRIJSVOORSTEL.csv", `${header}\n${lines.join("\n")}\n`);
console.log(`wrote ${rows.length} presets`);
