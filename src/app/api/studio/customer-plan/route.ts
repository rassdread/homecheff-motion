import { assertProductBudget, quoteProducts } from "@/server/studio/product-commercial-handoff";
import { productCommercialRequest, productPreview } from "@/lib/studio-product-commercial";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { buildChatPriceInsight } from "@/lib/studio-chat-price-insight";
import { planChatDirectorTurn } from "@/lib/studio-chat-director";
import { planUniversalDirectorTurn } from "@/lib/studio-universal-director";
import { capabilityHc, getStudioCapability } from "@/lib/studio-universal-capability-registry";
import { buildDirectorConversation } from "@/lib/studio-director-conversation";
import { loadDirectorMemory } from "@/server/studio/director-memory";
import { buildCustomerProposal, usesExistingPerfume, type ProposalReference } from "@/lib/studio-2-customer-proposal";
import { readCustomerIntent } from "@/lib/studio-2-customer-intent";
import { getCentralHcWallet, isHcCentralAdapterReady } from "@/server/studio-account/hc-central-adapter";
import { localCreativeFixtureEnabled } from "@/lib/local-creative-fixture";
import { assertLocalTestDatabase } from "@/server/studio/customer-local-revision";
import { parseCustomerMemory } from "@/lib/studio-2-customer-memory";
import { planCustomerRun } from "@/lib/studio-2-customer-production";
import { chatExecutionUnavailable, legacyChatExecution } from "@/lib/studio-chat-execution";
import { assertLiveReleaseCompatible } from "@/server/studio/live-release-gate";
import { chatPhotoReference, quoteChatPhotoMotion } from "@/server/studio/chat-photo-motion-quote";
import { presetFollowUpBlocked, presetOrderSummary, presetOrderUnavailable, presetStartImage, studioPresetProposal } from "@/lib/studio-preset-proposal";
import { quoteStudioPresetRecipe, studioPresetRecipe, unmatchedPresetChoice } from "@/lib/studio-preset-recipe";
import { planStudioChatTurn } from "@/lib/studio-chat-turn";
import { chatOwnedMontageRequest, planOwnedMontage, type OwnedMontageRequest } from "@/lib/studio-owned-montage";
import { getLibraryAssetForOwner } from "@/server/studio-library/library-asset-service";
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

const MEDIA_ROLES = ["edit", "reference", "product", "outfit", "start", "middle", "end"] as const;
type RawRef = { kind?: unknown; id?: unknown; name?: unknown; role?: unknown; segment?: unknown; variantId?: unknown };

function asReference(ref: RawRef, bindProducts: boolean): ProposalReference | null {
  if (!ref || typeof ref !== "object") return null;
  const kind = typeof ref.kind === "string" ? ref.kind : "";
  const id = typeof ref.id === "string" ? ref.id.trim() : "";
  if (!KINDS.has(kind) || !id) return null;
  const role = MEDIA_ROLES.find((value) => value === ref.role);
  const frame = role === "start" || role === "middle" || role === "end";
  const product = bindProducts && kind === "image" && (role === "product" || role === "reference" || ref.role == null);
  const segment = (frame || product) && typeof ref.segment === "number" && Number.isInteger(ref.segment) && ref.segment >= 1 && ref.segment <= 99 ? ref.segment : frame ? 1 : undefined;
  const variantId = kind === "character" && typeof ref.variantId === "string" ? ref.variantId : undefined;
  return { kind: kind as ProposalReference["kind"], id, name: typeof ref.name === "string" ? ref.name : undefined, role, segment, variantId };
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const messages = Array.isArray(body?.messages) ? body.messages.filter((item: unknown): item is string => typeof item === "string" && item.trim().length > 0) : [];
  const locale = body?.locale === "en" ? "en" : "nl";
  const raw = Array.isArray(body?.references) ? (body.references as RawRef[]) : [];
  const bindProducts = !body?.presetId && !body?.conceptId && !body?.ownedMontage && productCommercialRequest(messages, raw);
  const parsed = raw.map(r => asReference(r, bindProducts)).filter((item): item is ProposalReference => item != null);
  const accepted: ProposalReference[] = [];
  let rejected: ProposalReference[] = [];
  let loginRequired = false;
  const user = await requireUser();
  const ownerId = user instanceof NextResponse ? null : user.id;
  const memoryPromise = ownerId ? loadDirectorMemory(ownerId) : Promise.resolve(null);
  if (parsed.length > 0) {
    if (!ownerId) {
      loginRequired = true;
      rejected = parsed;
    } else {
      for (const item of parsed) {
        const owned = await customerOwnsLibraryReference(ownerId, item);
        const validVariant = !item.variantId || (await memoryPromise)?.identities.some((group) => group.variants.some((variant) => variant.id === item.variantId && variant.characterId === item.id));
        if (owned && validVariant) accepted.push(item);
        else rejected.push(item);
      }
    }
  }
  const brief = publicConceptBrief(typeof body?.conceptId === "string" ? body.conceptId : "");
  const thread = brief ? [brief, ...messages] : messages;
  const intent = readCustomerIntent(thread.join("\n"), locale);
  const library = ownerId ? await matchOwnedEpisodeLibrary(ownerId, messages.join("\n")) : [];
  const merged = [...accepted];
  for (const item of library) {
    if (!merged.some((row) => row.kind === item.kind && row.id === item.id)) merged.push(item);
  }
  const cast = Array.isArray(body?.cast)
    ? body.cast.filter((item: { name?: unknown; kind?: unknown }) => item && typeof item.name === "string" && (item.kind === "woman" || item.kind === "man" || item.kind === "mascot"))
    : undefined;
  const music = intent.parts.includes("remove_music") ? null : parseSelectedMusic(body?.music ? JSON.stringify(body.music) : null);
  const productRequest = bindProducts && !brief;
  const initial = buildCustomerProposal({
    messages: thread,
    references: productRequest ? accepted : merged,
    locale,
    memory: parseCustomerMemory(body?.memory ? JSON.stringify(body.memory) : null),
    cast,
    musicSeconds: music ? clipSeconds(music) : null,
  });
  const preview = productRequest && raw.length === accepted.length && !music &&
    raw.every((r, i) => (r.role == null || r.role === accepted[i]?.role) && (r.segment == null || r.segment === accepted[i]?.segment))
    ? productPreview(initial, thread, accepted, locale === "en") : null;
  const proposal = preview ?? initial;
  let productQuote: Awaited<ReturnType<typeof quoteProducts>> | null = null;
  let productBlock = !productRequest ? null : locale === "en"
    ? "Preview only. Check the four private images, requested options and worker availability."
    : "Alleen een voorstel. Controleer de vier privéfoto’s, de gekozen opties en de beschikbaarheid van de worker.";
  if (preview && ownerId && !(user instanceof NextResponse) && user.isActive && body?.quoteForPublicChat === true && isHcCentralAdapterReady()) {
    try {
      assertProductBudget();
      await assertLiveReleaseCompatible({ customerPaidQueue: true, productScenes: true });
      productQuote = await quoteProducts(ownerId, thread, accepted, locale === "en");
      proposal.totalKnown = proposal.confirmable = true;
      proposal.totalHc = productQuote.quote.totalHc;
      productBlock = null;
    } catch (error) {
      if (error instanceof Error && error.message === "BUDGET_EXCEEDED") {
        productBlock = locale === "en" ? "The four scenes exceed the production budget. No order has been placed." : "De vier scènes overschrijden het productiebudget. Er is niets besteld.";
      } else if (error instanceof Error && error.message === "PRICE_REQUIRED") {
        productBlock = locale === "en" ? "A production step has no HC price." : "Een productiestap heeft nog geen HC-prijs.";
      }
    }
  }
  if (productBlock) {
    proposal.confirmable = proposal.totalKnown = false;
    proposal.basicAction = null;
    proposal.questions = [productBlock];
  }
  const basicScope = proposal.deliverable === "music" || proposal.singleScene;
  const musicStoryboard = music && !basicScope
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
  let insight = buildChatPriceInsight({ proposal, availableHc });
  let livePriceHc: number | null = productQuote?.quote.totalHc ?? null;
  let photoMotionQuote: { hash: string; reference: ProposalReference } | null = null;
  let localMontage: OwnedMontageRequest | null = null;
  const compoundEdit = intent.workflow === "edit_video" && intent.keepExistingPicture && intent.parts.includes("voice_over");
  let publicQuoteUnavailable = productRequest ? productBlock : (proposal.deliverable === "music" && !proposal.basicAction
    ? (proposal.questions[0] ?? (locale === "en" ? "This one-shot request needs more than a single image-to-video action." : "Deze opdracht vraagt meer dan één image-to-video-actie."))
    : compoundEdit
    ? (locale === "en" ? "This combined timeline edit is available as a proposal only. The public production button cannot run it." : "Deze gecombineerde tijdlijnbewerking is alleen beschikbaar als voorstel. De publieke productieknop kan haar niet uitvoeren.")
    : intent.perfumeCommercial && usesExistingPerfume(intent)
      ? (locale === "en" ? "The public production button cannot lock the original bottle as a reference. Catalog rates are shown for planning only." : "De publieke productieknop kan de originele flacon niet als vaste referentie gebruiken. De catalogusprijzen zijn alleen bedoeld voor het voorstel.")
      : intent.perfumeCommercial && proposal.questions.length > 0
        ? (locale === "en" ? "A required product or character reference is missing." : "De benodigde product- of personagereferentie ontbreekt nog.")
        : null);
  if (ownerId && body?.quoteForPublicChat === true && body?.ownedMontage === true && raw.length === accepted.length) {
    const montage = chatOwnedMontageRequest(thread, accepted);
    const capability = getStudioCapability("montage_local");
    if (montage && capability?.availability === "available" && capabilityHc(capability) === 0) {
      try {
        const { music: musicId } = planOwnedMontage(montage);
        const ids = [...montage.videoAssetIds, ...montage.audioAssetIds];
        const assets = await Promise.all(ids.map((id) => getLibraryAssetForOwner(id, ownerId)));
        const track = musicId ? assets[ids.indexOf(musicId)] : null;
        const privateSources = assets.every((asset, index) => {
          if (!asset || !asset.mimeType?.startsWith(montage.videoAssetIds.includes(ids[index]!) ? "video/" : "audio/")) return false;
          if (asset.backingStore === "local_media") return !process.env.VERCEL;
          const url = new URL(asset.downloadUrl || asset.previewUrl || "", request.url);
          return asset.backingStore === "blob_manifest" && url.protocol === "https:" && !url.port && !url.username && !url.password &&
            url.hostname.endsWith(".private.blob.vercel-storage.com") &&
            [`/production/${ownerId}/`, `/studio/${ownerId}/`].some((prefix) => url.pathname.startsWith(prefix));
        });
        if (!privateSources) {
          publicQuoteUnavailable = locale === "en" ? "Select compatible private media from your own library." : "Kies geschikte privébestanden uit je eigen bibliotheek.";
        } else if (musicId && (track?.origin !== "uploaded" || track.sourceKind !== "customer_upload")) {
          publicQuoteUnavailable = locale === "en" ? "Select music you uploaded and are licensed to use." : "Kies zelf geüploade muziek waarvoor je de gebruiksrechten hebt.";
        } else {
          await assertLiveReleaseCompatible({ localMontageQueue: true });
          localMontage = montage;
          publicQuoteUnavailable = null;
        }
      } catch {
        publicQuoteUnavailable = locale === "en" ? "The local editing worker is not available." : "De lokale montageworker is niet beschikbaar.";
      }
    }
  }
  const presetId = typeof body?.presetId === "string" ? body.presetId.trim() : "";
  const preset = presetId ? studioPresetProposal(presetId) : null;
  if (preset) {
    proposal.summary = presetOrderSummary(preset, locale === "en");
    proposal.seconds = preset.seconds;
    proposal.scenes = [`${preset.title}: 1 scène, ${preset.seconds} seconden, 1080p`];
    proposal.shots = [];
    proposal.direction = { ...proposal.direction, sentence: locale === "en" ? `One continuous ${preset.seconds}-second shot.` : `Eén doorlopend shot van ${preset.seconds} seconden.` };
    proposal.production = { ...proposal.production, sentence: locale === "en" ? `${preset.seconds} seconds, 1080p.` : `${preset.seconds} seconden, 1080p.` };
    const estimated = quoteStudioPresetRecipe(presetId, thread);
    if (preset.orderable && estimated) {
      proposal.totalKnown = true;
      proposal.totalHc = estimated.totalHc;
      livePriceHc = estimated.totalHc;
      proposal.summary = presetOrderSummary({
        ...preset,
        checkoutHc: estimated.totalHc,
        recipe: { ...estimated.recipe, generatedAmbience: estimated.ambience },
      }, locale === "en");
      proposal.costs = estimated.lines.map((line) => ({
        id: line.id, action: line.action, status: "priced" as const, hc: line.hc, proposalHc: null, executed: false,
      }));
    }
    if (proposal.interpretation) proposal.interpretation = { ...proposal.interpretation, summary: proposal.summary };
  }
  if (!productRequest && ownerId && body?.quoteForPublicChat === true && thread.length > 0 && !publicQuoteUnavailable && !localMontage) {
    try {
      if (presetId) {
        const followUp = preset ? presetFollowUpBlocked(thread, locale) : null;
        const recipe = presetId ? studioPresetRecipe(presetId) : null;
        const unmatched = recipe ? unmatchedPresetChoice(recipe, thread) : null;
        const reference = presetStartImage(accepted);
        if (!preset?.orderable || followUp || unmatched || !reference || music || brief || user instanceof NextResponse || !user.isActive ||
            isolatedWallet || availableHc == null || !isHcCentralAdapterReady() || rejected.length) {
          publicQuoteUnavailable = followUp
            ?? (unmatched
              ? (locale === "en"
                ? `“${unmatched}” is not available. Choose a listed action. Studio will not silently replace it.`
                : `“${unmatched}” is niet beschikbaar. Kies een getoonde actie. Studio vervangt haar niet stilzwijgend.`)
              : null)
            ?? (!reference
              ? (locale === "en" ? "Choose one private photo or usable character portrait for this preset." : "Kies één privéfoto of bruikbaar personageportret voor deze preset.")
              : null)
            ?? presetOrderUnavailable(preset ?? studioPresetProposal("business-series-guest")!, locale === "en");
          throw new Error("SOURCE_HANDOFF_UNAVAILABLE");
        }
        await assertLiveReleaseCompatible({ chatPhotoMotionQueue: true });
        const quote = await quoteChatPhotoMotion({ ownerId, messages, reference, locale, presetId, references: accepted });
        const quoted = quoteStudioPresetRecipe(presetId, thread);
        livePriceHc = quote.priceHc;
        photoMotionQuote = { hash: quote.hash, reference };
        proposal.totalKnown = true;
        proposal.totalHc = quote.priceHc;
        proposal.seconds = preset?.seconds ?? proposal.seconds;
        proposal.summary = preset ? presetOrderSummary({ ...preset, checkoutHc: quote.priceHc, recipe: quoted?.recipe ? { ...quoted.recipe, generatedAmbience: quoted.ambience } : preset.recipe }, locale === "en") : proposal.summary;
        proposal.scenes = preset ? [`${preset.title}: 1 scène, ${preset.seconds} seconden, 1080p`] : proposal.scenes;
        proposal.shots = [];
        proposal.questions = [];
        proposal.referencePlan = null;
        proposal.costs = (quoted?.lines ?? []).map((line) => ({
          id: line.id, action: line.action, status: "priced" as const, hc: line.hc, proposalHc: null, executed: false,
        }));
        publicQuoteUnavailable = null;
      } else if (proposal.basicAction?.kind === "image_to_video") {
        const reference = raw.length === 1 && accepted.length === 1 && merged.length === 1 ? chatPhotoReference(raw[0]) : null;
        if (!reference || music || brief || intent.creativeFocus === "sport" || user instanceof NextResponse || !user.isActive ||
            isolatedWallet || availableHc == null || !isHcCentralAdapterReady()) {
          throw new Error("SOURCE_HANDOFF_UNAVAILABLE");
        }
        await assertLiveReleaseCompatible({ chatPhotoMotionQueue: true });
        const quote = await quoteChatPhotoMotion({ ownerId, messages, reference, locale });
        if (quote.priceHc !== proposal.totalHc) throw new Error("PRICE_REQUIRED");
        livePriceHc = quote.priceHc;
        photoMotionQuote = { hash: quote.hash, reference };
      } else if (proposal.basicAction?.kind === "music_generation") {
        if (music || brief || user instanceof NextResponse || !user.isActive || isolatedWallet || availableHc == null || !isHcCentralAdapterReady() || rejected.length) {
          throw new Error("DELIVERABLE_UNAVAILABLE");
        }
        livePriceHc = proposal.basicAction.hc;
        proposal.totalKnown = true;
        proposal.totalHc = proposal.basicAction.hc;
        publicQuoteUnavailable = null;
      } else {
        const libraryCharacters = ownerId
          ? await prisma.studioCharacter.findMany({ where: { ownerId }, select: { id: true, name: true }, take: 48 })
          : [];
        const selectedCharacters = [...accepted, ...library]
          .filter((item) => item.kind === "character")
          .map((item) => libraryCharacters.find((row) => row.id === item.id) ?? (item.name ? { id: item.id, name: item.name } : null))
          .filter((item): item is { id: string; name: string } => Boolean(item));
        const execution = legacyChatExecution(
          thread,
          [...accepted, ...library, ...(music ? [{ kind: "audio", id: "selected-music" }] : [])],
          null,
          selectedCharacters,
        );
        if (execution.blocked) {
          publicQuoteUnavailable = chatExecutionUnavailable(execution.blocked, locale === "en");
        } else if (user instanceof NextResponse || !user.isActive || isolatedWallet || availableHc == null || !isHcCentralAdapterReady() || rejected.length) {
          publicQuoteUnavailable = chatExecutionUnavailable("PRICE_REQUIRED", locale === "en");
        } else {
          await assertLiveReleaseCompatible({ customerPaidQueue: true });
          livePriceHc = execution.quote.totalHc;
          proposal.totalKnown = true;
          proposal.totalHc = execution.quote.totalHc;
          proposal.costs = execution.quote.lines.map((line) => ({
            id: line.id,
            action: line.action,
            status: line.reused ? "reuse" as const : "priced" as const,
            hc: line.hc,
            proposalHc: null,
            executed: false,
          }));
          proposal.questions = proposal.questions.filter((question) => !/catalogusprijs|catalog price|prijs/i.test(question));
          publicQuoteUnavailable = null;
        }
      }
    } catch (error) {
      if (!publicQuoteUnavailable) publicQuoteUnavailable = chatExecutionUnavailable(error instanceof Error ? error.message : "", locale === "en");
    }
  }
  const director = planChatDirectorTurn({
    message: thread.at(-1) ?? "",
    earlier: thread.slice(0, -1),
    knownStyle: proposal.style[0] ?? null,
  });
  const universalPlan = planUniversalDirectorTurn({
    message: thread.at(-1) ?? "",
    present: { messages: thread, library: merged },
  });
  const universal = productRequest ? { ...universalPlan, capability: null, hc: livePriceHc, executionAvailable: !!productQuote, requiresApproval: true, missing: proposal.questions, replyNl: [proposal.summary, productBlock].filter(Boolean).join(" ") } : basicScope
    ? { ...universalPlan, capability: getStudioCapability(proposal.deliverable === "music" ? "music_generation" : "motion_render"), missing: proposal.questions, hc: proposal.basicAction?.hc ?? null, requiresApproval: true, ...(!proposal.basicAction || publicQuoteUnavailable ? { executionAvailable: false as const } : {}), replyNl: [proposal.summary, publicQuoteUnavailable].filter(Boolean).join(" ") }
    : compoundEdit || intent.perfumeCommercial
    ? { ...universalPlan, capability: null, missing: [], hc: insight.totalHc, requiresApproval: true, ...(publicQuoteUnavailable ? { executionAvailable: false as const } : {}), replyNl: [proposal.summary, publicQuoteUnavailable].filter(Boolean).join(" ") }
    : universalPlan;
  const memory = await memoryPromise;
  const memoryNames = memory?.characters.map((item) => item.name) ?? [];
  const requestText = thread.join("\n");
  const convertedPortrait = (canonical: string) => {
    const original = memory?.characters.find((item) => officialCanonicalCharacterName(item.name) === canonical && characterVariantKind(item.name) !== "realistic")
      ?? { id: "", name: canonical };
    return ownedRealisticVariantReady(findOwnedRealisticVariant(memory?.characters ?? [], original));
  };
  if (!intent.perfumeCommercial && /(designer)/i.test(requestText) && /(realist|fotorealist|mens)/i.test(requestText) && !convertedPortrait("DESIGNER")) {
    proposal.questions.push("DESIGNER Realistisch ontbreekt. Ik stel die variant eerst voor. Er start nog geen betaalde generatie.");
  }
  if (/(rasta)/i.test(requestText) && /(realist|fotorealist|mens)/i.test(requestText) && !convertedPortrait("Rasta")) {
    proposal.questions.push("RASTA Realistisch ontbreekt. Ik stel die variant eerst voor. Er start nog geen betaalde generatie.");
  }
  if (!intent.perfumeCommercial && /(designer)/i.test(requestText) && /(realist|fotorealist|mens)/i.test(requestText) && convertedPortrait("DESIGNER")) {
    proposal.questions.push("DESIGNER Realistisch staat al in de bibliotheek. Toon dat bestaande portret eerst. Er start geen nieuwe generatie.");
  }
  if (/(rasta)/i.test(requestText) && /(realist|fotorealist|mens)/i.test(requestText) && convertedPortrait("Rasta")) {
    proposal.questions.push("RASTA Realistisch staat al in de bibliotheek. Toon dat bestaande portret eerst. Er start geen nieuwe generatie.");
  }
  if (!productRequest && /\beva\b/i.test(requestText) && !memoryNames.some((name) => /\beva\b/i.test(name))) {
    proposal.questions.push("Eva staat nog niet als personage in de bibliotheek. Ik stel eerst een stem en, als zij in beeld komt, een referentie voor. Er start nog geen betaalde generatie.");
  }
  const filmBudgets = isAffiliateFilmBrief(requestText)
    ? { a: affiliateFilmBudgetA(), b: affiliateFilmBudgetB(), characters: affiliateCharacterProposals() }
    : null;
  if (filmBudgets) {
    proposal.questions.push("Upload een schermopname of screenshot van de echte affiliatewebsite als die nog niet in de bibliotheek staat. Montage daarvan is 0 HC.");
  }
  insight = buildChatPriceInsight({ proposal, availableHc });
  const conversation = buildDirectorConversation({
    proposal,
    insight,
    director,
    availableHc,
    memoryNames,
    allowProtectedVariant: Boolean(ownerId),
  });
  const chatTurn = planStudioChatTurn({
    messages: thread,
    locale,
    presetId: presetId || null,
    hasPhoto: accepted.some((item) => item.kind === "image" || item.kind === "character"),
  });
  if (preview) {
    chatTurn.readyForProposal = true;
    chatTurn.kind = "ready";
    chatTurn.reply = preview.summary;
    conversation.summary = preview.summary;
    conversation.cards = [];
    conversation.qc = [];
    conversation.followUpQuestion = productBlock ?? "";
  } else if (!chatTurn.readyForProposal) {
    conversation.summary = chatTurn.reply;
    conversation.cards = [];
    conversation.qc = [];
    conversation.followUpQuestion = chatTurn.reply;
  } else if (preset) {
    conversation.qc = [];
    conversation.cards = [];
    proposal.questions = proposal.questions.filter((item) => !/5 seconden|5 seconds|79 HC/.test(item));
  }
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
  if (!productRequest && variantTurn.replyNl && !(intent.perfumeCommercial && intent.parts.includes("remove_music"))) proposal.questions.push(variantTurn.replyNl);
  if (!productRequest && publicQuoteUnavailable && body?.quoteForPublicChat === true) proposal.questions.push(publicQuoteUnavailable);
  return NextResponse.json({
    ok: true,
    proposal,
    ...(productQuote ? { productQuoteHash: productQuote.hash } : {}),
    insight,
    conversation,
    director,
    universal,
    memory,
    variantTurn,
    chatTurn,
    availableHc,
    ...(body?.quoteForPublicChat === true ? { livePriceHc, publicQuoteUnavailable, executionUnavailable: publicQuoteUnavailable, localMontage, photoMotionQuote, preset } : {}),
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
