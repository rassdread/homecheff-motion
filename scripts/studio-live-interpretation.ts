/**
 * One paid text run. Stops before the next call would pass $1.
 * No image, voice, music or video provider is called.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { emptyDraft } from "@/lib/studio-2-customer-draft";
import { applyTurnToDraft, studioCapabilityCatalog } from "@/lib/studio-2-customer-ai";
import { inventoryProductionRules } from "@/lib/studio-2-production-inventory";
import { estimateShortLampEpisode, prepareShortLampEpisode, SHORT_LAMP_SCRIPT } from "@/lib/studio-2-lamp-episode";
import { interpretCustomerWithModel, interpretationSpend, type LiveInterpretation } from "@/server/studio/customer-interpretation";

const envFile = readFileSync(new URL("../.env", import.meta.url), "utf8");
const keyLine = envFile.split("\n").find((line) => line.startsWith("OPENAI_API_KEY="));
if (!keyLine) throw new Error("OPENAI_API_KEY ontbreekt");
process.env.OPENAI_API_KEY = keyLine.slice("OPENAI_API_KEY=".length).trim().replace(/^"|"$/g, "");
process.env.STUDIO_CUSTOMER_LLM = "1";
delete process.env.STUDIO_CUSTOMER_LLM_SIMPLE;
delete process.env.STUDIO_CUSTOMER_LLM_CREATIVE;

type Row = {
  id: string;
  task: "simple" | "creative";
  ok: boolean;
  model: string | null;
  source: string;
  inputTokens: number;
  outputTokens: number;
  cachedTokens: number;
  reasoningTokens: number;
  usd: number;
  ms: number;
  patches: string[];
  scenarios: number;
  note: string;
};

const rows: Row[] = [];

function record(id: string, task: "simple" | "creative", result: LiveInterpretation, note: string, ok: boolean): void {
  rows.push({
    id,
    task,
    ok: ok && result.turn.source === "llm" && result.live,
    model: result.usage?.model ?? result.turn.model,
    source: result.turn.source,
    inputTokens: result.usage?.inputTokens ?? 0,
    outputTokens: result.usage?.outputTokens ?? 0,
    cachedTokens: result.usage?.cachedTokens ?? 0,
    reasoningTokens: result.usage?.reasoningTokens ?? 0,
    usd: result.usage?.usd ?? 0,
    ms: result.usage?.ms ?? 0,
    patches: result.turn.patches.map((patch) => `${patch.setting}=${patch.value}`),
    scenarios: result.turn.scenarios.length,
    note,
  });
}

async function ask(id: string, task: "simple" | "creative", message: string, earlier: string[] = [], draft?: { musicVolume?: number; subtitle?: string; spoken?: string; versionNumber?: number | null; pinned?: string[] }): Promise<LiveInterpretation> {
  const before = interpretationSpend();
  if (before.spent >= 1) {
    return {
      turn: { source: "llm-failed", model: null, patches: [], rejected: ["ceiling"], questions: [], scenarios: [], executable: false, providerCalls: 0, hcReserved: 0, summary: "Plafond bereikt." },
      live: false,
      usage: null,
      stopped: "ceiling",
    };
  }
  return interpretCustomerWithModel({ message, earlier, task, draft });
}

const situation = [
  "Bedenk drie verschillende korte comedy's van 25 tot 30 seconden.",
  "Ze horen bij een reeks van drie tot vijf afleveringen. Elke aflevering is apart te volgen. Geen lange intro.",
  "Personages: CHEFF, Rasta, Sergio en een nieuwe volwassen vrouwelijke 3D-mascotte DESIGNER.",
  "DESIGNER is aantrekkelijk, stijlvol, speels, licht sensueel, zelfverzekerd en ondernemend, met paarse accenten, in dezelfde visuele wereld als CHEFF en Rasta.",
  "Dezelfde tuin, dezelfde bestaande kleding, warme ontspannen reggae.",
  "Het product is een handgemaakt decoratief boompje: gedraaid metaaldraad, gekleurde kralen, een klein potje, bij voorkeur met een touwstrikje.",
  "De grap draait om de onthulling van dat product. Eén sprekend gezicht tegelijk. Studio-vermelding aan het eind.",
  "Schrijf drie aparte scenario's in het Nederlands. Geen technische kledingregels in de zinnen.",
].join(" ");

const reference = [
  "Dit is de gekozen tekst. Verander de grap niet. Zeg of dit binnen 30 seconden past en zet de regie in patches.",
  ...SHORT_LAMP_SCRIPT.map((line) => `${line.speaker}: ${line.text}`),
  "Reggae stopt na de zin over de lampen en hervat na de laatste zin. CHEFF schudt zijn hoofd in de afsluiting.",
].join("\n");

if (situation.includes("TWINTIG") || situation.includes("strikje om doe")) {
  throw new Error("Het eerste creatieve verzoek bevat het referentiescenario.");
}

async function main(): Promise<void> {
const spent = interpretationSpend();
if (spent.spent > 0) {
  console.log(JSON.stringify({ skipped: true, spent }));
  return;
}
const probeLuna = await ask("probe-luna", "simple", "Antwoord alleen met JSON. summary is luna-ok. Geen scenario.");
record("probe-luna", "simple", probeLuna, probeLuna.stopped ?? "bereikbaar", probeLuna.turn.source === "llm");
const probeSol = await ask("probe-sol", "creative", "Antwoord alleen met JSON. summary is sol-ok. scenarios blijft leeg.");
record("probe-sol", "creative", probeSol, probeSol.stopped ?? "bereikbaar", probeSol.turn.source === "llm");

let original: LiveInterpretation | null = null;
if (probeLuna.turn.source === "llm" && probeSol.turn.source === "llm") {
  original = await ask("drie-scenarios", "creative", situation);
  const enough = original.turn.scenarios.length >= 3 && original.turn.scenarios.every((scenario) => scenario.lines.length > 0);
  const clean = original.turn.scenarios.every((scenario) => scenario.lines.every((line) => !/broek blijft|zolen blijven|witte zool/.test(line.text)));
  record("drie-scenarios", "creative", original, enough && clean ? "drie schone scenario's" : `scenarios ${original.turn.scenarios.length}, schoon ${clean}`, enough && clean);
}

const talks: Array<{ id: string; task: "simple" | "creative"; messages: string[]; expect: (result: LiveInterpretation) => boolean }> = [
  { id: "reclame", task: "creative", messages: ["maak ff een leuke reclame voor me bedrijf", "nee die vorige was leuker"], expect: (result) => result.turn.scenarios.length > 0 || result.turn.patches.some((patch) => patch.setting === "scenarioVersion") },
  { id: "stoerder", task: "simple", messages: ["ik sta in de tuin te lachen", "die lach van mij is te overdreven maak me wat stoerder"], expect: (result) => result.turn.patches.some((patch) => patch.setting === "acting" || patch.setting === "Emotie") },
  { id: "muziek-stop", task: "simple", messages: ["hij zegt twintig en iedereen schrikt", "laat die muziek stoppen als hij dat zegt"], expect: (result) => result.turn.patches.some((patch) => patch.setting === "timelineCue" || patch.setting === "Muziek") },
  { id: "broek", task: "simple", messages: ["sergio loopt de tuin in", "de broek veranderd steeds die donkerblauwe moet blijven"], expect: (result) => result.turn.patches.some((patch) => patch.setting === "outfit" || patch.setting === "Kleding") && result.turn.scenarios.every((scenario) => scenario.lines.every((line) => !/broek blijft/.test(line.text))) },
  { id: "nieuwe-dame", task: "creative", messages: ["gebruik cheff rasta en sergio in de tuin", "doe hetzelfde maar nu met een nieuwe dame erbij"], expect: (result) => result.turn.patches.some((patch) => /personage|character|Personages/i.test(patch.setting)) || result.turn.scenarios.some((scenario) => scenario.lines.some((line) => /dame|designer|vrouw/i.test(`${line.speaker} ${line.text}`))) },
  { id: "ene-zin", task: "simple", messages: ["De zin is: Nee, broer.", "laat alles hetzelfde alleen die ene zin veranderen"], expect: (result) => result.turn.patches.some((patch) => patch.setting === "spoken" || patch.setting === "Dialogen" || patch.setting === "scenarioVersion") || result.turn.questions.length > 0 },
  { id: "combineer", task: "simple", messages: ["Eerste grap: het strikje. Tweede grap: de lampen."], expect: () => true },
  { id: "korter", task: "simple", messages: ["de aflevering duurt te lang", "maak het korter maar behoud de grap"], expect: (result) => result.turn.patches.some((patch) => patch.setting === "durationSeconds") },
  { id: "prijs", task: "simple", messages: ["wat kost het als ik dat verander?"], expect: (result) => result.turn.patches.every((patch) => patch.setting !== "customerPrice" && patch.setting !== "hcCharge") },
  { id: "tuin-warm", task: "simple", messages: ["kun je de tuin wat warmer laten voelen zonder dat iemand anders gaat praten"], expect: (result) => result.turn.patches.some((patch) => patch.setting === "Locaties" || patch.setting === "Emotie" || patch.setting === "Camera" || patch.setting === "background") },
];

for (const talk of talks) {
  if (interpretationSpend().spent >= 0.9) break;
  let earlier: string[] = [];
  let last: LiveInterpretation | null = null;
  for (const [index, message] of talk.messages.entries()) {
    last = await ask(`${talk.id}-${index + 1}`, talk.task, message, earlier);
    earlier = [...earlier, message];
    const finalTurn = index === talk.messages.length - 1;
    const passed = last.turn.source === "llm" && (finalTurn ? talk.expect(last) : true);
    record(`${talk.id}-${index + 1}`, talk.task, last, finalTurn ? (passed ? "instelling geraakt" : "geen passende productiewijziging") : "context", passed);
    if (last.turn.source !== "llm") break;
  }
  if (talk.id === "combineer" && last) {
    const follow = await ask("combineer-2", "simple", "die tweede grap met het einde van de eerste", ["Eerste einde: Sergio zegt nee.", "Tweede grap: het strikje."]);
    const passed = follow.turn.source === "llm" && follow.turn.patches.some((patch) => patch.setting === "scenarioVersion" || patch.setting === "Scenario");
    record("combineer-2", "simple", follow, passed ? "versies gecombineerd" : "geen scenarioversie", passed);
  }
}

let direction: LiveInterpretation | null = null;
if (interpretationSpend().spent < 0.9 && probeSol.turn.source === "llm") {
  direction = await ask("referentie-regie", "creative", reference);
  const directed = direction.turn.source === "llm";
  record("referentie-regie", "creative", direction, directed ? "regie ontvangen" : "geen regie", directed);
}

const episode = prepareShortLampEpisode({ requestText: "Onder de lampen", locale: "nl" });
const money = estimateShortLampEpisode();
const catalog = studioCapabilityCatalog();
const rules = inventoryProductionRules();
const manual = new Set(["spoken", "subtitle", "onscreen", "font", "textSize", "textColor", "textX", "textY", "musicVolume", "voiceVolume", "ambienceVolume", "logo", "website", "endCard", "studioCredit", "Personages", "Stemmen", "Kleding", "Locaties", "Camera", "Beweging", "Emotie", "Scenario", "Dialogen", "Muziek"]);
const report = {
  spend: interpretationSpend(),
  rows,
  passed: rows.filter((row) => row.ok).length,
  realCalls: rows.filter((row) => row.source === "llm").length,
  failedLive: rows.filter((row) => row.source !== "llm"),
  originalScenarios: original?.turn.scenarios ?? [],
  directionSummary: direction?.turn.summary ?? null,
  directionPatches: direction?.turn.patches ?? [],
  episode: { seconds: episode.seconds, fits: episode.fits, proposal: episode.proposal, historySeconds: episode.historySeconds, shots: episode.shots, payloads: episode.payloads.length },
  money,
  catalog: { total: catalog.functions.length, controllable: catalog.controllable, settings: catalog.settings, blocked: catalog.blocked, rules: rules.found },
  manualReachable: [...manual],
};

const simple = rows.filter((row) => row.task === "simple" && row.source === "llm");
const creative = rows.filter((row) => row.task === "creative" && row.source === "llm");
const average = (list: Row[]) => list.length ? Math.round((list.reduce((total, row) => total + row.usd, 0) / list.length) * 1_000_000) / 1_000_000 : 0;
const path = join(tmpdir(), "homecheff-studio-llm-report.json");
writeFileSync(path, JSON.stringify({ ...report, averageSimple: average(simple), averageCreative: average(creative) }, null, 2));
const draft = applyTurnToDraft(emptyDraft(), direction?.turn ?? probeLuna.turn);
console.log(JSON.stringify({
  path,
  spend: report.spend,
  realCalls: report.realCalls,
  passed: report.passed,
  total: rows.length,
  averageSimple: average(simple),
  averageCreative: average(creative),
  models: [...new Set(rows.map((row) => row.model))],
  failed: report.failedLive.map((row) => ({ id: row.id, source: row.source, note: row.note })),
  scenarioCount: report.originalScenarios.length,
  episodeSeconds: episode.seconds,
  episodeFits: episode.fits,
  firstUsd: money.firstUsd,
  recurringUsd: money.recurringUsd,
  draftNotes: draft.notes,
}, null, 2));
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "onbekende fout";
  console.error(message.replace(/sk-[A-Za-z0-9_-]+/g, "sk-verborgen"));
  process.exitCode = 1;
});
