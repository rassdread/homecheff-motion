/**
 * One independent creative reading of the short customer sentence.
 * The saved Onder de lampen script is not sent. No video provider is called.
 */
import { readFileSync } from "node:fs";

const envFile = readFileSync(".env", "utf8");
for (const line of envFile.split("\n")) {
  const match = line.match(/^OPENAI_API_KEY=(.*)$/);
  if (match && !process.env.OPENAI_API_KEY) {
    process.env.OPENAI_API_KEY = match[1].trim().replace(/^"|"$/g, "");
  }
}
process.env.STUDIO_CUSTOMER_LLM = "1";

const message = "Maak een vervolg op mijn vorige filmpje. Deze keer met een leuke, aantrekkelijke vrouwelijke designer die ook boompjes verkoopt. Rasta begrijpt natuurlijk weer verkeerd wat voor boompjes ze bedoelt. Zelfde sfeer, ongeveer 30 seconden.";

async function main(): Promise<void> {
  const { interpretationSpend, interpretCustomerWithModel } = await import("../src/server/studio/customer-interpretation");
  const { emptyCustomerMemory } = await import("../src/lib/studio-2-customer-memory");
  const { lampBudgets } = await import("../src/lib/studio-2-offer-math");
  const before = interpretationSpend();
  const memory = emptyCustomerMemory();
  memory.series = {
    ...memory.series,
    title: "Wat mag er eigenlijk op HomeCheff?",
    characters: ["Rasta", "CHEFF", "Sergio"],
    voices: ["Donovan Wilson", "Victor", "Sergio"],
    place: "tuin",
    music: "reggae",
    branding: "HomeCheff-afsluiting",
    episode: 1,
    rejected: ["overdreven grijns", "uitbundige dans"],
    usedJokes: ["GROWN, mon ami"],
    nextLines: [],
  };
  const live = await interpretCustomerWithModel({
    message,
    task: "creative",
    maxOutput: 1400,
    memory,
  });
  const after = interpretationSpend();
  console.log(JSON.stringify({
    budgets: lampBudgets(),
    before,
    stopped: live.stopped,
    live: live.live,
    model: live.usage?.model ?? live.turn.model,
    usage: live.usage,
    after,
    summary: live.turn.summary,
    questions: live.turn.questions,
    scenarios: live.turn.scenarios,
  }, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "failed");
  process.exit(1);
});
