/**
 * One customer message can change several parts of a production.
 * The script and the cast come from the caller.
 */

import type { AudioEditContext, EditableLine } from "@/lib/studio-2-audio-edit";
import { audioContextFromSpeechProject, buildSpeechOrders, modelRate, quoteSpeechOrders, type SpeechProject } from "@/lib/studio-2-speech-project";

export type RevisionChange = {
  kind: "add-line" | "replace-line" | "replace-word" | "delivery" | "body" | "sound" | "reaction" | "keep" | "subtitle" | "spoken" | "restore" | "undo" | "onscreen";
  local: boolean;
  paid: boolean;
  summary: string;
  target: string;
  value: string;
  costUsd: number;
  lineId?: string;
  afterLineId?: string;
  subtitle?: string;
  role?: "background" | "action" | "causal" | "comic" | "transition" | "speech";
  emotion?: string;
};

export type RevisionPlan = {
  source: "local";
  keepRest: boolean;
  changes: RevisionChange[];
};

const REVISION_CEILING_USD = 0.05;

function costOf(text: string, modelId = "eleven_multilingual_v2"): number {
  return Math.round([...text].length * modelRate(modelId) * 10000) / 10000;
}

function fold(value: string): string {
  return value.toLocaleLowerCase("nl").normalize("NFD").replace(/\p{M}/gu, "");
}

function namesOf(context: AudioEditContext | undefined): string[] {
  const fromLines = (context?.lines ?? []).map((line) => line.speaker);
  return [...new Set([...(context?.cast ?? []), ...fromLines])].sort((left, right) => right.length - left.length);
}

function speakerIn(fragment: string, context: AudioEditContext | undefined): string | null {
  const hay = fold(fragment);
  return namesOf(context).find((name) => hay.includes(fold(name))) ?? null;
}

function namedSpeaker(token: string, context: AudioEditContext | undefined): string | null {
  const exact = namesOf(context).find((name) => fold(name) === fold(token));
  if (exact) return exact;
  const roles = context?.roles?.filter((role) => role.aliases.some((alias) => fold(alias) === fold(token))) ?? [];
  return roles.length === 1 ? roles[0]?.name ?? null : null;
}

function emotionWord(word: string): string {
  const folded = fold(word);
  if (folded.startsWith("verbaasd")) return "verbaasd";
  if (folded.startsWith("enthousiast")) return "enthousiast";
  if (folded.startsWith("nonchalant")) return "nonchalant";
  if (folded.startsWith("zelfverzekerd")) return "zelfverzekerd";
  if (folded.startsWith("droog") || folded.startsWith("droger")) return "droog";
  return folded.replace(/er$/, "");
}

function loose(value: string): string {
  return fold(value).replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
}

function findLine(lines: EditableLine[], phrase: string): EditableLine | undefined {
  const needle = loose(phrase).slice(0, 24);
  if (!needle) return undefined;
  return lines.find((line) => loose(line.text).includes(needle));
}

function capitalize(value: string): string {
  const trimmed = value.trim();
  return trimmed ? trimmed.charAt(0).toLocaleUpperCase("nl") + trimmed.slice(1) : trimmed;
}

function accent(letter: string): string {
  const marks: Record<string, string> = { a: "á", e: "é", i: "í", o: "ó", u: "ú" };
  return marks[letter.toLocaleLowerCase("nl")] ?? letter;
}

function sameSpeechWord(left: string, right: string): boolean {
  const plain = (word: string) => elongateWord(word)?.plain ?? word.replace(/([aeiouy])\1{2,}/gi, "$1");
  return plain(left) === plain(right);
}

function elongateWord(word: string): { spoken: string; plain: string } | null {
  const match = word.match(/^([^aeiouy]*)([aeiouy])([aeiouy])\3{2,}(.*)$/i);
  if (!match) return null;
  const lead = match[1] ?? "";
  const first = match[2] ?? "";
  const vowel = match[3] ?? "";
  const rest = match[4] ?? "";
  return {
    spoken: `${lead}${accent(first)}${accent(vowel).repeat(3)}${rest}`,
    plain: `${lead}${first}${vowel}${rest}`,
  };
}

function spokenClause(raw: string): string {
  return raw.split(/,\s*(?=(?:lekker |een beetje |wat )?(?:beetje|terwijl|droog|zelfverzekerd|nonchalant|sarcastisch|enthousiast))/)[0]?.trim() ?? raw.trim();
}

function formatAdded(spoken: string): string {
  const clean = spoken.trim().replace(/[!.…]+$/g, "");
  if (/^mon dieu\b/i.test(clean)) {
    const rest = clean.replace(/^mon dieu\s*/i, "");
    return `Mon dieu… ${rest}!`;
  }
  return /[!?.…]$/.test(spoken.trim()) ? capitalize(spoken.trim()) : `${capitalize(clean)}!`;
}

function phraseIndex(source: string, phrase: string): number {
  const words = loose(phrase).split(" ").filter(Boolean);
  if (!words.length) return -1;
  const pattern = words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[^a-z0-9]+");
  return fold(source).search(new RegExp(pattern));
}

function replacePhrase(line: EditableLine, nextPhrase: string, previousPhrase: string): string {
  const source = line.text;
  const index = phraseIndex(source, previousPhrase);
  if (index < 0 || fold(source).length !== source.length) return formatAdded(nextPhrase);
  const before = source.slice(0, index);
  const cut = Math.max(before.lastIndexOf("!"), before.lastIndexOf("?"), before.lastIndexOf("."));
  const head = cut >= 0 ? source.slice(0, cut + 1) : "";
  const segment = source.slice(cut + 1);
  const words = nextPhrase.trim().split(/\s+/).filter(Boolean);
  const first = capitalize(words[0] ?? "");
  const tailWords = /,\s*/.test(segment) ? [`${first},`, ...words.slice(1)] : [first, ...words.slice(1)];
  const bang = /!$/.test(source.trim()) ? "!" : "";
  return `${head} ${tailWords.join(" ")}${bang}`.replace(/\s+/g, " ").trim();
}

function extendLine(existing: string, request: string): { spoken: string; subtitle: string } {
  const existingWords = loose(existing).split(" ").filter(Boolean);
  const requestWords = loose(request).split(" ").filter(Boolean);
  const extra = requestWords.slice(existingWords.length);
  const rendered = extra.map((word) => elongateWord(word) ?? { spoken: word, plain: word });
  const head = existing.replace(/[.!]+$/g, "").trim();
  return {
    spoken: `${head}… ${rendered.map((word) => word.spoken).join(" ")}`.trim(),
    subtitle: `${head}… ${rendered.map((word) => word.plain).join(" ")}`.trim(),
  };
}

function change(partial: RevisionChange): RevisionChange {
  return partial;
}

export function interpretRevision(message: string, context?: AudioEditContext): RevisionPlan | null {
  const text = message.toLocaleLowerCase("nl");
  const lines = context?.lines ?? [];
  const changes: RevisionChange[] = [];
  const missed = text.match(/(?:mis|voeg) ([a-zà-ÿ]+)/);
  const missedName = missed ? speakerIn(missed[1] ?? "", context) : null;

  const added = text.match(/na ([^.]+?) zeggen ([^.]+)/);
  if (added) {
    const spoken = formatAdded(spokenClause(added[2] ?? ""));
    const anchor = findLine(lines, added[1] ?? "");
    const mentionAt = text.indexOf(added[0] ?? "");
    const speaker = missedName ?? speakerIn(message.slice(0, Math.max(0, mentionAt)), context) ?? speakerIn(added[0] ?? "", context) ?? "nieuwe spreker";
    const alreadySpoken = lines.some((line) => {
      const current = loose(line.text);
      const next = loose(spoken);
      const shorter = current.length < next.length ? current : next;
      const longer = current.length < next.length ? next : current;
      return current === next || (shorter.split(" ").length >= 3 && longer.includes(shorter));
    });
    if (!alreadySpoken) changes.push(change({
      kind: "add-line",
      local: false,
      paid: true,
      summary: `Nieuwe zin van ${speaker} na een bestaande regel. Er is niets besteld.`,
      target: speaker,
      value: spoken,
      costUsd: costOf(spoken),
      afterLineId: anchor?.id,
      role: "speech",
    }));
  }

  const instead = text.match(/zeggen ([^.]+?) in plaats van ([^.]+)/);
  if (instead) {
    const previous = findLine(lines, instead[2] ?? "");
    const spoken = previous ? replacePhrase(previous, spokenClause(instead[1] ?? ""), instead[2] ?? "") : formatAdded(spokenClause(instead[1] ?? ""));
    changes.push(change({
      kind: "replace-line",
      local: false,
      paid: true,
      summary: "Eén bestaande zin wordt vervangen. De vorige opname blijft bewaard.",
      target: previous?.speaker ?? speakerIn(text, context) ?? "spreker",
      value: spoken,
      costUsd: costOf(spoken),
      lineId: previous?.id,
      role: "speech",
    }));
  }

  const word = text.match(/van (\w+) het woord (\w+)/);
  if (word) {
    const hits = lines.filter((line) => loose(line.text).includes(word[1] ?? ""));
    const hit = hits.length === 1 ? hits[0] : undefined;
    changes.push(change({
      kind: "replace-word",
      local: hits.length !== 1,
      paid: hits.length === 1,
      summary: hits.length === 1 ? `Alleen het woord ${word[1]} wordt ${word[2]}.` : "Meer dan één zin bevat dat woord. Welke zin moet veranderen?",
      target: hit?.speaker ?? "zin",
      value: `${word[1]} → ${word[2]}`,
      costUsd: hits.length === 1 ? hit?.costUsd || costOf(word[2] ?? "") : 0,
      lineId: hit?.id,
      role: "speech",
    }));
  }

  if (/op het einde zeggen/.test(text)) {
    const raw = spokenClause(text.match(/op het einde zeggen ([^.]+)/)?.[1] ?? "");
    const ownerName = context?.selectedSpeaker;
    const ownerLines = ownerName ? lines.filter((line) => fold(line.speaker) === fold(ownerName)) : [];
    const requestWords = loose(raw).split(" ").filter(Boolean);
    const hit = ownerLines
      .map((line) => ({ line, words: loose(line.text).split(" ").filter(Boolean) }))
      .filter((item) => item.words.length > 0 && item.words.every((word, index) => requestWords[index] === word))
      .sort((left, right) => left.words.length - right.words.length)[0]?.line;
    const extended = hit ? extendLine(hit.text, raw) : { spoken: capitalize(raw), subtitle: raw };
    changes.push(change({
      kind: "replace-line",
      local: false,
      paid: true,
      summary: hit
        ? "De korte slotzin van de spreker wordt langer. De merkzin en de vorige opname blijven staan."
        : "De slotzin wordt voorbereid voor de spreker van dit project.",
      target: hit?.speaker ?? ownerName ?? "ik",
      value: extended.spoken,
      subtitle: extended.subtitle,
      costUsd: costOf(extended.spoken),
      lineId: hit?.id,
      role: "speech",
    }));
  }

  if (/droog|sarcastisch|enthousiaster|langer uitspreken/.test(text)) {
    const delivery = /enthousiaster/.test(text) ? "enthousiaster" : /langer/.test(text) ? "langer" : "droog";
    changes.push(change({ kind: "delivery", local: false, paid: false, summary: "De intonatie verandert mee met de nieuwe opname.", target: speakerIn(text, context) ?? "stem", value: delivery, costUsd: 0, role: "speech" }));
  }
  if (/hoofd schud/.test(text)) {
    changes.push(change({ kind: "body", local: true, paid: false, summary: "Het hoofdschudden blijft een visuele aanwijzing.", target: "lichaam", value: "hoofd schudden", costUsd: 0 }));
  }
  if (/hakken/.test(text) && /niet|bijna niet|te hard|dichterbij/.test(text)) {
    const closer = /dichterbij/.test(text);
    const softer = /te hard/.test(text);
    changes.push(change({
      kind: "sound",
      local: true,
      paid: false,
      role: "action",
      summary: softer ? "De hakken worden zachter." : "De hakken worden luider en komen dichterbij. Muziek en water maken ruimte.",
      target: "hakken",
      value: softer ? "zachter" : closer ? "luider en dichterbij" : "luider",
      costUsd: 0,
    }));
  } else if (/dichterbij/.test(text)) {
    changes.push(change({ kind: "sound", local: true, paid: false, role: "action", summary: "Het geluid komt dichterbij.", target: "geluid", value: "dichterbij", costUsd: 0 }));
  }
  if ((/omkijken|omdraai/.test(text) && /hoor/.test(text)) || /pas omkijken|pas omdraai/.test(text)) {
    changes.push(change({ kind: "reaction", local: true, paid: false, role: "causal", summary: "De persoon draait zich pas om wanneer het geluid hoorbaar is.", target: "reactie", value: "geluid veroorzaakt de draai", costUsd: 0 }));
  }
  if (/reactie op de oven|oven afgaan|schrikt/.test(text)) {
    changes.push(change({ kind: "reaction", local: true, paid: false, role: "causal", summary: "De oven veroorzaakt de reactie.", target: "oven", value: "geluid veroorzaakt de schrik", costUsd: 0 }));
  }
  if (/deurbel/.test(text)) {
    changes.push(change({ kind: "reaction", local: true, paid: false, role: "causal", summary: "De deurbel veroorzaakt de reactie.", target: "deurbel", value: "geluid veroorzaakt de blik", costUsd: 0 }));
  }
  if (/alleen de ondertitel/.test(text)) {
    changes.push(change({ kind: "subtitle", local: true, paid: false, summary: "Alleen de ondertitel verandert. Er komt geen nieuwe stem.", target: "ondertitel", value: "alleen tekst", costUsd: 0 }));
  }
  if (/alleen de gesproken tekst/.test(text)) {
    changes.push(change({ kind: "spoken", local: false, paid: true, summary: "Alleen de gesproken tekst wordt opnieuw voorbereid. Er is niets besteld.", target: "spraak", value: "nieuwe tekst", costUsd: 0 }));
  }
  if (/vorige opname terug/.test(text)) {
    changes.push(change({ kind: "restore", local: true, paid: false, summary: "De vorige opname komt terug. Er wordt niets nieuws besteld.", target: "opname", value: "vorige versie", costUsd: 0 }));
  }
  if (/ongedaan/.test(text)) {
    changes.push(change({ kind: "undo", local: true, paid: false, summary: "De laatste wijziging gaat terug.", target: "versie", value: "ongedaan", costUsd: 0 }));
  }
  if (/haal de muziek/.test(text)) {
    changes.push(change({ kind: "sound", local: true, paid: false, role: "comic", summary: "De muziek gaat weg tijdens de grap.", target: "muziek", value: "weg tijdens de grap", costUsd: 0 }));
  }
  if (/muziek daarna weer/.test(text)) {
    changes.push(change({ kind: "sound", local: true, paid: false, role: "background", summary: "De muziek komt daarna terug.", target: "muziek", value: "daarna terug", costUsd: 0 }));
  }
  if (/eindtekst tijdens/.test(text)) {
    changes.push(change({ kind: "onscreen", local: true, paid: false, summary: "De eindtekst blijft staan tijdens de gesproken afsluiting.", target: "eindtekst", value: "tijdens de stem", costUsd: 0 }));
  }
  if (/verder alles hetzelfde|laat de rest hetzelfde|rest hetzelfde/.test(text)) {
    changes.push(change({ kind: "keep", local: true, paid: false, summary: "De rest blijft zoals hij is.", target: "project", value: "ongewijzigd", costUsd: 0 }));
  }
  if (missedName && !changes.some((item) => item.kind === "add-line" && fold(item.target) === fold(missedName))) {
    changes.push(change({ kind: "add-line", local: false, paid: false, summary: `${missedName} komt erbij. Er is nog geen nieuwe zin besteld.`, target: missedName, value: "toevoegen", costUsd: 0, role: "speech" }));
  }
  for (const order of text.matchAll(/(?:^|\.\s*)(?:die |de )?([a-zà-ÿ]+) moet zeggen ([^.]+)/g)) {
    if (/in plaats van/.test(order[0] ?? "")) continue;
    const speaker = namedSpeaker(order[1] ?? "", context);
    const spoken = formatAdded(spokenClause(order[2] ?? ""));
    if (!speaker) {
      changes.push(change({ kind: "keep", local: true, paid: false, summary: "Welk personage bedoel je? Er is niets besteld.", target: "personage", value: "vraag", costUsd: 0 }));
      continue;
    }
    const own = lines.filter((line) => fold(line.speaker) === fold(speaker));
    const single = own.length === 1 ? own[0] : undefined;
    if (own.length > 1) {
      changes.push(change({ kind: "keep", local: true, paid: false, summary: `Welke zin van ${speaker} moet veranderen? Er is niets besteld.`, target: speaker, value: "vraag", costUsd: 0 }));
    } else {
      changes.push(change({
        kind: single ? "replace-line" : "add-line",
        local: false,
        paid: true,
        summary: single ? `De zin van ${speaker} wordt vervangen. De vorige opname blijft bewaard.` : `Nieuwe zin van ${speaker}. Er is niets besteld.`,
        target: speaker,
        value: spoken,
        costUsd: costOf(spoken),
        lineId: single?.id,
        emotion: /^mon dieu\b/i.test(spoken) ? "nonchalant" : undefined,
        role: "speech",
      }));
    }
  }

  const reaction = text.match(/([a-zà-ÿ]+der) reageren op (?:die |het |de )?([a-z0-9]+)/);
  if (reaction) {
    const hits = lines.filter((line) => loose(line.text).includes(reaction[2] ?? ""));
    const leading = hits.filter((line) => loose(line.text).startsWith(reaction[2] ?? ""));
    const chosen = leading.length === 1 ? leading : hits;
    const hit = chosen.length === 1 ? chosen[0] : undefined;
    const emotion = emotionWord(reaction[1] ?? "");
    changes.push(change({
      kind: "replace-line",
      local: chosen.length !== 1,
      paid: chosen.length === 1,
      summary: chosen.length === 1 ? `Alleen de voordracht van ${hit?.speaker} wordt ${emotion}. De woorden blijven. De vorige opname blijft bewaard.` : "Meer dan één zin past bij die reactie. Welke zin moet veranderen?",
      target: hit?.speaker ?? "zin",
      value: hit?.text ?? "vraag",
      costUsd: chosen.length === 1 ? costOf(hit?.text ?? "") : 0,
      lineId: hit?.id,
      emotion: chosen.length === 1 ? emotion : undefined,
      role: "speech",
    }));
  }

  const plainRequest = text.match(/zeg gewoon ([^.]+)/);
  if (plainRequest && !/op het einde zeggen/.test(text)) {
    const raw = spokenClause(plainRequest[1] ?? "");
    const ownerName = context?.selectedSpeaker;
    const ownerLines = ownerName ? lines.filter((line) => fold(line.speaker) === fold(ownerName)) : [];
    const requestWords = loose(raw).split(" ").filter(Boolean);
    const hit = ownerLines
      .map((line) => ({ line, words: loose(line.text).split(" ").filter(Boolean) }))
      .filter((item) => item.words.length > 0 && item.words.length === requestWords.length && requestWords.every((word, index) => sameSpeechWord(item.words[index] ?? "", word)))
      .sort((left, right) => left.words.length - right.words.length)[0]?.line
      ?? ownerLines
        .map((line) => ({ line, words: loose(line.text).split(" ").filter(Boolean) }))
        .filter((item) => item.words.length > 0 && item.words.every((word, index) => sameSpeechWord(requestWords[index] ?? "", word)))
        .sort((left, right) => left.words.length - right.words.length)[0]?.line;
    const sameWords = Boolean(hit && loose(hit.text).split(" ").filter(Boolean).length === requestWords.length && requestWords.every((word, index) => sameSpeechWord(loose(hit.text).split(" ").filter(Boolean)[index] ?? "", word)));
    const extended = hit && !sameWords ? extendLine(hit.text, raw) : null;
    const spoken = extended?.spoken ?? hit?.text ?? capitalize(raw);
    const subtitle = extended?.subtitle ?? (hit ? hit.text.replace(/[áéíóúàèìòù]/gi, (letter) => ({ á: "a", é: "e", í: "i", ó: "o", ú: "u", à: "a", è: "e", ì: "i", ò: "o", ù: "u" }[letter.toLocaleLowerCase("nl")] ?? letter)).replace(/([aeiou])\1{2,}/gi, "$1") : raw);
    changes.push(change({
      kind: "replace-line",
      local: false,
      paid: true,
      summary: "De uitspraak wordt opnieuw opgenomen. De leesbare ondertitel blijft zonder verlenging. De vorige opname blijft bewaard.",
      target: hit?.speaker ?? ownerName ?? "ik",
      value: spoken,
      subtitle,
      costUsd: costOf(spoken),
      lineId: hit?.id,
      emotion: /droog|zelfverzekerd|nonchalant/.test(text) ? "nonchalant" : "droog",
      role: "speech",
    }));
  }

  const oddWord = text.match(/klinkt ([a-zà-ÿ]+) (?:een beetje |wat )?raar/);
  if (oddWord) {
    changes.push(change({
      kind: "delivery",
      local: true,
      paid: false,
      summary: `De klacht gaat over ${oddWord[1]}. Dat woord blijft normaal gespeld. Een fonetische verlenging op een ander woord is niet de oorzaak.`,
      target: oddWord[1] ?? "woord",
      value: "uitspraak",
      costUsd: 0,
      role: "speech",
    }));
  }

  if (/zo laten/.test(text)) {
    for (const name of ["muziek", "hakken", "water", "deur", "stem"]) {
      if (text.includes(name)) {
        changes.push(change({ kind: "keep", local: true, paid: false, summary: `${name} blijft zoals het nu is.`, target: name, value: "ongewijzigd", costUsd: 0 }));
      }
    }
  }

  if (/drie samenhangende/.test(text) && changes.length === 0) {
    changes.push(change({ kind: "keep", local: true, paid: false, summary: "Welke drie dingen moeten samen veranderen? Er is niets besteld.", target: "project", value: "vraag", costUsd: 0 }));
  }
  if (!changes.length) return null;
  return { source: "local", keepRest: changes.some((item) => item.kind === "keep" && item.value === "ongewijzigd"), changes };
}

export function revisionSpeechCost(plan: RevisionPlan): number {
  const raw = plan.changes.filter((item) => item.paid).reduce((sum, item) => sum + item.costUsd, 0);
  return Math.round(raw * 10000) / 10000;
}

export function preparedSpeechRevision(project: SpeechProject, message: string): SpeechProject | null {
  const plan = interpretRevision(message, audioContextFromSpeechProject(project));
  if (!plan) return null;
  const paid = plan.changes.filter((item) => item.paid && item.kind !== "spoken" && item.value && item.value !== "nieuwe tekst");
  if (!paid.length) return null;
  return {
    ...project,
    versionId: "audio-v2",
    ceilingUsd: REVISION_CEILING_USD,
    liveApproved: false,
    lines: paid.map((item, index) => {
      const voice = project.voices.find((candidate) => fold(candidate.speakerName) === fold(item.target));
      return {
        lineId: item.lineId ?? `added-${voice?.speakerId ?? index}`,
        speakerId: voice?.speakerId ?? "unknown",
        text: item.value,
        emotion: item.lineId && fold(item.target) === fold(project.voices.find((voice) => voice.speakerId === project.ownerSpeakerId)?.speakerName ?? "") && plan.changes.some((delivery) => delivery.kind === "delivery" && delivery.value === "droog") ? "droog" : "helder",
        pace: "natuurlijk",
      };
    }),
  };
}

export function quotedRevision(project: SpeechProject, message: string): { costUsd: number; ceilingUsd: number; withinCeiling: boolean; lineCount: number; liveApproved: false } | null {
  const revision = preparedSpeechRevision(project, message);
  if (!revision) return null;
  const quote = quoteSpeechOrders(buildSpeechOrders(revision), revision.ceilingUsd);
  return {
    costUsd: quote.costUsd,
    ceilingUsd: revision.ceilingUsd,
    withinCeiling: quote.withinCeiling,
    lineCount: revision.lines.length,
    liveApproved: false,
  };
}

export function describeSpeechAccess(input: { email: string; ownerEmail: string }): { code: "OK" | "NOT_YOUR_PROJECT"; message: string } {
  if (input.email !== input.ownerEmail) {
    return { code: "NOT_YOUR_PROJECT", message: "Dit project hoort bij een ander account. Je kunt deze opnames niet afspelen." };
  }
  return { code: "OK", message: "Dit project blijft van dit account, ook na opnieuw inloggen." };
}
