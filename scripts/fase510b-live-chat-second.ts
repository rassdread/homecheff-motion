import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fase510bAllows, readFase510bLedger, reserveFase510b, settleFase510b, writeFase510bLedger } from "../src/lib/studio-fase510b-budget";
import { draftFromConversation, filledTemplateHref, type ChatProductionDraft } from "../src/lib/studio-chat-production-draft";
import { creativeUserPrompt } from "../src/lib/studio-chat-creative";
import { planChatDirectorTurn } from "../src/lib/studio-chat-director";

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

const MESSAGES = [
  "Ik heb een kapsalon en wil een korte grappige video voor vaste klanten.",
  "De kapper moet zelf in beeld, realistisch.",
  "Maak de video maximaal 20 seconden.",
  "Akkoord, zet klaar.",
];

async function main() {
  loadEnvFile(".env");
  loadEnvFile(".env.local");
  process.env.STUDIO_CUSTOMER_LLM = "1";
  const { interpretCreativeProduction } = await import("../src/server/studio/customer-interpretation");
  const history: string[] = [];
  let draft: ChatProductionDraft | null = null;
  const turns = [];
  for (const message of MESSAGES) {
    history.push(message);
    const director = planChatDirectorTurn({ message });
    if (director.intent === "accept_prepare") {
      draft = draftFromConversation(history, draft);
      turns.push({ message, live: false, usd: 0, directorIntent: director.intent, prepareTemplate: director.prepareTemplate, draft });
      continue;
    }
    const gate = fase510bAllows(readFase510bLedger(), 0.008, "chat");
    if (!gate.allowed) {
      turns.push({ message, live: false, stopped: gate.reason, remaining: gate.categoryRemainingUsd });
      break;
    }
    const reserved = reserveFase510b(readFase510bLedger(), { purpose: "live-chat", category: "chat", shotId: `kapsalon-${history.length}`, estimatedUsd: 0.008 });
    writeFase510bLedger(reserved.rows);
    const interpreted = await interpretCreativeProduction({ message: creativeUserPrompt(history, draft), earlier: history.slice(0, -1) });
    const measured = interpreted.usage?.usd ?? 0.008;
    writeFase510bLedger(settleFase510b(readFase510bLedger(), measured, interpreted.live ? "ok" : "failed"));
    draft = draftFromConversation(history, draft, interpreted.proposal);
    turns.push({
      message,
      live: interpreted.live,
      model: interpreted.usage?.model ?? null,
      inputTokens: interpreted.usage?.inputTokens ?? 0,
      outputTokens: interpreted.usage?.outputTokens ?? 0,
      usd: measured,
      summary: interpreted.proposal?.summary ?? draft.summary,
      followUpQuestion: interpreted.proposal?.followUpQuestion ?? null,
      scenes: draft.scenes,
      characters: draft.characters,
      missing: draft.missing,
      durationSeconds: draft.durationSeconds,
      templateId: draft.templateId,
      paidStarted: draft.paidStarted,
      directorIntent: director.intent,
      stopped: interpreted.stopped,
    });
  }
  const leak = /kerstboom|oliebol|rasta|designer|cheff|o dennenboom|homecheff-personage/i.test(JSON.stringify(draft));
  const report = {
    turns,
    draft,
    template: draft ? filledTemplateHref(draft) : null,
    leak,
    chatSpentUsd: readFase510bLedger().filter((row) => row.category === "chat").reduce((sum, row) => sum + (row.measuredUsd ?? 0), 0),
  };
  writeFileSync(path.join(process.cwd(), ".local-media", "fase510b", "live-chat", "live-chat-second.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}

void main();
