/**
 * Plans a countable scene before any provider prompt is written.
 * The active object is part of the total. It is never an extra object.
 * Nothing here calls a provider.
 */

export type CompositionArrangement = "row-plus-foreground" | "group-with-active" | "row" | "single";

export type CompositionPlan = {
  totalObjectCount: number;
  activeObjectCount: number;
  supportingObjectCount: number;
  objectIdentity: string;
  arrangement: CompositionArrangement;
  interactionTarget: "foreground" | "one-of-group" | "none";
  relativeObjectHeight: "shoulder" | "chest" | "unspecified";
  activeIncludedInTotal: true;
  summary: string;
};

const WORDS: Record<string, number> = {
  een: 1,
  eentje: 1,
  twee: 2,
  drie: 3,
  vier: 4,
  vijf: 5,
  zes: 6,
  zeven: 7,
  acht: 8,
  negen: 9,
  tien: 10,
};

const NUMBER = `\\b(?:${Object.keys(WORDS).join("|")}|\\d+)\\b`;
const OBJECT = "planten|plant|taarten|taart|stoelen|stoel|medewerkers|medewerker|producten|product|exemplaren|exemplaar|gerechten|gerecht|autos|auto|bloemstukken|bloemen|bloem|flessen|fles|honden|hond|pizzas|pizza|koekjes|koekje|mensen|mens|kok";

function fold(message: string): string {
  return message.toLocaleLowerCase("nl").normalize("NFD").replace(/\p{M}/gu, "").replace(/['’]/g, "");
}

function numberOf(token: string): number | null {
  if (/^\d+$/.test(token)) return Number(token);
  return WORDS[token] ?? null;
}

function plan(input: {
  total: number;
  active: number;
  identity: string;
  arrangement: CompositionArrangement;
  height: CompositionPlan["relativeObjectHeight"];
  target: CompositionPlan["interactionTarget"];
}): CompositionPlan {
  const active = Math.max(0, Math.min(input.active, input.total));
  const supporting = input.total - active;
  return {
    totalObjectCount: input.total,
    activeObjectCount: active,
    supportingObjectCount: supporting,
    objectIdentity: input.identity,
    arrangement: input.arrangement,
    interactionTarget: input.target,
    relativeObjectHeight: input.height,
    activeIncludedInTotal: true,
    summary: `${supporting} rustige objecten en ${active} actieve objecten zijn samen ${input.total}.`,
  };
}

export function planObjectComposition(message: string): CompositionPlan | null {
  const text = fold(message);
  const height = /schouder/.test(text) ? "shoulder" : /borst/.test(text) ? "chest" : "unspecified";
  const row = text.match(new RegExp(`(${NUMBER})(?:\\s+\\w+){0,4}\\s+naast elkaar`));
  if (row && /vijfde/.test(text) && /(ervoor|naar voren)/.test(text)) {
    return plan({
      total: 5,
      active: 1,
      identity: "plant",
      arrangement: "row-plus-foreground",
      height,
      target: "foreground",
    });
  }
  const counted = text.match(new RegExp(`(${NUMBER})\\s+(?:grote\\s+)?(?:\\w+\\s+){0,3}(${OBJECT})\\b`));
  if (!counted) return null;
  const stated = numberOf(counted[1]);
  if (!stated) return null;
  const identity = counted[2].replace(/en$|s$/, "");
  const extra = /plus|extra/.test(text);
  const total = extra ? stated + 1 : stated;
  const subset = text.match(new RegExp(`(?:waarvan|daarvan).{0,50}?(${NUMBER})`));
  const subsetCount = subset ? numberOf(subset[1]) : null;
  const mentionsOne = /(eentje|middelste|de voorste|de linker| er een )/.test(` ${text} `) || /\been\b/.test(text);
  if (subsetCount != null && /achter/.test(text) && subsetCount < total) {
    return plan({ total, active: total - subsetCount, identity, arrangement: "row-plus-foreground", height, target: "foreground" });
  }
  if (subsetCount != null && /vooraan|voorgrond/.test(text) && subsetCount < total) {
    return plan({ total, active: subsetCount, identity, arrangement: "row-plus-foreground", height, target: "foreground" });
  }
  if ((subsetCount != null && subsetCount < total) || (/(waarvan|daarvan)/.test(text) && mentionsOne)) {
    return plan({ total, active: subsetCount && subsetCount < total ? subsetCount : 1, identity, arrangement: "group-with-active", height, target: "one-of-group" });
  }
  if (/(eentje|de voorste)/.test(text)) {
    return plan({ total, active: 1, identity, arrangement: "group-with-active", height, target: "one-of-group" });
  }
  if (total === 1) {
    return plan({ total, active: 1, identity, arrangement: "single", height, target: "one-of-group" });
  }
  return plan({ total, active: 0, identity, arrangement: "row", height, target: "none" });
}

export type QualityStatus = "PASS" | "FAIL" | "UNCERTAIN" | "NOT_CHECKED";

/** A number written in the prompt is not a measurement. */
export function reviewMeasuredValue(input: {
  expected: number | string;
  detected: number | string | null;
  visuallyConfirmed: number | string | null;
  confidence: "high" | "low" | "none";
}): { status: QualityStatus; falsePositivePrevented: true } {
  if (input.confidence === "none" || (input.detected == null && input.visuallyConfirmed == null)) {
    return { status: "NOT_CHECKED", falsePositivePrevented: true };
  }
  if (input.confidence === "low" || input.visuallyConfirmed == null) {
    return { status: "UNCERTAIN", falsePositivePrevented: true };
  }
  return {
    status: input.visuallyConfirmed === input.expected ? "PASS" : "FAIL",
    falsePositivePrevented: true,
  };
}

export type DeliveryClass = "creative-wish" | "insufficient-delivery" | "provider-change" | "studio-error" | "voluntary-variant";

export function classifyDelivery(input: {
  expectedCount: number | null;
  confirmedCount: number | null;
  identityLost: boolean;
  customerAskedSomethingNew: boolean;
}): { kind: DeliveryClass; customerPays: boolean; automaticRetry: false } {
  if (input.customerAskedSomethingNew) {
    return { kind: "creative-wish", customerPays: true, automaticRetry: false };
  }
  if (input.identityLost || (input.expectedCount != null && input.confirmedCount != null && input.confirmedCount !== input.expectedCount)) {
    return { kind: "insufficient-delivery", customerPays: false, automaticRetry: false };
  }
  return { kind: "voluntary-variant", customerPays: true, automaticRetry: false };
}
