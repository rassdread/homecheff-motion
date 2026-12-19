/** Two creative calls. Stops if the next call would pass the remaining $1 pool. */

import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { scenariosVary } from "@/lib/studio-2-customer-memory";
import { interpretCustomerWithModel, interpretationSpend } from "@/server/studio/customer-interpretation";

const envFile = readFileSync(new URL("../.env", import.meta.url), "utf8");
const keyLine = envFile.split("\n").find((line) => line.startsWith("OPENAI_API_KEY="));
if (!keyLine) throw new Error("OPENAI_API_KEY ontbreekt");
process.env.OPENAI_API_KEY = keyLine.slice("OPENAI_API_KEY=".length).trim().replace(/^"|"$/g, "");
process.env.STUDIO_CUSTOMER_LLM = "1";
delete process.env.STUDIO_CUSTOMER_LLM_SIMPLE;
delete process.env.STUDIO_CUSTOMER_LLM_CREATIVE;

const food = "Bedenk drie korte Nederlandse comedy-ideeën voor een volgende aflevering over eten. Elk idee gebruikt een ander komisch mechanisme: bijvoorbeeld een misverstand, droge humor, of een onderbreking. Geen drie variaties waarin iets groot lijkt en klein blijkt. Geen uitgewerkte voorbeeldgrap van mij volgen. Personages mogen nieuw zijn.";
const baker = "Een bakker wil een video van 20 seconden over zijn zuurdesembrood. Bedenk drie inhoudelijk verschillende ideeën. Geen HomeCheff-personages. Geen punchline van mij overnemen.";

async function main(): Promise<void> {
  const before = interpretationSpend();
  if (before.spent > 0.8) {
    console.log(JSON.stringify({ skipped: true, before }));
    return;
  }
  const first = await interpretCustomerWithModel({ message: food, task: "creative", maxOutput: 1400 });
  let foodResult = first;
  let retried = false;
  if (first.turn.source === "llm" && !scenariosVary(first.turn.scenarios).distinct && interpretationSpend().spent < 0.8) {
    retried = true;
    foodResult = await interpretCustomerWithModel({
      message: `${food} De vorige drie leken op elkaar. Lever nu echt drie verschillende mechanismen.`,
      task: "creative",
      maxOutput: 1400,
    });
  }
  const second = await interpretCustomerWithModel({ message: baker, task: "creative", maxOutput: 1200 });
  const path = join(tmpdir(), "homecheff-studio-variation.json");
  const report = {
    before,
    after: interpretationSpend(),
    retried,
    food: { source: foodResult.turn.source, vary: scenariosVary(foodResult.turn.scenarios), usd: foodResult.usage?.usd ?? 0, scenarios: foodResult.turn.scenarios },
    baker: { source: second.turn.source, vary: scenariosVary(second.turn.scenarios), usd: second.usage?.usd ?? 0, scenarios: second.turn.scenarios },
  };
  writeFileSync(path, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({
    spent: report.after.spent,
    retried,
    food: report.food.vary,
    foodSource: report.food.source,
    baker: report.baker.vary,
    bakerSource: report.baker.source,
    foodUsd: report.food.usd,
    bakerUsd: report.baker.usd,
  }, null, 2));
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "onbekende fout";
  console.error(message.replace(/sk-[A-Za-z0-9_-]+/g, "sk-verborgen"));
  process.exitCode = 1;
});
