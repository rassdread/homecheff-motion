/**
 * Reads an ordinary revision note and splits it into actions.
 * Doubt between a fault and a new wish does not charge HC.
 * Commercial repair terms stay off until the owner turns them on.
 */

export type RevisionCategory = "technical_fault" | "brief_deviation" | "new_wish" | "local_edit";

export type CostBearer = "homecheff" | "included_repair" | "customer_quote" | "undecided";

export type RevisionAction = {
  text: string;
  category: RevisionCategory;
  who: string | null;
  change: string;
  keep: string[];
  local: boolean;
  providerWork: string | null;
  bearer: CostBearer;
  hcCharge: 0 | null;
};

export type RevisionProposal = {
  projectKnown: true;
  actions: RevisionAction[];
  summary: string;
  commercialTermsActive: false;
  hcReserved: 0;
  hcConsumed: 0;
  providerCalls: 0;
};

const KEEP = ["personages", "stemmen", "locatie", "overige scènes"];

type Rule = {
  test: RegExp;
  category: RevisionCategory;
  change: string;
  local: boolean;
  providerWork: string | null;
  bearer: CostBearer;
  who?: string;
};

const RULES: Rule[] = [
  { test: /broek|jeans|kleding verandert|kleding wisselt/, category: "brief_deviation", change: "Houd de kleding gelijk aan de goedgekeurde referentie.", local: false, providerWork: "Alleen de opnamen waarin de kleding afwijkt.", bearer: "included_repair" },
  { test: /glimlach|overdreven|zelfverzeker/, category: "new_wish", change: "Pas de uitstraling aan en behoud het gezicht.", local: false, providerWork: "De betreffende close-up.", bearer: "customer_quote", who: "de spreker" },
  { test: /mond beweegt niet|lippen/, category: "brief_deviation", change: "Zet lipsync op het zichtbare gezicht.", local: false, providerWork: "Lipsync van die zin.", bearer: "included_repair" },
  { test: /hoor .*niet|te zacht|muziek is te hard|volume/, category: "local_edit", change: "Pas het volume van de bestaande mix aan.", local: true, providerWork: null, bearer: "homecheff" },
  { test: /logo[\s\S]{0,24}(onscherp|groter|verplaats)|(onscherp|groter)[\s\S]{0,12}logo/, category: "local_edit", change: "Teken het bestaande logo opnieuw, scherper of groter.", local: true, providerWork: null, bearer: "homecheff" },
  { test: /mand|afgesneden|buiten beeld/, category: "brief_deviation", change: "Houd het belangrijke onderdeel volledig in beeld.", local: true, providerWork: null, bearer: "included_repair" },
  { test: /loopt terwijl|dansen vroeg|wilde dansen/, category: "brief_deviation", change: "Vervang de loop door de bestelde dans.", local: false, providerWork: "De beweging van die scène.", bearer: "included_repair" },
  { test: /dans past niet|op de maat/, category: "brief_deviation", change: "Gebruik een beweging die op de muziek past.", local: false, providerWork: "De dansscène.", bearer: "included_repair" },
  { test: /zwoeler|andere muziek/, category: "new_wish", change: "Kies andere muziek onder de bestaande beelden.", local: false, providerWork: "Een nieuwe track als de huidige niet voldoet.", bearer: "customer_quote" },
  { test: /dansje iets langer|langer doorgaan/, category: "local_edit", change: "Gebruik een langer stuk van de bestaande dans.", local: true, providerWork: null, bearer: "homecheff" },
  { test: /eindtekst|laatste beeld|eindcompositie/, category: "local_edit", change: "Zet de tekst op het bestaande laatste beeld.", local: true, providerWork: null, bearer: "homecheff" },
  { test: /alleen de laatste scène|laatste scène/, category: "new_wish", change: "Vervang alleen de laatste scène.", local: false, providerWork: "Alleen die scène.", bearer: "customer_quote" },
  { test: /dezelfde personages|nieuwe video|nieuwe aflevering/, category: "new_wish", change: "Start een nieuwe aflevering met dezelfde personages.", local: false, providerWork: "Nieuwe scènes, bestaande referenties.", bearer: "customer_quote" },
  { test: /kleding voortaan|voortaan hetzelfde/, category: "brief_deviation", change: "Leg deze kleding vast voor de volgende opnamen.", local: false, providerWork: null, bearer: "included_repair" },
  { test: /beschadigde export|ontbrekende audio|onbruikbare|buiten het kader/, category: "technical_fault", change: "Herstel de technische fout.", local: true, providerWork: null, bearer: "homecheff" },
];

function splitNotes(text: string): string[] {
  const parts = text.split(/\s+en\s+|,\s*/i).map((part) => part.trim()).filter(Boolean);
  return parts.length > 0 ? parts : [text.trim()];
}

function matchRule(note: string): Rule | null {
  const lower = note.toLocaleLowerCase("nl");
  return RULES.find((rule) => rule.test.test(lower)) ?? null;
}

export function proposeCustomerRevision(note: string): RevisionProposal {
  const actions = splitNotes(note).map((text) => {
    const rule = matchRule(text);
    if (!rule) {
      return {
        text,
        category: "new_wish" as const,
        who: null,
        change: "Dit verzoek is nog niet herkend. Er wordt niets afgeschreven.",
        keep: KEEP,
        local: false,
        providerWork: null,
        bearer: "undecided" as const,
        hcCharge: null,
      };
    }
    return {
      text,
      category: rule.category,
      who: rule.who ?? null,
      change: rule.change,
      keep: KEEP,
      local: rule.local,
      providerWork: rule.providerWork,
      bearer: rule.bearer,
      hcCharge: (rule.bearer === "undecided" ? null : 0) as 0 | null,
    };
  });
  const summary = actions.map((action) => action.change).join(" ");
  return {
    projectKnown: true,
    actions,
    summary,
    commercialTermsActive: false,
    hcReserved: 0,
    hcConsumed: 0,
    providerCalls: 0,
  };
}

/** One included repair round can hold several related deviations. A second round is a new quote. */
export function repairRoundDecision(input: { deviations: number; roundsAlreadyUsed: number }): {
  included: boolean;
  reason: string;
} {
  if (input.deviations < 1) return { included: false, reason: "Er is geen afwijking gevonden." };
  if (input.roundsAlreadyUsed < 1) {
    return { included: true, reason: "De samenhangende afwijkingen vallen in de ene inbegrepen herstelronde." };
  }
  return { included: false, reason: "De inbegrepen ronde is gebruikt. Een volgende ronde krijgt een offerte." };
}
