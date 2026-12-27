/**
 * Live customer interpretation. Off unless STUDIO_CUSTOMER_LLM=1 and a key exist.
 * A failed call stays a failure. It is not replaced by a local sentence.
 * The call does not reserve HC and does not order a video provider.
 */

import {
  customerLlmAllowedFor,
  planCustomerTurn,
  quoteInterpretationUsd,
  selectInterpretationModel,
  studioCapabilityCatalog,
  worstCaseInterpretationUsd,
  type CustomerTurn,
  type InterpretationTask,
} from "@/lib/studio-2-customer-ai";
import { memorySummary, resolveCustomerReference, type CustomerMemory } from "@/lib/studio-2-customer-memory";
import { runOpenAiGated } from "@/server/openai/openai-request-gate";
import { creativeSystemPrompt, parseCreativeModelProposal } from "@/lib/studio-chat-creative";
import type { CreativeModelProposal } from "@/lib/studio-chat-production-draft";
import {
  customerLlmCeilingUsd,
  readCustomerLlmSpend,
  reserveCustomerLlmBudget,
  settleCustomerLlmBudget,
} from "@/server/studio/customer-llm-ledger";

export type InterpretationUsage = {
  model: string;
  inputTokens: number;
  outputTokens: number;
  cachedTokens: number;
  reasoningTokens: number;
  usd: number;
  ms: number;
};

export type LiveInterpretation = {
  turn: CustomerTurn;
  live: boolean;
  usage: InterpretationUsage | null;
  stopped: null | "not-permitted" | "ceiling" | "http" | "parse";
};

export async function interpretationSpend(userId: string, email?: string | null): Promise<{ spent: number; ceiling: number; dailyUsd: number }> {
  const spend = await readCustomerLlmSpend(userId);
  return { spent: spend.totalUsd, ceiling: await customerLlmCeilingUsd(userId, email), dailyUsd: spend.dailyUsd };
}

function failed(message: string, earlier: string[] | undefined, model: string, stopped: LiveInterpretation["stopped"]): LiveInterpretation {
  const turn = planCustomerTurn({ message, earlier });
  turn.source = "llm-failed";
  turn.model = model;
  turn.summary = "Het taalmodel gaf geen bruikbaar voorstel. Er is niets lokaal als geslaagde AI-test ingevuld.";
  turn.patches = [];
  turn.scenarios = [];
  return { turn, live: false, usage: null, stopped };
}

export async function interpretCustomerWithModel(input: {
  message: string;
  earlier?: string[];
  task: InterpretationTask;
  draft?: { musicVolume?: number; subtitle?: string; spoken?: string; versionNumber?: number | null; pinned?: string[] };
  memory?: CustomerMemory;
  maxOutput?: number;
  userId?: string;
  email?: string | null;
  projectId?: string | null;
  requestKey?: string;
}): Promise<LiveInterpretation> {
  if (input.memory) {
    const reference = resolveCustomerReference(input.message, input.memory);
    if (reference.applied || reference.question || reference.adviceOnly) {
      const turn = planCustomerTurn({ message: input.message, earlier: input.earlier, pinned: input.draft?.pinned, memory: input.memory });
      return { turn, live: false, usage: null, stopped: null };
    }
  }
  if (!customerLlmAllowedFor(input.email)) {
    const turn = planCustomerTurn({ message: input.message, earlier: input.earlier, pinned: input.draft?.pinned });
    return { turn, live: false, usage: null, stopped: "not-permitted" };
  }
  const model = selectInterpretationModel(input.task);
  const maxOutput = input.maxOutput ?? 800;
  const worst = input.maxOutput
    ? quoteInterpretationUsd(model.id, input.task === "creative" ? 4000 : 1800, maxOutput, 0)
    : worstCaseInterpretationUsd(input.task);
  if (!input.userId || !input.requestKey) {
    return failed(input.message, input.earlier, model.id, "not-permitted");
  }
  const reserved = await reserveCustomerLlmBudget({ userId: input.userId, requestKey: input.requestKey, worstUsd: worst, email: input.email, projectId: input.projectId, purpose: "customer-interpretation" });
  if (!reserved.ok) {
    const turn = planCustomerTurn({ message: input.message, earlier: input.earlier, pinned: input.draft?.pinned });
    turn.summary = reserved.reason === "duplicate"
      ? turn.summary
      : "Het maandbudget voor de AI-regisseur is bereikt. De Basisassistent blijft beschikbaar. Er is niets besteld.";
    return { turn, live: false, usage: null, stopped: reserved.reason === "duplicate" ? "ceiling" : "ceiling" };
  }
  const allowed = studioCapabilityCatalog().functions.filter((item) => item.executable).map((item) => item.id).join(", ");
  const started = Date.now();
  let response: Response;
  try {
    response = await runOpenAiGated(() => fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: model.id,
        reasoning_effort: input.task === "creative" ? "low" : "none",
        max_completion_tokens: maxOutput,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content: [
              "Je bent de productieregie van HomeCheff Studio. Antwoord uitsluitend met JSON.",
              "Velden: summary, questions, scenarios, patches.",
              "scenarios is een lijst van {title, lines:[{speaker, text}]}. patches is een lijst van {setting, value, scope, character}.",
              `setting mag alleen zijn: ${allowed}.`,
              "Een kleding-, schoen- of gezichtsregel wordt een patch, nooit een dialoogzin.",
              "Zet geen prijs, geen HC en geen providerbestelling. Vraag een gewone klant niet naar modellen of tokens.",
              "Muziek zachter is musicVolume 0.22. Muziek die stopt is timelineCue music-stop. Een stoerdere houding is acting.",
              "Schrijf originele Nederlandse spreektaal als de klant een scenario vraagt. Drie ideeën gebruiken drie verschillende komische mechanismen, niet drie keer dezelfde onthulling. Verzin geen grap die de klant al meestuurde.",
              input.memory ? memorySummary(input.memory) : "",
            ].join(" "),
          },
          {
            role: "user",
            content: [
              input.draft ? `Huidig concept: muziekvolume ${input.draft.musicVolume ?? 1}, ondertitel ${input.draft.subtitle || "geen"}, gesproken ${input.draft.spoken || "geen"}, versie ${input.draft.versionNumber ?? "nieuw"}.` : "",
              input.earlier?.length ? `Eerder:\n${input.earlier.join("\n")}` : "",
              input.message,
            ].filter(Boolean).join("\n"),
          },
        ],
      }),
    }));
  } catch {
    await settleCustomerLlmBudget({ eventId: reserved.eventId, actualUsd: null, failed: true });
    return failed(input.message, input.earlier, model.id, "http");
  }
  const body = await response.json().catch(() => null) as {
    error?: { message?: string };
    choices?: Array<{ message?: { content?: string } }>;
    usage?: { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number }; completion_tokens_details?: { reasoning_tokens?: number } };
  } | null;
  const usage: InterpretationUsage = {
    model: model.id,
    inputTokens: body?.usage?.prompt_tokens ?? 0,
    outputTokens: body?.usage?.completion_tokens ?? 0,
    cachedTokens: body?.usage?.prompt_tokens_details?.cached_tokens ?? 0,
    reasoningTokens: body?.usage?.completion_tokens_details?.reasoning_tokens ?? 0,
    usd: 0,
    ms: Date.now() - started,
  };
  const usageKnown = Boolean(body?.usage);
  usage.usd = usageKnown ? quoteInterpretationUsd(usage.model, usage.inputTokens, usage.outputTokens, usage.cachedTokens) : 0;
  await settleCustomerLlmBudget({
    eventId: reserved.eventId,
    actualUsd: usageKnown ? usage.usd : null,
    failed: !response.ok,
    usage: { model: usage.model, inputTokens: usage.inputTokens, outputTokens: usage.outputTokens, cachedTokens: usage.cachedTokens },
  });
  if (!response.ok || !body?.choices?.[0]?.message?.content) {
    const result = failed(input.message, input.earlier, model.id, "http");
    result.usage = usage;
    result.turn.summary = body?.error?.message ? "Het taalmodel weigerde het verzoek." : result.turn.summary;
    return result;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(body.choices[0].message.content);
  } catch {
    const result = failed(input.message, input.earlier, model.id, "parse");
    result.usage = usage;
    return result;
  }
  const turn = planCustomerTurn({
    message: input.message,
    earlier: input.earlier,
    pinned: input.draft?.pinned,
    modelPayload: parsed,
  });
  turn.source = "llm";
  turn.model = model.id;
  return { turn, live: true, usage, stopped: null };
}

export async function interpretCreativeProduction(input: {
  message: string;
  earlier?: string[];
  userId?: string;
  email?: string | null;
  projectId?: string | null;
  requestKey?: string;
  libraryNote?: string;
}): Promise<{ proposal: CreativeModelProposal | null; live: boolean; usage: InterpretationUsage | null; stopped: LiveInterpretation["stopped"] }> {
  if (!customerLlmAllowedFor(input.email)) {
    return { proposal: null, live: false, usage: null, stopped: "not-permitted" };
  }
  const model = selectInterpretationModel("creative");
  const maxOutput = 2400;
  const worst = quoteInterpretationUsd(model.id, 4000, maxOutput, 0);
  if (!input.userId || !input.requestKey) {
    return { proposal: null, live: false, usage: null, stopped: "not-permitted" };
  }
  const reserved = await reserveCustomerLlmBudget({ userId: input.userId, requestKey: input.requestKey, worstUsd: worst, email: input.email, projectId: input.projectId, purpose: "creative-production" });
  if (!reserved.ok) {
    return { proposal: null, live: false, usage: null, stopped: "ceiling" };
  }
  const started = Date.now();
  let response: Response;
  try {
    response = await runOpenAiGated(() => fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: model.id,
        reasoning_effort: "low",
        max_completion_tokens: maxOutput,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: creativeSystemPrompt() },
          {
            role: "user",
            content: [
              input.libraryNote ?? "",
              input.earlier?.length ? `Eerder:\n${input.earlier.slice(-8).join("\n")}` : "",
              input.message,
            ].filter(Boolean).join("\n"),
          },
        ],
      }),
    }));
  } catch {
    await settleCustomerLlmBudget({ eventId: reserved.eventId, actualUsd: null, failed: true });
    return { proposal: null, live: false, usage: null, stopped: "http" };
  }
  const body = await response.json().catch(() => null) as {
    choices?: Array<{ message?: { content?: string } }>;
    usage?: { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number }; completion_tokens_details?: { reasoning_tokens?: number } };
  } | null;
  const usage: InterpretationUsage = {
    model: model.id,
    inputTokens: body?.usage?.prompt_tokens ?? 0,
    outputTokens: body?.usage?.completion_tokens ?? 0,
    cachedTokens: body?.usage?.prompt_tokens_details?.cached_tokens ?? 0,
    reasoningTokens: body?.usage?.completion_tokens_details?.reasoning_tokens ?? 0,
    usd: 0,
    ms: Date.now() - started,
  };
  const usageKnown = Boolean(body?.usage);
  usage.usd = usageKnown ? quoteInterpretationUsd(usage.model, usage.inputTokens, usage.outputTokens, usage.cachedTokens) : 0;
  await settleCustomerLlmBudget({
    eventId: reserved.eventId,
    actualUsd: usageKnown ? usage.usd : null,
    failed: !response.ok,
    usage: { model: usage.model, inputTokens: usage.inputTokens, outputTokens: usage.outputTokens, cachedTokens: usage.cachedTokens },
  });
  if (!response.ok || !body?.choices?.[0]?.message?.content) {
    return { proposal: null, live: false, usage, stopped: "http" };
  }
  const raw = body.choices[0].message.content;
  try {
    const proposal = parseCreativeModelProposal(JSON.parse(raw));
    return { proposal, live: Boolean(proposal), usage, stopped: proposal ? null : "parse" };
  } catch {
    const recovered = recoverCreativeSummary(raw);
    return { proposal: recovered, live: Boolean(recovered), usage, stopped: recovered ? null : "parse" };
  }
}

function recoverCreativeSummary(raw: string): ReturnType<typeof parseCreativeModelProposal> {
  const match = raw.match(/"summary"\s*:\s*"((?:\\.|[^"\\])*)"/);
  if (!match?.[1]) return null;
  try {
    const summary = JSON.parse(`"${match[1]}"`) as string;
    return parseCreativeModelProposal({ summary });
  } catch {
    return null;
  }
}
