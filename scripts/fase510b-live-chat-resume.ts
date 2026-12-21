/**
 * Resume the live chat practice after the truncated third turn.
 * Continues the same fictional conversation. No paid production.
 */

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  fase510bAllows,
  readFase510bLedger,
  reserveFase510b,
  settleFase510b,
  writeFase510bLedger,
} from "../src/lib/studio-fase510b-budget";
import { draftFromConversation, filledTemplateHref, type ChatProductionDraft, type CreativeModelProposal } from "../src/lib/studio-chat-production-draft";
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

const OUT = path.join(process.cwd(), ".local-media", "fase510b", "live-chat", "live-chat-report.json");

const FIRST_REST = [
  "Gebruik de echte locatie uit mijn foto's.",
  "Maak de tweede scène grappiger.",
  "De eigenaar moet realistisch blijven en de mascottes mogen cartoon zijn.",
  "Laat de laatste zin door een vrouw inspreken.",
  "Maak de video maximaal 35 seconden.",
  "Akkoord, zet klaar.",
];

const SECOND = [
  "Ik heb een kapsalon en wil een korte grappige video voor vaste klanten.",
  "De kapper moet zelf in beeld, realistisch.",
  "Maak de video maximaal 20 seconden.",
  "Akkoord, zet klaar.",
];

async function continueConversation(name: string, prior: string[], rest: string[], draft: ChatProductionDraft | null) {
  const { interpretCreativeProduction } = await import("../src/server/studio/customer-interpretation");
  const history = [...prior];
  const turns = [];
  let current = draft;
  for (const message of rest) {
    history.push(message);
    const director = planChatDirectorTurn({ message });
    if (director.intent === "accept_prepare") {
      current = draftFromConversation(history, current);
      turns.push({
        project: name,
        message,
        live: false,
        model: null,
        inputTokens: 0,
        outputTokens: 0,
        usd: 0,
        summary: current.summary,
        scenes: current.scenes,
        characters: current.characters,
        missing: current.missing,
        durationSeconds: current.durationSeconds,
        visualMix: current.visualMix,
        voices: current.voices,
        templateId: current.templateId,
        paidStarted: current.paidStarted,
        directorIntent: director.intent,
        prepareTemplate: director.prepareTemplate,
        stopped: null,
      });
      continue;
    }
    const reserved = reserveFase510b(readFase510bLedger(), {
      purpose: "live-chat",
      category: "chat",
      shotId: `${name}-${history.length}`,
      estimatedUsd: 0.012,
    });
    if (!reserved.allowed) {
      turns.push({ project: name, message, live: false, stopped: reserved.reason, usd: 0 });
      break;
    }
    writeFase510bLedger(reserved.rows);
    const interpreted = await interpretCreativeProduction({
      message: creativeUserPrompt(history, current),
      earlier: history.slice(0, -1),
    });
    const measured = interpreted.usage?.usd ?? 0.012;
    writeFase510bLedger(settleFase510b(readFase510bLedger(), measured, interpreted.live ? "ok" : "failed"));
    current = draftFromConversation(history, current, interpreted.proposal as CreativeModelProposal | null);
    turns.push({
      project: name,
      message,
      live: interpreted.live,
      model: interpreted.usage?.model ?? null,
      inputTokens: interpreted.usage?.inputTokens ?? 0,
      outputTokens: interpreted.usage?.outputTokens ?? 0,
      cachedTokens: interpreted.usage?.cachedTokens ?? 0,
      reasoningTokens: interpreted.usage?.reasoningTokens ?? 0,
      usd: measured,
      ms: interpreted.usage?.ms ?? 0,
      summary: interpreted.proposal?.summary ?? current.summary,
      followUpQuestion: interpreted.proposal?.followUpQuestion ?? null,
      scenes: current.scenes,
      characters: current.characters,
      missing: current.missing,
      durationSeconds: current.durationSeconds,
      visualMix: current.visualMix,
      voices: current.voices,
      templateId: current.templateId,
      paidStarted: current.paidStarted,
      directorIntent: director.intent,
      prepareTemplate: director.prepareTemplate,
      stopped: interpreted.stopped,
    });
  }
  return { turns, draft: current, history };
}

async function main() {
  loadEnvFile(".env");
  loadEnvFile(".env.local");
  process.env.STUDIO_CUSTOMER_LLM = "1";
  const previous = JSON.parse(readFileSync(OUT, "utf8")) as {
    firstTurns: unknown[];
    firstDraft: ChatProductionDraft;
  };
  const first = await continueConversation(
    "oliebollen",
    ["Ik heb een oliebollenkraam en wil een grappige kerstvideo waarin klanten langskomen.", "Ik wil dat de eigenaar zelf in beeld komt."],
    FIRST_REST,
    previous.firstDraft,
  );
  const remaining = fase510bAllows(readFase510bLedger(), 0.048, "chat");
  const second = remaining.allowed
    ? await continueConversation("kapsalon", [], SECOND, null)
    : { turns: [], draft: null, history: [] };
  const leakText = JSON.stringify(second.draft ?? {});
  const report = {
    resumed: true,
    firstTurns: [...previous.firstTurns, ...first.turns],
    firstDraft: first.draft,
    firstTemplate: first.draft ? filledTemplateHref(first.draft) : null,
    secondTurns: second.turns,
    secondDraft: second.draft,
    secondTemplate: second.draft ? filledTemplateHref(second.draft) : null,
    secondLeak: /kerstboom|oliebol|rasta|designer|cheff|o dennenboom/i.test(leakText),
    chatSpentUsd: readFase510bLedger().filter((row) => row.category === "chat").reduce((sum, row) => sum + (row.measuredUsd ?? 0), 0),
  };
  writeFileSync(OUT.replace("live-chat-report.json", "live-chat-resume.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}

void main();
