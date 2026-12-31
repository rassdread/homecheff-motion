/**
 * Canonical character identity versus visual, appearance and clothing variants.
 * Existing StudioCharacter records, parent markers and stored looks stay the source of truth.
 */

import { parseCharacterLooks, type StoredLook } from "@/lib/studio-2-character";
import {
  canonicalCharacterName,
  characterPortraitConverted,
  characterVariantKind,
  officialCanonicalCharacterName,
  parentCharacterIdFromRecord,
} from "@/lib/studio-character-production-lock";
import { activeActionHc } from "@/lib/studio-production-price-catalog";
import { LIVE_IMAGE_EDIT_MAX_USD } from "@/lib/studio-cost-estimates";
import { preservesExistingCurlyHair, readCustomerIntent } from "@/lib/studio-2-customer-intent";

export type CharacterIdentityRow = {
  id: string;
  name: string;
  description?: string | null;
  appearanceMemory?: string | null;
  visualKeywords?: string | null;
  parentCharacterId?: string | null;
  referenceImageUrl?: string | null;
  defaultClothing?: string | null;
  voiceProfile?: string | null;
  portraitConverted?: boolean;
  createdAt?: string | null;
};

export type CharacterVariantKind = "original" | "style" | "appearance" | "clothing" | "production";

export type CharacterVariantCandidate = {
  id: string;
  identityId: string;
  identityName: string;
  name: string;
  characterId: string | null;
  assetId: string | null;
  lookId: string | null;
  portraitUrl: string;
  origin: string;
  createdAt: string | null;
  style: string;
  hair: string;
  clothing: string;
  voiceId: string | null;
  approval: "approved" | "candidate" | "archived" | "original";
  isDefault: boolean;
  kind: CharacterVariantKind;
};

export type CharacterIdentityGroup = {
  identityId: string;
  identityName: string;
  voiceId: string | null;
  variants: CharacterVariantCandidate[];
};

export type CharacterVariantFollowUp =
  | "fuller-hair"
  | "change-clothing"
  | "same-person-new-place"
  | "original-voice"
  | "make-cartoon"
  | "previous-video-version"
  | "save-extra-variant"
  | "default-for-business"
  | null;

const STYLE_WORDS = /realistisch|realistic|fotorealist|cartoon|animatie|animated|anime|illustratie|cinematic|cinematisch|3d/i;

export function characterPortraitPath(characterId: string): string {
  return `/api/studio/characters/${characterId}/media?kind=portrait`;
}

export function libraryMediaPath(assetId: string): string {
  return `/api/studio/library/media/${assetId}`;
}

export function identityDisplayName(name: string): string {
  return officialCanonicalCharacterName(name) ?? canonicalCharacterName(name);
}

export function identityGroupId(row: CharacterIdentityRow, rows: CharacterIdentityRow[]): string {
  const parentId = parentCharacterIdFromRecord(row);
  if (parentId && rows.some((item) => item.id === parentId)) return parentId;
  const canonical = identityDisplayName(row.name).toLocaleLowerCase("nl");
  const original = rows.find((item) => {
    if (parentCharacterIdFromRecord(item)) return false;
    if (characterVariantKind(item.name) === "realistic" || characterVariantKind(item.name) === "animated") return false;
    return identityDisplayName(item.name).toLocaleLowerCase("nl") === canonical;
  });
  return original?.id ?? row.id;
}

function voiceIdOf(row: CharacterIdentityRow): string | null {
  return row.voiceProfile?.replace(/^library:/, "").trim() || null;
}

function lookApproval(look: StoredLook): CharacterVariantCandidate["approval"] {
  if (look.status === "archived") return "archived";
  if (look.status === "approved" || look.isDefault) return "approved";
  return "candidate";
}

function lookKind(look: StoredLook): CharacterVariantKind {
  if (STYLE_WORDS.test(`${look.style ?? ""} ${look.name}`)) return "style";
  if (look.hair.trim() && !look.clothing.trim()) return "appearance";
  if (look.clothing.trim()) return "clothing";
  return "appearance";
}

function characterStyle(row: CharacterIdentityRow): string {
  const kind = characterVariantKind(row.name);
  if (kind === "realistic") return "fotorealistisch";
  if (kind === "animated") return "animatie";
  if (/mascot|3d/i.test(`${row.description ?? ""} ${row.visualKeywords ?? ""}`)) return "originele mascotte";
  return "origineel";
}

function characterApproval(row: CharacterIdentityRow): CharacterVariantCandidate["approval"] {
  if (characterVariantKind(row.name) === "original" || characterVariantKind(row.name) === "other") return "original";
  if (row.portraitConverted === true || characterPortraitConverted(row.description)) return "candidate";
  if (/wacht op betaalde goedkeuring/i.test(row.description ?? "")) return "candidate";
  return "candidate";
}

export function collectIdentityVariants(rows: CharacterIdentityRow[]): CharacterIdentityGroup[] {
  const groups = new Map<string, CharacterIdentityGroup>();
  for (const row of rows) {
    const identityId = identityGroupId(row, rows);
    const identity = rows.find((item) => item.id === identityId) ?? row;
    const group = groups.get(identityId) ?? {
      identityId,
      identityName: identityDisplayName(identity.name),
      voiceId: voiceIdOf(identity) ?? voiceIdOf(row),
      variants: [],
    };
    const kind = characterVariantKind(row.name);
    group.variants.push({
      id: row.id,
      identityId,
      identityName: group.identityName,
      name: row.name,
      characterId: row.id,
      assetId: null,
      lookId: null,
      portraitUrl: characterPortraitPath(row.id),
      origin: parentCharacterIdFromRecord(row) ? "stijlvariant van bestaand personage" : "personagerecord",
      createdAt: row.createdAt ?? null,
      style: characterStyle(row),
      hair: "",
      clothing: row.defaultClothing?.trim() || "",
      voiceId: voiceIdOf(row) ?? group.voiceId,
      approval: characterApproval(row),
      isDefault: kind !== "realistic" && kind !== "animated",
      kind: kind === "realistic" || kind === "animated" ? "style" : "original",
    });
    for (const look of parseCharacterLooks(row.appearanceMemory ?? "").looks) {
      if (look.status === "archived") continue;
      const assetId = look.assetId?.trim()
        || look.imageUrl?.match(/\/api\/studio\/library\/media\/([^/?#]+)/)?.[1]
        || null;
      group.variants.push({
        id: `${row.id}:look:${look.id}`,
        identityId,
        identityName: group.identityName,
        name: look.name,
        characterId: row.id,
        assetId,
        lookId: look.id,
        portraitUrl: `/api/studio/characters/${row.id}/media?kind=look&refId=${encodeURIComponent(look.id)}`,
        origin: look.origin?.trim() || "opgeslagen uiterlijke variant",
        createdAt: look.createdAt ?? null,
        style: look.style?.trim() || "uiterlijke variant",
        hair: look.hair,
        clothing: look.clothing,
        voiceId: voiceIdOf(row) ?? group.voiceId,
        approval: lookApproval(look),
        isDefault: look.isDefault === true,
        kind: lookKind(look),
      });
    }
    groups.set(identityId, group);
  }
  return [...groups.values()].map((group) => ({
    ...group,
    variants: group.variants.filter((variant) => variant.portraitUrl),
  }));
}

function identitySearchText(message: string): string {
  return message
    .replace(/\b[\p{L}0-9 .,'-]+ blijven?(?: volledig)? ongewijzigd\.?/giu, " ")
    .replace(/\b[\p{L}0-9 .,'-]+ is goedgekeurd\.?/giu, " ")
    .replace(/\bpas\s+([\p{L}0-9 .'-]+?)\s+aan\b/giu, " $1 ");
}

export function latestReviewLook(group: CharacterIdentityGroup): CharacterVariantCandidate | null {
  const reviews = group.variants.filter((variant) => (
    Boolean(variant.lookId)
    && (/^targeted-review/.test(variant.lookId ?? "") || /ter beoordeling/i.test(variant.name))
  ));
  return reviews.sort((left, right) => (left.createdAt ?? "").localeCompare(right.createdAt ?? "")).at(-1) ?? null;
}

export function latestPortraitReviewLook(group: CharacterIdentityGroup): CharacterVariantCandidate | null {
  const reviews = group.variants.filter((variant) => (
    Boolean(variant.lookId)
    && (/^targeted-review/.test(variant.lookId ?? "") || /ter beoordeling/i.test(variant.name))
    && !/startplaat|eindplaat|rookbedekking|mascotte/i.test(`${variant.name} ${variant.lookId}`)
  ));
  return reviews.sort((left, right) => (left.createdAt ?? "").localeCompare(right.createdAt ?? "")).at(-1) ?? null;
}

export function namedLookFromMessage(group: CharacterIdentityGroup, message: string): CharacterVariantCandidate | null {
  const text = message.toLocaleLowerCase("nl");
  const aliasId = /affiliate-plate-walk|mascotte-startplaat|originele mascotte-startplaat|startplaat mascottes/.test(text)
    ? "affiliate-plate-walk"
    : /affiliate-plate-reveal|fotorealistische eindplaat|gezamenlijke eindplaat|eindplaat/.test(text)
      ? "affiliate-plate-reveal"
      : /affiliate-plate-smoke|rookplaat|rookbedekking/.test(text)
        ? "affiliate-plate-smoke"
        : null;
  const named = group.variants
    .filter((variant) => {
      if (!variant.lookId) return false;
      if (aliasId && variant.lookId === aliasId) return true;
      if (text.includes(variant.lookId.toLocaleLowerCase("nl"))) return true;
      const name = variant.name.toLocaleLowerCase("nl").trim();
      return Boolean(name) && text.includes(name);
    })
    .sort((left, right) => (right.lookId ?? "").length - (left.lookId ?? "").length)[0] ?? null;
  return named;
}

export function selectCanonicalPortraitFromMessage(
  group: CharacterIdentityGroup,
  message: string,
): CharacterVariantCandidate | null {
  const text = message.toLocaleLowerCase("nl");
  if (!/canonieke designer-portret|canonieke portret|designer realistisch.{0,40}portret|portret.{0,40}designer realistisch/.test(text)) {
    return null;
  }
  return group.variants.find((variant) => (
    Boolean(variant.characterId)
    && !variant.lookId
    && /realistisch|realistic|fotorealist/i.test(variant.name)
    && !/5\.73b/i.test(variant.name)
  )) ?? null;
}

export function wantsImageCorrection(message: string): boolean {
  return /fotorealisme|menselijker|blanco|schorttekst|startplaat|eindplaat|huidtextuur|poriën|canonieke designer-portret/i.test(message);
}

export function wantsCanonicalApproval(message: string): boolean {
  return /definitief visueel goedgekeurd|canonieke fotorealistische|leg (?:deze|die) .{0,40}vast/i.test(message);
}

export function wantsReviewPlates(message: string): boolean {
  return /start- en eindbeeld|gezamenlijke start|gezamenlijke beelden|rook- en energiebedekking|voordat de videogeneratie/i.test(message);
}

export const AFFILIATE_REVIEW_PLATE_IDS = ["affiliate-plate-walk", "affiliate-plate-smoke", "affiliate-plate-reveal"] as const;

export function missingAffiliateReviewPlates(characters: CharacterIdentityRow[]): number {
  const designerRealistic = characters.find((row) => officialCanonicalCharacterName(row.name) === "DESIGNER" && characterVariantKind(row.name) === "realistic")
    ?? characters.find((row) => /designer/i.test(row.name) && characterVariantKind(row.name) === "realistic");
  const looks = parseCharacterLooks(designerRealistic?.appearanceMemory ?? "").looks;
  return AFFILIATE_REVIEW_PLATE_IDS.filter((id) => !looks.some((look) => look.id === id && look.imageUrl)).length;
}

export function findIdentityGroup(rows: CharacterIdentityRow[], message: string): CharacterIdentityGroup | null {
  const groups = collectIdentityVariants(rows);
  const text = identitySearchText(message).toLocaleLowerCase("nl");
  const namedLook = groups.map((group) => namedLookFromMessage(group, message)).find(Boolean);
  if (namedLook) return groups.find((group) => group.identityId === namedLook.identityId) ?? null;
  const targeted = message.match(/\bpas\s+([\p{L}0-9 .'-]+?)\s+aan\b/iu)?.[1]?.trim().toLocaleLowerCase("nl") ?? "";
  if (targeted) {
    const explicit = groups.find((group) => group.identityName.toLocaleLowerCase("nl") === targeted
      || group.variants.some((variant) => variant.name.toLocaleLowerCase("nl") === targeted));
    if (explicit) return explicit;
  }
  if (/\bdesigner(?:\s+realistisch)?\b/i.test(message) && wantsCanonicalApproval(message)) {
    const designer = groups.find((group) => group.identityName.toLocaleLowerCase("nl") === "designer");
    if (designer) return designer;
  }
  let best: { group: CharacterIdentityGroup; index: number } | null = null;
  for (const group of groups) {
    const names = [group.identityName, ...group.variants.map((variant) => variant.name)];
    for (const name of names) {
      const needle = name.toLocaleLowerCase("nl").trim();
      if (!needle) continue;
      const index = text.lastIndexOf(needle);
      if (index >= 0 && (!best || index > best.index || (index === best.index && needle.length > best.group.identityName.length))) {
        best = { group, index };
      }
    }
  }
  return best?.group ?? null;
}

export function requestedVariantChanges(message: string): { hair: string[]; clothing: string[]; appearance: string[]; style: string | null } {
  const text = message.toLocaleLowerCase("nl");
  const hair: string[] = [];
  const clothing: string[] = [];
  const appearance: string[] = [];
  if (/krul/.test(text) && !preservesExistingCurlyHair(message)) hair.push("lange volle krullen");
  if (/haarvolume|voller haar|haar voller|vol haar/.test(text) || (/meer volume/.test(text) && !/muziek|music|voice|stem/.test(text))) hair.push("meer haarvolume");
  if (/highlight|blonde/.test(text)) hair.push("subtiele blonde highlights");
  if (/huidtint|huid|gouden ondertonen|poriën|huidtextuur/.test(text)) appearance.push("warme lichtbruine huidtint");
  if (/ogen/.test(text)) appearance.push("warme bruine ogen");
  if (/fotorealisme|menselijker|asymmetrie|plastic/.test(text)) appearance.push("overtuigend menselijk fotorealisme");
  if (/schort|blanco|schorttekst/.test(text)) clothing.push("blanco CHEFF-schort zonder tekst");
  if (/lila|paars/.test(text) && /blouse/.test(text)) clothing.push("lila blouse");
  else if (/blouse/.test(text)) clothing.push("blouse");
  if (/pantalon|nette broek/.test(text)) clothing.push("nette pantalon");
  const style = /realist|fotorealist|mens/.test(text) ? "fotorealistisch" : /cartoon|animatie|mascotte/.test(text) ? "cartoon" : null;
  return { hair, clothing, appearance, style };
}

export function classifyVariantFollowUp(message: string): CharacterVariantFollowUp {
  const text = message.toLocaleLowerCase("nl");
  if (/haar voller|voller haar|meer haarvolume/.test(text) || (/meer volume/.test(text) && !/muziek|music|voice|stem/.test(text))) return "fuller-hair";
  if (/andere blouse|andere kleding|andere outfit/.test(text)) return "change-clothing";
  if (/zelfde vrouw|zelfde persoon|andere omgeving/.test(text)) return "same-person-new-place";
  if (/originele stem|eigen stem|bestaande stem/.test(text)) return "original-voice";
  if (/weer cartoon|cartoonachtig|mascotteversie/.test(text)) return "make-cartoon";
  if (/vorige video|vorige productie|versie uit mijn vorige/.test(text)) return "previous-video-version";
  if (/bewaar deze uitvoering|extra variant|opslaan als variant/.test(text)) return "save-extra-variant";
  if (/standaard voor zakelijke|voortaan standaard/.test(text)) return "default-for-business";
  return null;
}

function comparisonLetter(message: string): "a" | "b" | "c" | "d" | null {
  const text = message.toLocaleLowerCase("nl");
  if (/kandidaat\s*c|candidate\s*c|identiteitsbasis/.test(text)) return "c";
  if (/kandidaat\s*b|candidate\s*b/.test(text)) return "b";
  if (/kandidaat\s*a|candidate\s*a/.test(text)) return "a";
  if (/kandidaat\s*d|candidate\s*d/.test(text) && !/kledingreferentie/.test(text)) return "d";
  return null;
}

function variantForComparisonLetter(
  group: CharacterIdentityGroup,
  letter: "a" | "b" | "c" | "d",
): CharacterVariantCandidate | null {
  if (letter === "a") {
    return group.variants.find((variant) => !variant.lookId && variant.characterId === group.identityId) ?? null;
  }
  if (letter === "b") {
    return group.variants.find((variant) => variant.lookId === "designer-573b" || /5\.73b|atelier|historisch/i.test(`${variant.name} ${variant.origin}`)) ?? null;
  }
  if (letter === "c") {
    return group.variants.find((variant) => (
      Boolean(variant.characterId)
      && !variant.lookId
      && /realistisch|realistic|fotorealist/i.test(variant.name)
      && !/5\.73b/i.test(variant.name)
    )) ?? null;
  }
  return group.variants.find((variant) => variant.lookId === "designer-lila-3d" || /lila look/i.test(variant.name)) ?? null;
}

export function selectClothingReferenceVariant(
  group: CharacterIdentityGroup,
  message: string,
): CharacterVariantCandidate | null {
  const text = message.toLocaleLowerCase("nl");
  if (/kandidaat\s*d|candidate\s*d/.test(text) || (/kledingreferentie/.test(text) && /lila|pantalon|blouse/.test(text))) {
    return variantForComparisonLetter(group, "d");
  }
  return null;
}

export function selectVariantCandidate(
  group: CharacterIdentityGroup,
  message: string,
): CharacterVariantCandidate | null {
  const text = message.toLocaleLowerCase("nl");
  const clothingOnly = selectClothingReferenceVariant(group, message);
  const letter = comparisonLetter(message);
  if (letter) {
    const chosen = variantForComparisonLetter(group, letter);
    if (chosen && chosen.id !== clothingOnly?.id) return chosen;
  }
  const explicitChoice = /ik kies|als basis|gebruik deze|deze uitvoering|variant |identiteitsbasis/.test(text);
  const named = group.variants
    .filter((variant) => {
      if (clothingOnly && variant.id === clothingOnly.id) return false;
      const name = variant.name.toLocaleLowerCase("nl");
      if (text.includes(variant.id.toLocaleLowerCase("nl"))) return true;
      if (variant.lookId && text.includes(variant.lookId.toLocaleLowerCase("nl"))) return true;
      if (!text.includes(name)) return false;
      if (explicitChoice) return true;
      return /5\.73b|historisch|atelier|lila|zakelijk|originele mascotte/.test(name);
    })
    .sort((left, right) => {
      const score = (variant: CharacterVariantCandidate) => {
        let value = 0;
        if (variant.lookId && text.includes(variant.lookId.toLocaleLowerCase("nl"))) value += 10000 + variant.lookId.length;
        if (text.includes(variant.id.toLocaleLowerCase("nl"))) value += 5000 + variant.id.length;
        if (text.includes(variant.name.toLocaleLowerCase("nl"))) value += variant.name.length;
        return value;
      };
      return score(right) - score(left);
    })[0] ?? null;
  if (named) return named;
  if (/5\.73b|historisch|atelier/.test(text) && explicitChoice) {
    return group.variants.find((variant) => /5\.73b|atelier|historisch/i.test(`${variant.name} ${variant.origin}`)) ?? null;
  }
  return null;
}

export function planCharacterVariantTurn(input: {
  message: string;
  characters: CharacterIdentityRow[];
}): {
  identityName: string | null;
  variants: CharacterVariantCandidate[];
  selected: CharacterVariantCandidate | null;
  clothingReference: CharacterVariantCandidate | null;
  reuse: boolean;
  targetedEdit: boolean;
  approveCanonical: boolean;
  reviewPlates: boolean;
  needsGeneration: boolean;
  keep: string[];
  change: string[];
  hc: number | null;
  providerUsd: number;
  replyNl: string;
  paidGenerationStarted: false;
} {
  const group = findIdentityGroup(input.characters, input.message);
  const changes = requestedVariantChanges(input.message);
  const followUp = classifyVariantFollowUp(input.message);
  const explicitLook = group ? namedLookFromMessage(group, input.message) : null;
  const clothingReference = group ? selectClothingReferenceVariant(group, input.message) : null;
  const approveCanonical = Boolean(group && wantsCanonicalApproval(input.message));
  const portraitApproval = Boolean(approveCanonical && /portret|canonieke fotorealistische referentie/i.test(input.message));
  const intent = readCustomerIntent(input.message);
  const productionPortrait = intent.perfumeCommercial && changes.style === "fotorealistisch" && !explicitLook
    && !approveCanonical && !wantsReviewPlates(input.message) && !wantsImageCorrection(input.message);
  const variants = (group?.variants ?? []).filter((variant) => !productionPortrait || (
    /realist|photoreal/i.test(`${variant.style} ${variant.name}`)
    && !/cartoon|mascot|startplaat|eindplaat|rook|smoke|groep|group|affiliate-plate/i.test(`${variant.name} ${variant.lookId ?? ""} ${variant.style}`)
    && !/wacht op betaalde goedkeuring/i.test(input.characters.find((row) => row.id === variant.characterId)?.description ?? "")
  ));
  const named = group ? (explicitLook ?? (productionPortrait
    ? variants.find((variant) => !variant.lookId && input.message.toLocaleLowerCase("nl").includes(variant.name.toLocaleLowerCase("nl"))) ?? variants.find((variant) => variant.approval === "approved") ?? variants[0] ?? null
    : selectCanonicalPortraitFromMessage(group, input.message) ?? selectVariantCandidate(group, input.message))) : null;
  const selected = named
    ?? (group && portraitApproval ? latestPortraitReviewLook(group) : null)
    ?? (group && (approveCanonical || wantsReviewPlates(input.message)) ? latestReviewLook(group) : null)
    ?? (group && !productionPortrait && (followUp || changes.hair.length || changes.clothing.length || changes.appearance.length || wantsImageCorrection(input.message)) ? latestReviewLook(group) : null);
  const alreadyCanonical = Boolean(approveCanonical && selected?.approval === "approved");
  const reviewPlates = Boolean(wantsReviewPlates(input.message) && (!approveCanonical || alreadyCanonical) && !wantsImageCorrection(input.message));
  const missingReviewPlates = reviewPlates ? missingAffiliateReviewPlates(input.characters) : 0;
  const targetedEdit = !productionPortrait && !approveCanonical && !reviewPlates && Boolean(followUp || changes.hair.length || changes.clothing.length || changes.appearance.length || wantsImageCorrection(input.message));
  const realistic = variants.filter((variant) => /realist|fotorealist|atelier|5\.73b/i.test(`${variant.style} ${variant.name} ${variant.origin}`));
  const wantsRealistic = changes.style === "fotorealistisch" || Boolean(followUp && followUp !== "original-voice" && followUp !== "save-extra-variant" && followUp !== "default-for-business");
  const reuse = Boolean(productionPortrait && selected) || Boolean(group && (realistic.length > 0 || variants.length > 1) && wantsRealistic && !selected);
  const hc = targetedEdit ? (activeActionHc("image_edit") ?? 14) : 0;
  const keep = ["gezicht", "identiteit", "stem", "persoonlijkheid", ...(intent.preserveCurlyHair ? ["bestaande krullen"] : [])];
  const change = productionPortrait ? [] : [...changes.hair, ...changes.appearance, ...changes.clothing];
  if (!productionPortrait && followUp === "fuller-hair") change.push("voller haar");
  if (!productionPortrait && followUp === "change-clothing") change.push("andere kleding");
  let replyNl = "";
  if (approveCanonical && selected && !alreadyCanonical) {
    replyNl = `Ik leg ${selected.name} vast als de canonieke fotorealistische uitvoering. Gezicht, haar, huidskleur, lichaamsbouw en de bestaande stem blijven vergrendeld. Originele mascottes en eerdere uitvoeringen blijven staan. Dit kost 0 HC.`;
  } else if (reviewPlates) {
    replyNl = alreadyCanonical
      ? `${selected?.name ?? "Deze uitvoering"} is al vastgelegd. Ik bereid de gezamenlijke startplaat, de volledige rookbedekking en de fotorealistische eindplaat voor. De videogeneratie start pas na jouw beoordeling van die beelden.`
      : "Ik bereid de gezamenlijke startplaat, de volledige rookbedekking en de fotorealistische eindplaat voor. De videogeneratie start pas na jouw beoordeling van die beelden.";
  } else if (approveCanonical && alreadyCanonical) {
    replyNl = `${selected?.name ?? "Deze uitvoering"} is al de canonieke fotorealistische uitvoering. Er start geen nieuwe generatie.`;
  } else if (followUp === "original-voice" && group) {
    replyNl = `Ik gebruik de bestaande stem van ${group.identityName}. Er start geen nieuwe stemgeneratie.`;
  } else if (followUp === "save-extra-variant") {
    replyNl = "Ik bewaar deze uitvoering als extra variant. Het huidige standaardpersonage blijft staan.";
  } else if (followUp === "default-for-business") {
    replyNl = "Een standaardvariant wordt pas gezet na jouw expliciete keuze. Een niet-goedgekeurde kandidaat wordt niet stilzwijgend de standaard.";
  } else if (group && reuse && !selected) {
    replyNl = `Ik heb al uitvoeringen van ${group.identityName} gevonden. Wil je een bestaande uitvoering gebruiken of deze aanpassen? Er start nog geen betaalde generatie.`;
  } else if (group && selected && targetedEdit) {
    const clothingNote = clothingReference
      ? ` ${clothingReference.name} gebruik ik alleen als kledingreferentie.`
      : "";
    replyNl = `Ik gebruik ${selected.name} als identiteitsbasis.${clothingNote} Ik behoud haar gezicht, identiteit en stem. Ik pas alleen ${change.join(", ") || "de gevraagde uiterlijke kenmerken"} aan. Geschatte kosten ${hc ?? "ongeprijsd"} HC. De bewerking start pas na jouw akkoord.`;
  } else if (group && targetedEdit && !selected) {
    replyNl = `Ik heb al uitvoeringen van ${group.identityName} gevonden. Wil je een bestaande uitvoering gebruiken of deze aanpassen? Daarna kan ik ${change.join(", ") || "de gevraagde kenmerken"} gericht aanpassen. Er start nog geen betaalde generatie.`;
  } else if (productionPortrait && selected) {
    replyNl = `Ik gebruik het bestaande portret ${selected.name}${intent.preserveCurlyHair ? " met haar bestaande krullen" : ""}. Er start geen portretbewerking.`;
  } else if (group && selected) {
    replyNl = `Ik gebruik ${selected.name} als basis. Het standaardpersonage blijft staan. Er start geen generatie.`;
  }
  return {
    identityName: group?.identityName ?? null,
    variants,
    selected,
    clothingReference,
    reuse,
    targetedEdit,
    approveCanonical: approveCanonical && !alreadyCanonical,
    reviewPlates,
    needsGeneration: false,
    keep,
    change,
    hc: reviewPlates ? (activeActionHc("image_edit") ?? 14) * missingReviewPlates : targetedEdit ? hc : 0,
    providerUsd: reviewPlates ? LIVE_IMAGE_EDIT_MAX_USD * missingReviewPlates : targetedEdit ? LIVE_IMAGE_EDIT_MAX_USD : 0,
    replyNl,
    paidGenerationStarted: false,
  };
}

export function identityPreservedQcPlan(): {
  keep: string[];
  mayChange: string[];
  identityGuaranteed: false;
  unapprovedCannotBecomeDefault: true;
} {
  return {
    keep: ["gezichtsidentiteit binnen de gekozen uitvoering", "herkenbare persoonskenmerken", "stem", "persoonlijkheid", "goedgekeurde referenties"],
    mayChange: ["kapsel", "haarvolume", "highlights", "kleding", "accessoires", "achtergrond", "pose", "belichting", "gevraagde stijl"],
    identityGuaranteed: false,
    unapprovedCannotBecomeDefault: true,
  };
}

export function historicalImportDecision(input: {
  ownerEmail: string | null | undefined;
  expectedOwnerEmail: string;
  sha256: string;
  expectedSha256: string;
}): { ok: true } | { ok: false; code: "OWNER_UNPROVEN" | "HASH_MISMATCH" } {
  if ((input.ownerEmail ?? "").trim().toLocaleLowerCase("nl") !== input.expectedOwnerEmail.trim().toLocaleLowerCase("nl")) {
    return { ok: false, code: "OWNER_UNPROVEN" };
  }
  if (input.sha256 !== input.expectedSha256) return { ok: false, code: "HASH_MISMATCH" };
  return { ok: true };
}
