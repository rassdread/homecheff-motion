import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { resolvePostAuthRedirectFromSearch } from "@/lib/auth-post-auth-redirect";
import { homecheffRegisterHrefForStudio } from "@/lib/identity/homecheff-origin";
import { studioLoginDestination, validateStudioReturnTo } from "@/lib/identity/return-path";
import { signedInReturnPath, studioPageNeedsSession } from "@/lib/studio-2-access";
import { liveQuoteWithinApprovedMax, quoteLiveCustomerProduction } from "@/lib/studio-live-customer-quote";
import {
  publicChatQuoteState,
  STUDIO_PUBLIC_CHAT_DRAFT_KEY,
  STUDIO_PUBLIC_CHAT_MAX_MESSAGE,
  STUDIO_PUBLIC_CHAT_RETURN_TO,
  storePublicChatDraft,
  takePublicChatDraft,
} from "@/lib/studio-public-chat-handoff";

function tabStorage() {
  const entries = new Map<string, string>();
  return {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => { entries.set(key, value); },
    removeItem: (key: string) => { entries.delete(key); },
  };
}

test("the public draft resumes the exact request and language once and only in the same tab", () => {
  const studioTab = tabStorage();
  const anotherTab = tabStorage();
  const prompt = "Video voor mijn winkel.\n\nRealistisch, met ondertiteling.";
  storePublicChatDraft(studioTab, { prompt, locale: "en" }, 10_000);
  assert.equal(takePublicChatDraft(anotherTab, 10_001), null);
  assert.deepEqual(takePublicChatDraft(studioTab, 10_001), { prompt, locale: "en" });
  assert.equal(takePublicChatDraft(studioTab, 10_002), null);
});

test("empty, malformed, oversized and expired drafts cannot resume", () => {
  const tab = tabStorage();
  assert.throws(() => storePublicChatDraft(tab, { prompt: "  " }));
  assert.throws(() => storePublicChatDraft(tab, { prompt: "x".repeat(STUDIO_PUBLIC_CHAT_MAX_MESSAGE + 1) }));
  storePublicChatDraft(tab, { prompt: "A product video" }, 100);
  assert.equal(takePublicChatDraft(tab, 3_600_101), null);
  tab.setItem(STUDIO_PUBLIC_CHAT_DRAFT_KEY, JSON.stringify({ prompt: "future", savedAt: 200 }));
  assert.equal(takePublicChatDraft(tab, 190), null);
  tab.setItem(STUDIO_PUBLIC_CHAT_DRAFT_KEY, "not json");
  assert.equal(takePublicChatDraft(tab, 200), null);
  assert.equal(tab.getItem(STUDIO_PUBLIC_CHAT_DRAFT_KEY), null);
  tab.setItem(STUDIO_PUBLIC_CHAT_DRAFT_KEY, JSON.stringify({ prompt: "Existing draft", savedAt: 200, locale: "unknown" }));
  assert.deepEqual(takePublicChatDraft(tab, 201), { prompt: "Existing draft", locale: undefined });
});

test("the existing login and registration preserve only the fixed private resume destination", () => {
  const loginQuery = `?next=${encodeURIComponent(STUDIO_PUBLIC_CHAT_RETURN_TO)}`;
  assert.equal(studioLoginDestination(STUDIO_PUBLIC_CHAT_RETURN_TO), STUDIO_PUBLIC_CHAT_RETURN_TO);
  assert.equal(resolvePostAuthRedirectFromSearch(loginQuery), STUDIO_PUBLIC_CHAT_RETURN_TO);
  assert.equal(signedInReturnPath(STUDIO_PUBLIC_CHAT_RETURN_TO), STUDIO_PUBLIC_CHAT_RETURN_TO);
  assert.equal(studioPageNeedsSession("/studio/app", "?resume=public-chat"), true);
  const registration = new URL(homecheffRegisterHrefForStudio(STUDIO_PUBLIC_CHAT_RETURN_TO));
  const callback = new URL(registration.searchParams.get("callbackUrl")!);
  assert.equal(registration.pathname, "/register");
  assert.equal(callback.pathname, "/auth/sso/start");
  assert.equal(callback.searchParams.get("returnTo"), STUDIO_PUBLIC_CHAT_RETURN_TO);
  assert.equal(validateStudioReturnTo(`${STUDIO_PUBLIC_CHAT_RETURN_TO}&prompt=do-not-leak`), "/studio/app");
  assert.equal(validateStudioReturnTo("/studio/app?concept=multi-character-promo"), "/studio/app?concept=multi-character-promo");
});

test("the home embeds the guest chat without replacing SEO or invoking production APIs", () => {
  const home = readFileSync("src/app/page.tsx", "utf8");
  const hero = readFileSync("src/components/suite/universe/universe-hero-copy.tsx", "utf8");
  const studio = readFileSync("src/components/studio/studio-unified-home-page.tsx", "utf8");
  const guest = readFileSync("src/components/studio/studio-public-chat.tsx", "utf8");
  assert.match(home, /<HomePage\s*\/>/);
  assert.match(home, /<StudioEntityBrief\s*\/>/);
  assert.match(hero, /<StudioPublicChat\s*\/>/);
  assert.match(studio, /\? <StudioAiHomeComposer[^>]*\/>\s*: <StudioPublicChat\s*\/>/);
  assert.match(guest, /prepare\(input\)/);
  assert.match(guest, /prepare\(t\(preset\.prefillKey\)\)/);
  assert.match(guest, /continueInStudio\("\/signup"\)/);
  assert.match(guest, /continueInStudio\("\/login"\)/);
  assert.match(guest, /STUDIO_AI_HOME_INSPIRATION\.slice/);
  assert.match(guest, /Geen verplicht abonnement/);
  assert.match(guest, /Gekochte credits blijven behouden volgens de geldende voorwaarden/);
  assert.match(guest, /Er start geen betaalde generatie zonder jouw akkoord/);
  assert.match(guest, /kunnen 0 HC kosten/);
  assert.match(guest, /Producties blijven privé/);
  assert.doesNotMatch(guest, /\bfetch\s*\(|localStorage|\/api\/|generationAllowed/);
});

test("only a current known quote with a known sufficient balance enables approval", () => {
  const current = { currentKey: "new", quotedKey: "new", totalHc: 62, availableHc: 62 };
  assert.equal(publicChatQuoteState(current), "ready");
  assert.equal(publicChatQuoteState({ ...current, totalHc: 0, availableHc: 0 }), "ready");
  assert.equal(publicChatQuoteState({ ...current, availableHc: 61 }), "insufficient");
  assert.equal(publicChatQuoteState({ ...current, quotedKey: "old" }), "pending");
  assert.equal(publicChatQuoteState({ ...current, totalHc: null }), "pending");
  assert.equal(publicChatQuoteState({ ...current, availableHc: null }), "pending");
});

test("a missing or higher live price cannot use an earlier approval", () => {
  const shot = { seconds: 5, lipsync: true };
  const unpriced = quoteLiveCustomerProduction([shot], {}, {});
  assert.equal(liveQuoteWithinApprovedMax(unpriced, 0), false);
  const priced = quoteLiveCustomerProduction([shot], {}, { STUDIO_INTRO_PRICING_V567C: "1" });
  assert.equal(priced.priced, true);
  assert.equal(liveQuoteWithinApprovedMax(priced, priced.totalHc), true);
  assert.equal(liveQuoteWithinApprovedMax(priced, priced.totalHc - 1), false);
  const run = readFileSync("src/server/studio/customer-live-production.ts", "utf8");
  assert.match(run, /liveQuoteWithinApprovedMax\(quote, approvedMaxHc\)[\s\S]*?await reserveLiveCustomerHc/);
});
