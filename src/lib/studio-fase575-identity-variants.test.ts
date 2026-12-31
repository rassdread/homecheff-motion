import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { parseCharacterLooks, serializeCharacterLooks, upsertCharacterLook } from "./studio-2-character";
import {
  classifyVariantFollowUp,
  collectIdentityVariants,
  findIdentityGroup,
  historicalImportDecision,
  identityPreservedQcPlan,
  missingAffiliateReviewPlates,
  planCharacterVariantTurn,
  requestedVariantChanges,
  selectClothingReferenceVariant,
} from "./studio-character-identity-variants";
import { canonicalCharacterName, findOwnedRealisticVariant } from "./studio-character-production-lock";
import { CHARACTER_RESOLVER_VERSION } from "./studio-release-compatibility";

const designer = {
  id: "cmxgs7h62001xkw08ipk56exl",
  name: "HomeCheff - The Journey - DESIGNER",
  description: "Warm, elegant, confident, playful, sharp humor.",
  appearanceMemory: "Stylized 3D female mascot. Own face, long wavy brown hair, navy beret.",
  visualKeywords: "",
  defaultClothing: "Navy beret, navy HomeCheff apron, navy trousers, black shoes.",
  voiceProfile: "library:Bh4tkGuEEIADxUACafG5",
  createdAt: "2026-12-09T23:51:04.107Z",
};

const designerRealistic = {
  id: "cmy75fsnv0001mr02ppc647ud",
  name: "DESIGNER Realistisch",
  description: "Fotorealistische stijlvariant van HomeCheff - The Journey - DESIGNER. Het oorspronkelijke personage blijft staan.",
  appearanceMemory: "Stylized 3D female mascot. Own face, long wavy brown hair, navy beret.",
  visualKeywords: "photorealistic [identity:parent:cmxgs7h62001xkw08ipk56exl]",
  defaultClothing: "Navy beret, navy HomeCheff apron, navy trousers, black shoes.",
  voiceProfile: "library:Bh4tkGuEEIADxUACafG5",
  portraitConverted: true,
  createdAt: "2026-12-28T10:43:27.835Z",
};

const historicalLookMemory = upsertCharacterLook(designer.appearanceMemory, {
  id: "designer-573b",
  name: "DESIGNER Realistisch 5.73B",
  clothing: "Navy beret, navy HomeCheff apron",
  hair: "golvend bruin haar",
  accessories: "kwast, palet",
  isDefault: false,
  status: "candidate",
  imageUrl: "/api/studio/library/media/hist573basset",
  assetId: "hist573basset",
  style: "fotorealistisch",
  origin: "historische 5.73B-certificering",
  createdAt: "2026-12-24T17:16:40.080Z",
});

const library = [
  { ...designer, appearanceMemory: historicalLookMemory },
  designerRealistic,
  {
    id: "ordinary-anna",
    name: "Anna",
    description: "Vaste klantpersonage.",
    appearanceMemory: upsertCharacterLook("Lang bruin haar.", {
      id: "anna-lila",
      name: "Zakelijke blouse",
      clothing: "lila blouse",
      hair: "kort haar",
      accessories: "",
      isDefault: false,
      status: "approved",
      imageUrl: "/api/studio/library/media/anna-look",
      style: "fotorealistisch",
    }),
    visualKeywords: "",
    defaultClothing: "blauwe trui",
    voiceProfile: "library:anna-voice",
  },
];

test("canonical identity groups realistic variants and stored looks under one character", () => {
  const groups = collectIdentityVariants(library);
  const designerGroup = groups.find((group) => group.identityName === "DESIGNER");
  assert.ok(designerGroup);
  assert.equal(designerGroup?.identityId, designer.id);
  assert.equal(designerGroup?.variants.some((variant) => variant.characterId === designerRealistic.id), true);
  assert.equal(designerGroup?.variants.some((variant) => variant.lookId === "designer-573b"), true);
  assert.equal(
    designerGroup?.variants.find((variant) => variant.lookId === "designer-573b")?.portraitUrl,
    "/api/studio/characters/cmxgs7h62001xkw08ipk56exl/media?kind=look&refId=designer-573b",
  );
  assert.equal(designerGroup?.voiceId, "Bh4tkGuEEIADxUACafG5");
  const anna = groups.find((group) => group.identityName === "Anna");
  assert.equal(anna?.variants.some((variant) => variant.clothing === "lila blouse"), true);
  assert.equal(anna?.variants.some((variant) => variant.hair === "kort haar"), true);
});

test("historical naming differences still resolve to the same identity", () => {
  assert.equal(canonicalCharacterName("HomeCheff - The Journey - DESIGNER"), "DESIGNER");
  assert.equal(canonicalCharacterName("DESIGNER Realistisch"), "DESIGNER");
  const group = findIdentityGroup(library, "Maak DESIGNER fotorealistisch");
  assert.equal(group?.identityId, designer.id);
  const recovered = findOwnedRealisticVariant(library, designer);
  assert.equal(recovered?.id, designerRealistic.id);
});

test("perfume production offers only solo realistic portraits; named affiliate plates still resolve", () => {
  const withSmoke = {
    ...designerRealistic,
    appearanceMemory: upsertCharacterLook(designerRealistic.appearanceMemory, {
      id: "affiliate-plate-smoke",
      name: "Fotorealistische gezamenlijke rookplaat",
      style: "fotorealistisch",
      imageUrl: "/api/studio/library/media/smoke",
      clothing: "", hair: "", accessories: "", isDefault: false, status: "candidate",
    }),
  };
  const message = "Maak een luxe parfumcommercial van 8 seconden met DESIGNER Realistisch. Behoud haar bestaande krullen. Voeg passende elektronische muziek toe.";
  const proposal = planCharacterVariantTurn({ message, characters: [library[0]!, withSmoke] });
  assert.equal(proposal.selected?.characterId, designerRealistic.id);
  assert.equal(proposal.selected?.lookId, null);
  assert.equal(proposal.reuse, true);
  assert.equal(proposal.targetedEdit, false);
  assert.equal(proposal.hc, 0);
  assert.deepEqual(proposal.change, []);
  assert.ok(proposal.keep.includes("bestaande krullen"));
  assert.equal(proposal.variants.some(({ name, lookId }) => /mascot|rookplaat/i.test(name) || lookId === "affiliate-plate-smoke"), false);
  const affiliate = planCharacterVariantTurn({ message: "Gebruik affiliate-plate-smoke bij de affiliatefilm met CHEFF, DESIGNER en RASTA.", characters: [library[0]!, withSmoke] });
  assert.equal(affiliate.selected?.lookId, "affiliate-plate-smoke");
});

test("the latest named character wins when an earlier chat already mentioned another identity", () => {
  const group = findIdentityGroup(
    [
      ...library,
      { id: "cheff-original", name: "HomeCheff - The Journey - CHEFF", description: "Chef", visualKeywords: "", defaultClothing: "schort", voiceProfile: "library:qbcUCuBjo1M1zPB7flaB" },
    ],
    "CHEFF mag als eerste transformeren. Ik wil DESIGNER realistisch maken, met lange volle krullen, blonde highlights en een lila blouse.",
  );
  assert.equal(group?.identityName, "DESIGNER");
});

test("existing variants are reused without starting paid generation or HC debit", () => {
  const turn = planCharacterVariantTurn({
    message: "Ik wil DESIGNER realistisch maken, met lange volle krullen, blonde highlights en een lila blouse.",
    characters: library,
  });
  assert.equal(turn.identityName, "DESIGNER");
  assert.equal(turn.reuse, true);
  assert.equal(turn.needsGeneration, false);
  assert.equal(turn.paidGenerationStarted, false);
  assert.match(turn.replyNl, /bestaande uitvoering|al uitvoeringen/);
  assert.equal(turn.variants.length > 1, true);
});

test("explicit variant selection keeps identity and asks for confirmation before a paid edit", () => {
  const turn = planCharacterVariantTurn({
    message: "Ik kies DESIGNER Realistisch 5.73B als basis. Maak haar haar voller en geef haar een lila blouse.",
    characters: library,
  });
  assert.equal(turn.selected?.lookId, "designer-573b");
  assert.equal(turn.targetedEdit, true);
  assert.equal(turn.paidGenerationStarted, false);
  assert.equal(turn.keep.includes("stem"), true);
  assert.equal((turn.hc ?? 0) > 0, true);
  assert.match(turn.replyNl, /akkoord/);
});

test("candidate C is the photoreal identity base and candidate D is clothing only", () => {
  const withLooks = [
    {
      ...designer,
      appearanceMemory: upsertCharacterLook(historicalLookMemory, {
        id: "designer-lila-3d",
        name: "DESIGNER lila look",
        clothing: "lila blouse, navy pantalon, enkellaarsjes, navy baret",
        hair: "lange golvende bruine haren met honingblonde highlights",
        accessories: "baret",
        isDefault: false,
        status: "candidate",
        imageUrl: "/api/studio/library/media/lila3dasset",
        assetId: "lila3dasset",
        style: "3D-mascotte",
        origin: "twee-beelden-echt",
      }),
    },
    designerRealistic,
    library[2]!,
  ];
  const message = "Gebruik kandidaat C als fotorealistische identiteitsbasis en kandidaat D uitsluitend als kledingreferentie. Pas DESIGNER aan met lange volle bruine krullen, meer haarvolume, subtiele blonde highlights, een lila blouse en een nette pantalon.";
  const turn = planCharacterVariantTurn({ message, characters: withLooks });
  const group = findIdentityGroup(withLooks, message);
  assert.equal(turn.selected?.characterId, designerRealistic.id);
  assert.equal(turn.selected?.lookId, null);
  assert.equal(turn.clothingReference?.lookId, "designer-lila-3d");
  assert.equal(selectClothingReferenceVariant(group!, message)?.lookId, "designer-lila-3d");
  assert.equal(turn.targetedEdit, true);
  assert.equal(turn.paidGenerationStarted, false);
  assert.equal(turn.hc, 14);
  assert.match(turn.replyNl, /identiteitsbasis/);
  assert.match(turn.replyNl, /kledingreferentie/);
  assert.match(turn.replyNl, /akkoord/);
});

test("a follow-up appearance edit stays on DESIGNER and uses the current review portrait", () => {
  const withReview = [
    {
      ...designer,
      appearanceMemory: upsertCharacterLook(historicalLookMemory, {
        id: "targeted-review",
        name: "DESIGNER fotorealistisch ter beoordeling",
        clothing: "lila blouse, nette pantalon",
        hair: "lange volle bruine krullen met subtiele blonde highlights",
        accessories: "",
        isDefault: false,
        status: "candidate",
        imageUrl: "/api/studio/library/media/reviewasset",
        style: "fotorealistisch",
        origin: "gerichte bewerking ter beoordeling",
        createdAt: "2026-12-28T13:08:44.399Z",
      }),
    },
    designerRealistic,
    library[2]!,
    { id: "cheff-original", name: "HomeCheff - The Journey - CHEFF", description: "Chef", visualKeywords: "", defaultClothing: "schort", voiceProfile: "library:qbcUCuBjo1M1zPB7flaB" },
    { id: "rasta-original", name: "HomeCheff - The Journey - Rasta Entrepreneur", description: "Rasta", visualKeywords: "", defaultClothing: "overhemd", voiceProfile: "library:dhwafD61uVd8h85wAZSE" },
  ];
  const message = "De nieuwe DESIGNER komt dichter bij het gewenste uiterlijk, maar is nog niet definitief goedgekeurd. Pas uitsluitend de volgende uiterlijke kenmerken aan: warme lichtbruine huidtint, lange volle natuurlijke spiraalkrullen, subtiele honingblonde highlights, warme bruine ogen. Behoud haar bestaande gezicht, lichaamsbouw en lila blouse. CHEFF en RASTA blijven volledig ongewijzigd.";
  const turn = planCharacterVariantTurn({ message, characters: withReview });
  assert.equal(turn.identityName, "DESIGNER");
  assert.equal(turn.selected?.lookId, "targeted-review");
  assert.equal(turn.targetedEdit, true);
  assert.equal(turn.paidGenerationStarted, false);
  assert.match(turn.replyNl, /akkoord/);
});

test("visual approval saves the named look without starting a paid edit", () => {
  const withReview = [
    {
      ...designer,
      appearanceMemory: upsertCharacterLook(upsertCharacterLook(historicalLookMemory, {
        id: "targeted-review",
        name: "DESIGNER fotorealistisch ter beoordeling",
        clothing: "lila blouse, nette pantalon",
        hair: "lange volle krullen",
        accessories: "",
        isDefault: false,
        status: "candidate",
        imageUrl: "/api/studio/library/media/previousasset",
        style: "fotorealistisch",
        origin: "gerichte bewerking ter beoordeling",
        createdAt: "2026-12-28T12:00:00.000Z",
      }), {
        id: "targeted-review-9287e140",
        name: "DESIGNER fotorealistisch ter beoordeling 87e140",
        clothing: "lila blouse, nette pantalon",
        hair: "lange volle natuurlijke krullen met subtiele honingblonde highlights",
        accessories: "",
        isDefault: false,
        status: "candidate",
        imageUrl: "/api/studio/library/media/approvedasset",
        style: "fotorealistisch",
        origin: "gerichte bewerking ter beoordeling",
        createdAt: "2026-12-28T13:38:05.264Z",
      }),
    },
    designerRealistic,
    library[2]!,
    { id: "cheff-original", name: "HomeCheff - The Journey - CHEFF", description: "Chef", visualKeywords: "", defaultClothing: "schort", voiceProfile: "library:qbcUCuBjo1M1zPB7flaB" },
    { id: "rasta-original", name: "HomeCheff - The Journey - Rasta Entrepreneur", description: "Rasta", visualKeywords: "", defaultClothing: "overhemd", voiceProfile: "library:dhwafD61uVd8h85wAZSE" },
  ];
  const message = "DESIGNER Realistisch, referentie targeted-review-9287e140, is definitief visueel goedgekeurd. Leg deze DESIGNER vast als de canonieke fotorealistische uitvoering. Toon de gezamenlijke start- en eindbeelden ter beoordeling voordat de videogeneratie begint.";
  const turn = planCharacterVariantTurn({ message, characters: withReview });
  assert.equal(turn.identityName, "DESIGNER");
  assert.equal(turn.selected?.lookId, "targeted-review-9287e140");
  assert.equal(turn.selected?.name, "DESIGNER fotorealistisch ter beoordeling 87e140");
  assert.equal(turn.approveCanonical, true);
  assert.equal(turn.targetedEdit, false);
  assert.equal(turn.reviewPlates, false);
  assert.equal(turn.hc, 0);
  assert.equal(turn.paidGenerationStarted, false);
});

test("after canonical save the same request prepares review stills without video", () => {
  const withApproved = [
    {
      ...designer,
      appearanceMemory: upsertCharacterLook(upsertCharacterLook(historicalLookMemory, {
        id: "targeted-review",
        name: "DESIGNER fotorealistisch ter beoordeling",
        clothing: "lila blouse, nette pantalon",
        hair: "lange volle krullen",
        accessories: "",
        isDefault: false,
        status: "candidate",
        imageUrl: "/api/studio/library/media/previousasset",
        style: "fotorealistisch",
        origin: "gerichte bewerking ter beoordeling",
        createdAt: "2026-12-28T12:00:00.000Z",
      }), {
        id: "targeted-review-9287e140",
        name: "DESIGNER fotorealistisch goedgekeurd",
        clothing: "lila blouse, nette pantalon",
        hair: "lange volle natuurlijke krullen met subtiele honingblonde highlights",
        accessories: "",
        isDefault: false,
        status: "approved",
        imageUrl: "/api/studio/library/media/approvedasset",
        style: "fotorealistisch",
        origin: "gerichte bewerking ter beoordeling",
        createdAt: "2026-12-28T13:38:05.264Z",
      }),
    },
    designerRealistic,
    library[2]!,
    { id: "cheff-original", name: "HomeCheff - The Journey - CHEFF", description: "Chef", visualKeywords: "", defaultClothing: "schort", voiceProfile: "library:qbcUCuBjo1M1zPB7flaB" },
    { id: "rasta-original", name: "HomeCheff - The Journey - Rasta Entrepreneur", description: "Rasta", visualKeywords: "", defaultClothing: "overhemd", voiceProfile: "library:dhwafD61uVd8h85wAZSE" },
  ];
  const message = "DESIGNER Realistisch, referentie targeted-review-9287e140, is definitief visueel goedgekeurd. Leg deze DESIGNER vast als de canonieke fotorealistische uitvoering. Toon de gezamenlijke start- en eindbeelden ter beoordeling voordat de videogeneratie begint.";
  const turn = planCharacterVariantTurn({ message, characters: withApproved });
  assert.equal(turn.identityName, "DESIGNER");
  assert.equal(turn.approveCanonical, false);
  assert.equal(turn.reviewPlates, true);
  assert.equal(turn.targetedEdit, false);
  assert.equal(turn.hc, 42);
  assert.equal(turn.paidGenerationStarted, false);
  assert.match(turn.replyNl, /videogeneratie start pas/);
  assert.equal(missingAffiliateReviewPlates(withApproved), 3);
  const withWalk = withApproved.map((row) => row.id === designerRealistic.id
    ? {
      ...row,
      appearanceMemory: upsertCharacterLook(row.appearanceMemory ?? "", {
        id: "affiliate-plate-walk",
        name: "Gezamenlijke startplaat mascottes",
        clothing: "originele mascottekleding",
        hair: "",
        accessories: "",
        isDefault: false,
        status: "candidate",
        imageUrl: "/api/studio/library/media/walkplate",
        style: "originele mascotte",
        origin: "gezamenlijke beoordelingsplaat",
        createdAt: "2026-12-28T14:44:00.000Z",
      }),
    }
    : row);
  const resume = planCharacterVariantTurn({ message, characters: withWalk });
  assert.equal(missingAffiliateReviewPlates(withWalk), 2);
  assert.equal(resume.hc, 28);
});

test("approved plate and portrait corrections select the exact source image", () => {
  const withPlates = [
    {
      ...designer,
      appearanceMemory: upsertCharacterLook(designer.appearanceMemory, {
        id: "targeted-review-9287e140",
        name: "DESIGNER fotorealistisch goedgekeurd",
        clothing: "lila blouse, nette pantalon",
        hair: "lange volle natuurlijke krullen met subtiele honingblonde highlights",
        accessories: "",
        isDefault: false,
        status: "approved",
        imageUrl: "/api/studio/library/media/approvedasset",
        style: "fotorealistisch",
        origin: "gerichte bewerking ter beoordeling",
        createdAt: "2026-12-28T13:38:05.264Z",
      }),
    },
    {
      ...designerRealistic,
      appearanceMemory: upsertCharacterLook(
        upsertCharacterLook(designerRealistic.appearanceMemory ?? "", {
          id: "affiliate-plate-walk",
          name: "Gezamenlijke startplaat mascottes",
          clothing: "originele mascottekleding",
          hair: "",
          accessories: "",
          isDefault: false,
          status: "candidate",
          imageUrl: "/api/studio/library/media/walkplate",
          style: "originele mascotte",
          origin: "gezamenlijke beoordelingsplaat",
          createdAt: "2026-12-28T14:44:00.000Z",
        }),
        {
          id: "affiliate-plate-reveal",
          name: "Gezamenlijke eindplaat fotorealistisch",
          clothing: "goedgekeurde realistische kleding",
          hair: "",
          accessories: "",
          isDefault: false,
          status: "candidate",
          imageUrl: "/api/studio/library/media/revealplate",
          style: "fotorealistisch",
          origin: "gezamenlijke beoordelingsplaat",
          createdAt: "2026-12-28T15:45:00.000Z",
        },
      ),
    },
    library[2]!,
    { id: "cheff-original", name: "HomeCheff - The Journey - CHEFF", description: "Chef", visualKeywords: "", defaultClothing: "schort", voiceProfile: "library:qbcUCuBjo1M1zPB7flaB" },
    { id: "rasta-original", name: "HomeCheff - The Journey - Rasta Entrepreneur", description: "Rasta", visualKeywords: "", defaultClothing: "overhemd", voiceProfile: "library:dhwafD61uVd8h85wAZSE" },
  ];
  const portrait = planCharacterVariantTurn({
    message: "Ik kies DESIGNER Realistisch als basis. Maak het canonieke DESIGNER-portret overtuigend menselijker, met behoud van haar goedgekeurde identiteit, krullen, highlights en uitstraling. Verbeter huidtextuur, poriën en fotorealisme.",
    characters: withPlates,
  });
  assert.equal(portrait.selected?.characterId, designerRealistic.id);
  assert.equal(portrait.selected?.lookId, null);
  assert.equal(portrait.targetedEdit, true);
  assert.equal(portrait.reviewPlates, false);
  assert.equal(portrait.hc, 14);
  const reveal = planCharacterVariantTurn({
    message: "Ik kies DESIGNER Realistisch als basis. Verbeter het fotorealisme van CHEFF, DESIGNER en RASTA op de fotorealistische eindplaat affiliate-plate-reveal. Maak tegelijkertijd het CHEFF-schort volledig blanco.",
    characters: withPlates,
  });
  assert.equal(reveal.selected?.lookId, "affiliate-plate-reveal");
  assert.equal(reveal.targetedEdit, true);
  assert.equal(reveal.hc, 14);
  const walk = planCharacterVariantTurn({
    message: "Ik kies DESIGNER Realistisch als basis. Verwijder alle tekst van het CHEFF-schort op de originele mascotte-startplaat affiliate-plate-walk. Het schort moet volledig blanco.",
    characters: withPlates,
  });
  assert.equal(walk.selected?.lookId, "affiliate-plate-walk");
  assert.equal(walk.targetedEdit, true);
  assert.equal(walk.reviewPlates, false);
  assert.equal(walk.paidGenerationStarted, false);
});

test("a later preservation sentence does not steal the DESIGNER edit identity", () => {
  const group = findIdentityGroup(
    [
      ...library,
      { id: "cheff-original", name: "HomeCheff - The Journey - CHEFF", description: "Chef", visualKeywords: "", defaultClothing: "schort", voiceProfile: "library:qbcUCuBjo1M1zPB7flaB" },
      { id: "cheff-real", name: "CHEFF Realistisch", description: "Fotorealistische stijlvariant", visualKeywords: "photorealistic [identity:parent:cheff-original]", defaultClothing: "schort", voiceProfile: "library:qbcUCuBjo1M1zPB7flaB", portraitConverted: true },
    ],
    "Gebruik kandidaat C als fotorealistische identiteitsbasis en kandidaat D uitsluitend als kledingreferentie. Pas DESIGNER aan naar het oorspronkelijke droomvrouwconcept. RASTA is goedgekeurd. CHEFF blijft ongewijzigd.",
  );
  assert.equal(group?.identityName, "DESIGNER");
});

test("follow-up instructions stay on the same identity and voice", () => {
  assert.equal(classifyVariantFollowUp("Maak haar haar voller."), "fuller-hair");
  assert.equal(classifyVariantFollowUp("Geef haar een andere blouse."), "change-clothing");
  assert.equal(classifyVariantFollowUp("Gebruik dezelfde vrouw in een andere omgeving."), "same-person-new-place");
  assert.equal(classifyVariantFollowUp("Gebruik haar originele stem."), "original-voice");
  assert.equal(classifyVariantFollowUp("Maak haar weer cartoonachtig."), "make-cartoon");
  assert.equal(classifyVariantFollowUp("Gebruik de versie uit mijn vorige video."), "previous-video-version");
  assert.equal(classifyVariantFollowUp("Bewaar deze uitvoering als extra variant."), "save-extra-variant");
  assert.equal(classifyVariantFollowUp("Gebruik deze variant voortaan standaard voor zakelijke video's."), "default-for-business");
  const voice = planCharacterVariantTurn({ message: "DESIGNER: gebruik haar originele stem.", characters: library });
  assert.match(voice.replyNl, /bestaande stem/);
  assert.equal(voice.paidGenerationStarted, false);
});

test("requested hair and clothing changes stay separate from identity", () => {
  const changes = requestedVariantChanges("lange volle krullen, subtiele blonde highlights en een lila blouse");
  assert.equal(changes.hair.includes("lange volle krullen"), true);
  assert.equal(changes.clothing.includes("lila blouse"), true);
  const qc = identityPreservedQcPlan();
  assert.equal(qc.identityGuaranteed, false);
  assert.equal(qc.unapprovedCannotBecomeDefault, true);
  assert.equal(qc.keep.includes("stem"), true);
  assert.equal(qc.mayChange.includes("kleding"), true);
});

test("an unapproved candidate is not treated as the default look", () => {
  const parsed = parseCharacterLooks(historicalLookMemory);
  const look = parsed.looks.find((row) => row.id === "designer-573b");
  assert.equal(look?.isDefault, false);
  assert.equal(look?.status, "candidate");
  const archived = serializeCharacterLooks(parsed.text, parsed.looks.map((row) => row.id === "designer-573b" ? { ...row, status: "archived" as const } : row));
  const groups = collectIdentityVariants([{ ...designer, appearanceMemory: archived }, designerRealistic]);
  assert.equal(groups[0]?.variants.some((variant) => variant.lookId === "designer-573b"), false);
});

test("historical import stays blocked without proven ownership or matching hash", () => {
  assert.deepEqual(historicalImportDecision({
    ownerEmail: "other@example.com",
    expectedOwnerEmail: "steve@homecheff.eu",
    sha256: "2999b2759112924f92d136d5e801c3229aad1614bad6c640f2c28718886d8a91",
    expectedSha256: "2999b2759112924f92d136d5e801c3229aad1614bad6c640f2c28718886d8a91",
  }), { ok: false, code: "OWNER_UNPROVEN" });
  assert.deepEqual(historicalImportDecision({
    ownerEmail: "steve@homecheff.eu",
    expectedOwnerEmail: "steve@homecheff.eu",
    sha256: "deadbeef",
    expectedSha256: "2999b2759112924f92d136d5e801c3229aad1614bad6c640f2c28718886d8a91",
  }), { ok: false, code: "HASH_MISMATCH" });
  assert.deepEqual(historicalImportDecision({
    ownerEmail: "steve@homecheff.eu",
    expectedOwnerEmail: "steve@homecheff.eu",
    sha256: "2999b2759112924f92d136d5e801c3229aad1614bad6c640f2c28718886d8a91",
    expectedSha256: "2999b2759112924f92d136d5e801c3229aad1614bad6c640f2c28718886d8a91",
  }), { ok: true });
});

test("ordinary customers get the same identity grouping without mascot hardcoding", () => {
  const turn = planCharacterVariantTurn({
    message: "Ik wil Anna realistisch maken met een lila blouse.",
    characters: library,
  });
  assert.equal(turn.identityName, "Anna");
  assert.equal(turn.reuse, true);
  assert.equal(turn.paidGenerationStarted, false);
});

test("variant selection, private media and comparison stay on authenticated Studio routes", () => {
  const select = readFileSync(new URL("../app/api/studio/characters/variant-select/route.ts", import.meta.url), "utf8");
  const media = readFileSync(new URL("../app/api/studio/library/media/[assetId]/route.ts", import.meta.url), "utf8");
  const watch = readFileSync(new URL("../components/studio-2/media-watch.tsx", import.meta.url), "utf8");
  const compare = readFileSync(new URL("../app/studio/app/beoordeling/page.tsx", import.meta.url), "utf8");
  const plan = readFileSync(new URL("../app/api/studio/customer-plan/route.ts", import.meta.url), "utf8");
  assert.equal(select.includes("requireActiveUser"), true);
  assert.equal(select.includes("paidGenerationStarted: false"), true);
  assert.equal(select.includes("hcConsumed: 0"), true);
  assert.equal(media.includes("getLibraryAssetForOwner"), true);
  assert.equal(media.includes("private, no-store"), true);
  assert.equal(watch.includes("?edit=1"), true);
  assert.equal(watch.includes("`/api/studio/library/media/${assetId}`"), true);
  assert.equal(compare.includes("getAuthenticatedUser"), true);
  assert.equal(compare.includes("collectIdentityVariants"), true);
  assert.equal(plan.includes("planCharacterVariantTurn"), true);
  assert.equal(plan.includes("latestMessage"), true);
  assert.equal(plan.includes("recentMessages"), true);
  const proposal = readFileSync(new URL("../app/studio/app/proposal/page.tsx", import.meta.url), "utf8");
  assert.equal(proposal.includes("latestMessage: messages.at(-1)"), true);
  assert.equal(proposal.includes("recentMessages: messages.slice(-8)"), true);
  assert.equal(proposal.includes("/api/studio/characters/variant-edit"), true);
  assert.equal(proposal.includes("/api/studio/characters/variant-approve"), true);
  assert.equal(proposal.includes("/api/studio/affiliate-review-plates"), true);
  assert.equal(proposal.includes("confirmed: true"), true);
  const plates = readFileSync(new URL("../server/studio/studio-affiliate-review-plates.ts", import.meta.url), "utf8");
  const sourceFetch = readFileSync(new URL("./openai-image-generation.ts", import.meta.url), "utf8");
  assert.equal(plates.includes("storedImageDataUrl(input.viewer.id, billed.result.referenceImageUrl)"), true);
  assert.equal(plates.includes("platePreview(plateOwnerId, lookId)"), true);
  assert.equal(sourceFetch.includes("fetchStudioBlob"), true);
  assert.equal(sourceFetch.includes("decodeDataImageUrl"), true);
  const editRoute = readFileSync(new URL("../app/api/studio/characters/variant-edit/route.ts", import.meta.url), "utf8");
  const editService = readFileSync(new URL("../server/studio/studio-character-variant-edit.ts", import.meta.url), "utf8");
  const imageCore = readFileSync(new URL("../server/studio/studio-image-generation-core.ts", import.meta.url), "utf8");
  assert.equal(editRoute.includes("requireActiveUser"), true);
  assert.equal(editRoute.includes("confirmed: body?.confirmed === true"), true);
  assert.equal(editService.includes("canonicalSaved: false"), true);
  assert.equal(editService.includes("isDefault: false"), true);
  assert.equal(editService.includes("STYLE_REFERENCE_ONLY"), true);
  assert.equal(editService.includes("targeted-review"), true);
  assert.equal(editService.includes("affiliate-plate-walk"), true);
  assert.equal(editService.includes("affiliate-plate-reveal"), true);
  assert.equal(editService.includes("fully blank"), true);
  assert.equal(imageCore.includes("referenceImages: params.referenceImages"), true);
  assert.equal(CHARACTER_RESOLVER_VERSION, "575-identity-variant-v1");
});

test("canonical DESIGNER portrait approval selects the improved portrait, not the latest plate correction", () => {
  const withPortraitAndPlates = [
    designer,
    {
      ...designerRealistic,
      appearanceMemory: upsertCharacterLook(upsertCharacterLook(upsertCharacterLook("", {
        id: "targeted-review-2a0f0f35",
        name: "DESIGNER Realistisch ter beoordeling 0f0f35",
        clothing: "lila blouse, nette pantalon",
        hair: "lange volle natuurlijke krullen met subtiele honingblonde highlights",
        accessories: "",
        isDefault: false,
        status: "candidate",
        imageUrl: "/api/studio/library/media/portraitasset",
        style: "fotorealistisch",
        origin: "gerichte bewerking ter beoordeling",
        createdAt: "2026-12-28T16:20:45.392Z",
      }), {
        id: "targeted-review-2f156900",
        name: "Gezamenlijke eindplaat fotorealistisch ter beoordeling 156900",
        clothing: "goedgekeurde realistische kleding, blanco CHEFF-schort",
        hair: "",
        accessories: "",
        isDefault: false,
        status: "candidate",
        imageUrl: "/api/studio/library/media/revealasset",
        style: "fotorealistisch",
        origin: "gerichte bewerking ter beoordeling",
        createdAt: "2026-12-28T16:23:43.752Z",
      }), {
        id: "targeted-review-74cbe995",
        name: "Gezamenlijke startplaat mascottes ter beoordeling cbe995",
        clothing: "originele mascottekleding, blanco CHEFF-schort",
        hair: "",
        accessories: "",
        isDefault: false,
        status: "candidate",
        imageUrl: "/api/studio/library/media/walkasset",
        style: "originele mascotte",
        origin: "gerichte bewerking ter beoordeling",
        createdAt: "2026-12-28T16:41:06.490Z",
      }),
    },
    library[2]!,
  ];
  const turn = planCharacterVariantTurn({
    message: "Leg het verbeterde DESIGNER-portret definitief vast als canonieke fotorealistische referentie.",
    characters: withPortraitAndPlates,
  });
  assert.equal(turn.approveCanonical, true);
  assert.equal(turn.selected?.lookId, "targeted-review-2a0f0f35");
  assert.equal(turn.selected?.characterId, designerRealistic.id);
  assert.equal(turn.hc, 0);
  const approve = readFileSync(new URL("../server/studio/studio-character-variant-approve.ts", import.meta.url), "utf8");
  assert.equal(approve.includes("turn.selected.characterId"), true);
  assert.equal(approve.includes("realistic.appearanceMemory"), true);
});
