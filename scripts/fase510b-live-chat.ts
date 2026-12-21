/**
 * Live intelligent chat practice for phase 5.10B.
 * Process-only STUDIO_CUSTOMER_LLM=1. No paid production. No HC.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  FASE510B_CONSERVATIVE_CHAT_TURN_USD,
  fase510bAllows,
  readFase510bLedger,
  reserveFase510b,
  settleFase510b,
  writeFase510bLedger,
} from "../src/lib/studio-fase510b-budget";
import { draftFromConversation, filledTemplateHref, type ChatProductionDraft } from "../src/lib/studio-chat-production-draft";
import { creativeUserPrompt } from "../src/lib/studio-chat-creative";
import { planChatDirectorTurn } from "../src/lib/studio-chat-director";
import { selectInterpretationModel } from "../src/lib/studio-2-customer-ai";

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

const OUT = path.join(process.cwd(), ".local-media", "fase510b", "live-chat");

const FIRST = [
  "Ik heb een oliebollenkraam en wil een grappige kerstvideo waarin klanten langskomen.",
  "Ik wil dat de eigenaar zelf in beeld komt.",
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

type TurnLog = {
  project: string;
  message: string;
  live: boolean;
  model: string | null;
  inputTokens: number;
  outputTokens: number;
  cachedTokens: number;
  reasoningTokens: number;
  usd: number;
  ms: number;
  summary: string | null;
  followUpQuestion: string | null;
  scenes: number;
  characters: string[];
  missing: string[];
  durationSeconds: number | null;
  visualMix: string | null;
  templateId: string;
  paidStarted: boolean;
  directorIntent: string;
  prepareTemplate: boolean;
  stopped: string | null;
};

async function runConversation(name: string, messages: string[]): Promise<{ turns: TurnLog[]; draft: ChatProductionDraft }> {
  const { interpretCreativeProduction } = await import("../src/server/studio/customer-interpretation");
  const turns: TurnLog[] = [];
  let draft: ChatProductionDraft | null = null;
  const history: string[] = [];
  for (const message of messages) {
    history.push(message);
    const director = planChatDirectorTurn({ message });
    if (director.intent === "accept_prepare") {
      draft = draftFromConversation(history, draft);
      turns.push({
        project: name,
        message,
        live: false,
        model: null,
        inputTokens: 0,
        outputTokens: 0,
        cachedTokens: 0,
        reasoningTokens: 0,
        usd: 0,
        ms: 0,
        summary: draft.summary,
        followUpQuestion: null,
        scenes: draft.scenes.length,
        characters: draft.characters,
        missing: draft.missing,
        durationSeconds: draft.durationSeconds,
        visualMix: draft.visualMix,
        templateId: draft.templateId,
        paidStarted: draft.paidStarted,
        directorIntent: director.intent,
        prepareTemplate: director.prepareTemplate,
        stopped: null,
      });
      continue;
    }
    let ledger = readFase510bLedger();
    const reserved = reserveFase510b(ledger, {
      purpose: "live-chat",
      category: "chat",
      shotId: `${name}-${history.length}`,
      estimatedUsd: 0.012,
    });
    if (!reserved.allowed) {
      turns.push({
        project: name,
        message,
        live: false,
        model: null,
        inputTokens: 0,
        outputTokens: 0,
        cachedTokens: 0,
        reasoningTokens: 0,
        usd: 0,
        ms: 0,
        summary: null,
        followUpQuestion: null,
        scenes: draft?.scenes.length ?? 0,
        characters: draft?.characters ?? [],
        missing: draft?.missing ?? [],
        durationSeconds: draft?.durationSeconds ?? null,
        visualMix: draft?.visualMix ?? null,
        templateId: draft?.templateId ?? "",
        paidStarted: false,
        directorIntent: director.intent,
        prepareTemplate: false,
        stopped: reserved.reason,
      });
      break;
    }
    writeFase510bLedger(reserved.rows);
    const interpreted = await interpretCreativeProduction({
      message: creativeUserPrompt(history, draft),
      earlier: history.slice(0, -1),
    });
    const measured = interpreted.usage?.usd ?? FASE510B_CONSERVATIVE_CHAT_TURN_USD;
    ledger = settleFase510b(readFase510bLedger(), measured, interpreted.live ? "ok" : "failed");
    writeFase510bLedger(ledger);
    draft = draftFromConversation(history, draft, interpreted.proposal);
    turns.push({
      project: name,
      message,
      live: interpreted.live,
      model: interpreted.usage?.model ?? selectInterpretationModel("creative").id,
      inputTokens: interpreted.usage?.inputTokens ?? 0,
      outputTokens: interpreted.usage?.outputTokens ?? 0,
      cachedTokens: interpreted.usage?.cachedTokens ?? 0,
      reasoningTokens: interpreted.usage?.reasoningTokens ?? 0,
      usd: measured,
      ms: interpreted.usage?.ms ?? 0,
      summary: interpreted.proposal?.summary ?? draft.summary,
      followUpQuestion: interpreted.proposal?.followUpQuestion ?? null,
      scenes: draft.scenes.length,
      characters: draft.characters,
      missing: draft.missing,
      durationSeconds: draft.durationSeconds,
      visualMix: draft.visualMix,
      templateId: draft.templateId,
      paidStarted: draft.paidStarted,
      directorIntent: director.intent,
      prepareTemplate: director.prepareTemplate,
      stopped: interpreted.stopped,
    });
    if (!interpreted.live) break;
  }
  if (!draft) draft = draftFromConversation(history, null);
  return { turns, draft };
}

async function main() {
  loadEnvFile(".env");
  loadEnvFile(".env.local");
  process.env.STUDIO_CUSTOMER_LLM = "1";
  mkdirSync(OUT, { recursive: true });
  const model = selectInterpretationModel("creative");
  const key = process.env.OPENAI_API_KEY?.trim();
  let modelAvailable = false;
  if (key) {
    const probe = await fetch(`https://api.openai.com/v1/models/${model.id}`, {
      headers: { Authorization: `Bearer ${key}` },
    });
    modelAvailable = probe.ok;
  }
  const gate = fase510bAllows(readFase510bLedger(), FASE510B_CONSERVATIVE_CHAT_TURN_USD, "chat");
  const first = await runConversation("oliebollen", FIRST);
  const remaining = fase510bAllows(readFase510bLedger(), FASE510B_CONSERVATIVE_CHAT_TURN_USD * 4, "chat");
  const second = remaining.allowed ? await runConversation("kapsalon", SECOND) : { turns: [], draft: draftFromConversation([], null) };
  const leak = /kerstboom|oliebol|rasta|designer|cheff|homecheff-personage|o dennenboom/i.test(JSON.stringify(second.draft));
  const report = {
    model: model.id,
    modelAvailable,
    budgetBefore: gate,
    firstTurns: first.turns,
    firstDraft: first.draft,
    firstTemplate: filledTemplateHref(first.draft),
    secondTurns: second.turns,
    secondDraft: second.draft,
    secondTemplate: second.turns.length ? filledTemplateHref(second.draft) : null,
    secondLeak: leak,
    chatSpentUsd: readFase510bLedger().filter((row) => row.category === "chat").reduce((sum, row) => sum + (row.measuredUsd ?? 0), 0),
    ledger: readFase510bLedger(),
  };
  writeFileSync(path.join(OUT, "live-chat-report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}

void main();
