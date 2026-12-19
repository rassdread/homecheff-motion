/** One retry for the three scenarios. The first call spent its output budget on reasoning. */

import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { interpretCustomerWithModel, interpretationSpend } from "@/server/studio/customer-interpretation";

const envFile = readFileSync(new URL("../.env", import.meta.url), "utf8");
const keyLine = envFile.split("\n").find((line) => line.startsWith("OPENAI_API_KEY="));
if (!keyLine) throw new Error("OPENAI_API_KEY ontbreekt");
process.env.OPENAI_API_KEY = keyLine.slice("OPENAI_API_KEY=".length).trim().replace(/^"|"$/g, "");
process.env.STUDIO_CUSTOMER_LLM = "1";
delete process.env.STUDIO_CUSTOMER_LLM_SIMPLE;
delete process.env.STUDIO_CUSTOMER_LLM_CREATIVE;

const situation = [
  "Schrijf meteen JSON, zonder analyse.",
  "Bedenk drie verschillende korte comedy's van 25 tot 30 seconden.",
  "Reeks van drie tot vijf afleveringen. Elk deel is apart te volgen. Geen lange intro.",
  "Personages: CHEFF, Rasta, Sergio en een nieuwe volwassen vrouwelijke 3D-mascotte DESIGNER met paarse accenten.",
  "DESIGNER is stijlvol, speels, zelfverzekerd en ondernemend, in dezelfde wereld als CHEFF en Rasta.",
  "Dezelfde tuin, bestaande kleding, warme reggae.",
  "Product: handgemaakt decoratief boompje van metaaldraad en kralen in een potje, bij voorkeur met een touwstrikje.",
  "De grap is de onthulling van dat product. Eén sprekend gezicht tegelijk.",
  "Drie scenario's, elk met korte Nederlandse zinnen. Geen kledingregel in de dialoog.",
].join(" ");

async function main(): Promise<void> {
  const reportPath = join(tmpdir(), "homecheff-studio-llm-report.json");
  const existing = JSON.parse(readFileSync(reportPath, "utf8")) as { scenarioRetry?: { source?: string } };
  if (existing.scenarioRetry?.source === "llm") {
    console.log(JSON.stringify({ skipped: true, spent: interpretationSpend() }));
    return;
  }
  const before = interpretationSpend();
  const result = await interpretCustomerWithModel({ message: situation, task: "creative", maxOutput: 2200 });
  const clean = result.turn.scenarios.every((scenario) => scenario.lines.every((line) => !/broek blijft|zolen blijven|witte zool/.test(line.text)));
  const report = JSON.parse(readFileSync(reportPath, "utf8")) as { originalScenarios: unknown; scenarioRetry?: unknown };
  report.scenarioRetry = {
    before,
    after: interpretationSpend(),
    source: result.turn.source,
    model: result.usage?.model ?? null,
    inputTokens: result.usage?.inputTokens ?? 0,
    outputTokens: result.usage?.outputTokens ?? 0,
    cachedTokens: result.usage?.cachedTokens ?? 0,
    reasoningTokens: result.usage?.reasoningTokens ?? 0,
    usd: result.usage?.usd ?? 0,
    ms: result.usage?.ms ?? 0,
    clean,
    count: result.turn.scenarios.length,
    summary: result.turn.summary,
  };
  report.originalScenarios = result.turn.scenarios;
  writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({
    source: result.turn.source,
    count: result.turn.scenarios.length,
    clean,
    usd: result.usage?.usd ?? 0,
    reasoningTokens: result.usage?.reasoningTokens ?? 0,
    outputTokens: result.usage?.outputTokens ?? 0,
    spent: interpretationSpend().spent,
    titles: result.turn.scenarios.map((scenario) => scenario.title),
  }, null, 2));
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "onbekende fout";
  console.error(message.replace(/sk-[A-Za-z0-9_-]+/g, "sk-verborgen"));
  process.exitCode = 1;
});
