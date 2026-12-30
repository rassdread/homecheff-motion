import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { buildChatPriceInsight } from "@/lib/studio-chat-price-insight";
import { planChatDirectorTurn } from "@/lib/studio-chat-director";
import { planUniversalDirectorTurn } from "@/lib/studio-universal-director";
import { buildDirectorConversation } from "@/lib/studio-director-conversation";
import { loadDirectorMemory } from "@/server/studio/director-memory";
import { buildCustomerProposal, type ProposalReference } from "@/lib/studio-2-customer-proposal";
import { getCentralHcWallet, isHcCentralAdapterReady } from "@/server/studio-account/hc-central-adapter";
import { localCreativeFixtureEnabled } from "@/lib/local-creative-fixture";
import { assertLocalTestDatabase } from "@/server/studio/customer-local-revision";
import { parseCustomerMemory } from "@/lib/studio-2-customer-memory";
import { planCustomerRun } from "@/lib/studio-2-customer-production";
import { planLiveShots } from "@/lib/studio-live-shot-plan";
import { quoteLiveCustomerProduction } from "@/lib/studio-live-customer-quote";
import { musicWishFromMessages } from "@/lib/studio-music-intent";
import { matchOwnedEpisodeLibrary } from "@/server/studio/customer-library-match";
import { publicConceptBrief } from "@/lib/studio-film-concept";
import { requireUser } from "@/server/auth/permissions";
import { customerOwnsLibraryReference } from "@/server/studio-library/library-selection-guard";
import { clipSeconds, parseSelectedMusic } from "@/lib/studio-selected-music";
import { planMusicStoryboard } from "@/lib/studio-music-storyboard";
import { isolatedCertificationAllowed, isolatedCertificationPaidAllowed } from "@/lib/studio-fase576d-isolated-certification";
import { ensureIsolatedCertificationWallet } from "@/server/studio/isolated-cert-wallet";
import { affiliateCharacterProposals, affiliateFilmBudgetA, affiliateFilmBudgetB, isAffiliateFilmBrief } from "@/lib/studio-affiliate-film-budget";
import { characterVariantKind, findOwnedRealisticVariant, officialCanonicalCharacterName, ownedRealisticVariantReady } from "@/lib/studio-character-production-lock";
import { findIdentityGroup, planCharacterVariantTurn } from "@/lib/studio-character-identity-variants";

export const dynamic = "force-dynamic";

const KINDS = new Set(["character", "image", "video", "audio", "location", "brand", "prop", "world", "preset"]);

type RawRef = { kind?: unknown; id?: unknown; name?: unknown };

function asReference(ref: RawRef): ProposalReference | null {
  const kind = typeof ref.kind === "string" ? ref.kind : "";
  const id = typeof ref.id === "string" ? ref.id.trim() : "";
  if (!KINDS.has(kind) || !id) return null;
  return { kind: kind as ProposalReference["kind"], id, name: typeof ref.name === "string" ? ref.name : undefined };
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const messages = Array.isArray(body?.messages) ? body.messages.filter((item: unknown): item is string => typeof item === "string" && item.trim().length > 0) : [];
  const locale = body?.locale === "en" ? "en" : "nl";
  const raw = Array.isArray(body?.references) ? (body.references as RawRef[]) : [];
  const parsed = raw.map(asReference).filter((item): item is ProposalReference => item != null);
  const accepted: ProposalReference[] = [];
  let rejected: ProposalReference[] = [];
  let loginRequired = false;
  const user = await requireUser();
  const ownerId = user instanceof NextResponse ? null : user.id;
  if (parsed.length > 0) {
    if (!ownerId) {
      loginRequired = true;
      rejected = parsed;
    } else {
      for (const item of parsed) {
        const owned = await customerOwnsLibraryReference(ownerId, item);
        if (owned) accepted.push(item);
        else rejected.push(item);
      }
    }
  }
  const brief = publicConceptBrief(typeof body?.conceptId === "string" ? body.conceptId : "");
  const library = ownerId ? await matchOwnedEpisodeLibrary(ownerId, messages.join("\n")) : [];
  const merged = [...accepted];
  for (const item of library) {
    if (!merged.some((row) => row.kind === item.kind && row.id === item.id)) merged.push(item);
  }
  const thread = brief ? [brief, ...messages] : messages;
  const cast = Array.isArray(body?.cast)
    ? body.cast.filter((item: { name?: unknown; kind?: unknown }) => item && typeof item.name === "string" && (item.kind === "woman" || item.kind === "man" || item.kind === "mascot"))
    : undefined;
  const music = parseSelectedMusic(body?.music ? JSON.stringify(body.music) : null);
  const proposal = buildCustomerProposal({
    messages: thread,
    references: merged,
    locale,
    memory: parseCustomerMemory(body?.memory ? JSON.stringify(body.memory) : null),
    cast,
    musicSeconds: music ? clipSeconds(music) : null,
  });
  const musicStoryboard = music
    ? planMusicStoryboard({
        music,
        request: thread.join("\n") || proposal.requestText,
        characters: merged.filter((item) => item.kind === "character").map((item) => item.name || item.id),
        products: merged.filter((item) => item.kind === "prop" || item.kind === "image").map((item) => item.name || item.id),
        locale,
        platforms: Array.isArray(body?.platforms) ? body.platforms.filter((item: unknown): item is string => typeof item === "string") : ["tiktok"],
      })
    : null;
  const runPlan = planCustomerRun({ proposal, messages: thread });
  let availableHc: number | null = null;
  const isolatedWallet = Boolean(ownerId && !(user instanceof NextResponse) && isolatedCertificationAllowed(user.email));
  if (isolatedWallet && ownerId && !(user instanceof NextResponse)) {
    if (isolatedCertificationPaidAllowed(user.email)) {
      const funded = await ensureIsolatedCertificationWallet({ userId: ownerId, email: user.email });
      availableHc = funded.availableHc;
    } else {
      const wallet = await prisma.studioWallet.findUnique({
        where: { userId: ownerId },
        select: { balance: true, reservedBalance: true },
      });
      availableHc = wallet ? Math.max(0, wallet.balance - wallet.reservedBalance) : 0;
    }
  } else if (ownerId && isHcCentralAdapterReady()) {
    const linked = await prisma.user.findUnique({
      where: { id: ownerId },
      select: { centralUserId: true },
    });
    if (linked?.centralUserId) {
      try {
        const wallet = await getCentralHcWallet(linked.centralUserId);
        availableHc = wallet.availableHc;
      } catch {
        availableHc = null;
      }
    }
  } else if (ownerId && localCreativeFixtureEnabled()) {
    try {
      assertLocalTestDatabase();
      const wallet = await prisma.studioWallet.findUnique({
        where: { userId: ownerId },
        select: { balance: true },
      });
      if (wallet) availableHc = wallet.balance;
    } catch {
      availableHc = null;
    }
  }
  const insight = buildChatPriceInsight({ proposal, availableHc });
  let livePriceHc: number | null = null;
  if (ownerId && body?.quoteForPublicChat === true && thread.length > 0) {
    try {
      const live = planLiveShots({ messages: thread });
      const affiliate = live.shots.some((shot) => shot.id.startsWith("affiliate-"));
      const sfx = live.sfxCues?.length ?? 0;
      const quote = quoteLiveCustomerProduction(live.shots, {
        sfx: affiliate ? Math.min(1, sfx) : sfx,
        music: musicWishFromMessages(thread) === "GENERATE_NEW_MUSIC",
      });
      if (live.catalogPriced && quote.priced) livePriceHc = quote.totalHc;
    } catch {
      // The standard proposal stays available if this plan has no supported live price.
    }
  }
  const director = planChatDirectorTurn({
    message: thread.at(-1) ?? "",
    earlier: thread.slice(0, -1),
    knownStyle: proposal.style[0] ?? null,
  });
  const universal = planUniversalDirectorTurn({
    message: thread.at(-1) ?? "",
    present: { messages: thread, library: merged },
  });
  const memory = ownerId ? await loadDirectorMemory(ownerId) : null;
  const memoryNames = memory?.characters.map((item) => item.name) ?? [];
  const requestText = thread.join("\n");
  const convertedPortrait = (canonical: string) => {
    const original = memory?.characters.find((item) => officialCanonicalCharacterName(item.name) === canonical && characterVariantKind(item.name) !== "realistic")
      ?? { id: "", name: canonical };
    return ownedRealisticVariantReady(findOwnedRealisticVariant(memory?.characters ?? [], original));
  };
  if (/(designer)/i.test(requestText) && /(realist|fotorealist|mens)/i.test(requestText) && !convertedPortrait("DESIGNER")) {
    proposal.questions.push("DESIGNER Realistisch ontbreekt. Ik stel die variant eerst voor. Er start nog geen betaalde generatie.");
  }
  if (/(rasta)/i.test(requestText) && /(realist|fotorealist|mens)/i.test(requestText) && !convertedPortrait("Rasta")) {
    proposal.questions.push("RASTA Realistisch ontbreekt. Ik stel die variant eerst voor. Er start nog geen betaalde generatie.");
  }
  if (/(designer)/i.test(requestText) && /(realist|fotorealist|mens)/i.test(requestText) && convertedPortrait("DESIGNER")) {
    proposal.questions.push("DESIGNER Realistisch staat al in de bibliotheek. Toon dat bestaande portret eerst. Er start geen nieuwe generatie.");
  }
  if (/(rasta)/i.test(requestText) && /(realist|fotorealist|mens)/i.test(requestText) && convertedPortrait("Rasta")) {
    proposal.questions.push("RASTA Realistisch staat al in de bibliotheek. Toon dat bestaande portret eerst. Er start geen nieuwe generatie.");
  }
  if (/\beva\b/i.test(requestText) && !memoryNames.some((name) => /\beva\b/i.test(name))) {
    proposal.questions.push("Eva staat nog niet als personage in de bibliotheek. Ik stel eerst een stem en, als zij in beeld komt, een referentie voor. Er start nog geen betaalde generatie.");
  }
  const filmBudgets = isAffiliateFilmBrief(requestText)
    ? { a: affiliateFilmBudgetA(), b: affiliateFilmBudgetB(), characters: affiliateCharacterProposals() }
    : null;
  if (filmBudgets) {
    proposal.questions.push("Upload een schermopname of screenshot van de echte affiliatewebsite als die nog niet in de bibliotheek staat. Montage daarvan is 0 HC.");
  }
  const conversation = buildDirectorConversation({
    proposal,
    insight,
    director,
    availableHc,
    memoryNames,
    allowProtectedVariant: Boolean(ownerId),
  });
  const recentMessages = Array.isArray(body?.recentMessages)
    ? body.recentMessages.filter((item: unknown): item is string => typeof item === "string" && item.trim().length > 0)
    : [];
  const latestMessage = typeof body?.latestMessage === "string" && body.latestMessage.trim()
    ? body.latestMessage.trim()
    : (recentMessages.at(-1) ?? thread.at(-1) ?? "");
  const variantHistory = recentMessages.length ? recentMessages.join("\n") : requestText;
  const variantTurn = planCharacterVariantTurn({
    message: findIdentityGroup(memory?.characters ?? [], latestMessage) ? latestMessage : `${variantHistory}\n${latestMessage}`.trim(),
    characters: memory?.characters ?? [],
  });
  if (variantTurn.replyNl) proposal.questions.push(variantTurn.replyNl);
  return NextResponse.json({
    ok: true,
    proposal,
    insight,
    conversation,
    director,
    universal,
    memory,
    variantTurn,
    availableHc,
    ...(body?.quoteForPublicChat === true ? { livePriceHc } : {}),
    isolatedWallet,
    filmBudgets,
    musicStoryboard,
    runPlan,
    rejected,
    loginRequired,
    providerCalls: 0,
    hcReserved: 0,
    hcConsumed: 0,
  });
}
