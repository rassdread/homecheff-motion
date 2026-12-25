# Studio — fase 5.75 LIVE INTELLIGENT STUDIO & AFFILIATE FILM PRODUCTION

Datum: 25 december 2026.  
Uitgangspunt: fase 5.74, frontend en worker `d3b3d250`.  
Film: **HomeCheff: The Transformation**.  
Overkoepelend project: `cmy2u04av0007l208etwgblpc`.  
Account: Steve, `cmszybweq0000jl046b7qqvt5`, `steve@homecheff.eu`.

Software, live chat, echte media en blokkades zijn hieronder gescheiden. Onbekende kosten blijven onbekend.

## 1. Actuele live stand bij afronding

| Controle | Actuele stand |
|---|---|
| Frontend | `329e5b97f1ed774bf1e12e7b7f25a0f1f0b83e33`, Vercel `dpl_J67CUbppAWbC4tWiKrjiir7KNQqo` |
| Worker | `329e5b97f1ed774bf1e12e7b7f25a0f1f0b83e33` |
| Compatibility | `ok: true`, `shaMatch: true`, `contractMatch: true` |
| Wallet Steve | 2356 HC vóór en na |
| Project | `needs_review` / `PLATE_QC_FAILED` |
| Tijdelijke 5.75-vlaggen | verwijderd en na redeploy niet meer actief |
| `STUDIO_CUSTOMER_LLM` | niet gezet |
| Publieke 1080p / lipsync | `catalogHc: null` |
| Tests | 5993/5993 |

Na deze docs-commit kan de SHA opnieuw wijzigen. De compatibility gate blijft leidend.

## 2. Waarom Customer LLM eerder uit stond

`OPENAI_API_KEY` stond op Vercel production. `STUDIO_CUSTOMER_LLM` ontbrak. De bestaande chat vroeg al om live LLM en viel terug op deterministische antwoorden. Publieke betaalde chat moest dicht blijven, daarom is geen globale `STUDIO_CUSTOMER_LLM=1` gezet.

5.75 gebruikte bestaande serverflags, alleen voor Steve, met expiry:

- `STUDIO_CUSTOMER_LLM_TEST_575`
- `STUDIO_CUSTOMER_LLM_TEST_575_EXPIRES`
- later `STUDIO_PAID_TEST_575`
- later `STUDIO_PAID_TEST_575_EXPIRES`

Clientparameters konden die scope niet verruimen. Andere accounts kregen `LIVE_LLM_NOT_PERMITTED` of geen paid gate.

## 3. Hergebruikte architectuur

Geen parallelle chat-, productie-, pricing- of characterlaag.

Hergebruikt: Customer LLM, Studio-chat, conversation draft, character library en variants, resolver, voice library, storyboard, cinematic transformation, production orchestrator, job recovery, private storage, QC, Vidu/OpenAI-adapters, pricing catalog, HC-wallet, cost ledger, media lineage, montage, release compatibility.

Modelrouting:

- eenvoudige interpretatie: `gpt-6-luna`
- creatieve chat en planning: `gpt-6.2-sol`

Chatplafond `$0,50`. Mediaplafond `$2,50`. Ongebruikt chatbudget is niet naar media gegaan.

## 4. Live gesprek

Eén initiële klantopdracht startte het filmproject. Studio antwoordde live, stelde vervolgvragen en nam latere keuzes over.

Werkelijke fragmenten:

- Opening: nachtelijke montagekamer, daarna “De wereld aan de andere kant”.
- Klant: CHEFF eerst; RASTA en DESIGNER blijven mascottes; doelgroep koks, tuiniers en makers.
- Duur eerst 60–75 s voorgesteld, daarna gewijzigd naar ongeveer 45 s.
- CTA: “Ontdek het affiliateprogramma”.
- Opening later aangescherpt tot 5 s, zonder stem en zonder lipsync.

Herladen van `/studio/app/proposal?projectId=cmy2u04av0007l208etwgblpc` herstelde het gesprek. Screenshots:

- `docs/fase575-screens/fase575-opening-llm-reply.png`
- `docs/fase575-screens/fase575-restored-conversation.png`
- `docs/fase575-screens/fase575-qc-discussion.png`

Beperkingen die live zichtbaar bleven:

- de banner “Je wilt een nieuwe video” bleef staan;
- de regisseurskaarten bleven beschikbaar onder “Voorstellen, controles en kosten”;
- de laatste follow-up over het 5s-fragment zette `durationSeconds` in de draft op 5, terwijl het gesprek de filmkeuze van ongeveer 45 s nog bevat.

## 5. Personages en ontbrekende varianten

| Personage | ID | Stand |
|---|---|---|
| Originele CHEFF | `cmxgs7c7h000xkw08txg58duk` | mascotte, portret 1024×1024, voiceLock, kledinglock in defaultClothing |
| CHEFF Realistisch | `cmy1tpn0f00012j15czoyx3t1` | portret 1024×1536, voiceLock, zelfde kleding |
| RASTA | `cmxgs7euv001fkw08764lu15b` | realistische variant ontbreekt |
| DESIGNER | `cmxgs7h62001xkw08ipk56exl` | realistische variant ontbreekt |

Private portretten gaven 200 voor Steve. Unauthenticated plate: 401. Directe private blob: 403.

RASTA- en DESIGNER-varianten zijn niet gegenereerd.

## 6. Affiliate-informatie

Live gecontroleerd op `https://homecheff.eu/affiliate?product=studio#commissies`.

- Commissie ontstaat alleen bij qualifying paid use.
- Geen gegarandeerd inkomen.
- Basic €19,50 / Pro €49,50 / Premium €99,50 direct per paid invoice.
- Studio-voorbeeld €8,22 per qualifying billing period.
- Commissie is een deel van eligible platform revenue, niet van verkoopwaarde, HC-waarde of btw.
- CTA blijft `https://homecheff.eu/affiliate?product=studio#commissies`.

## 7. Storyboard en begroting

Voorlopig storyboard uit het gesprek, vóór de 5s-fragmentinstructie:

1. Opening: originele CHEFF, drempel, transformatie naar CHEFF Realistisch.
2. CHEFF Realistisch blijft dezelfde variant.
3. RASTA en DESIGNER blijven mascottes tot officiële realistische varianten bestaan.
4. Tweede deur blijft mysterieus; slot met “Ontdek het affiliateprogramma”.

Gewenste filmlengte na klantwijziging: ongeveer 45 seconden.

Publieke catalogus:

- beeldgeneratie 12 HC
- stemgeneratie 8 HC
- vision in de afgeschermde quote 8 HC
- 1080p en lipsync publiek ongeprijsd, niet 0

Afgeschermde 5.75-quote voor de 5s CHEFF-opening, alleen tijdens de paid flag:

- 71 HC technische klantindicatie
- `chargeHc: false`
- `expectedProviderUsd: 0.387`
- de quote telde één plaat; de start-endroute maakt een startplaat en een eindplaat

Volledige filmbegroting kan geen publiek totaal geven zolang 1080p en lipsync ongeprijsd zijn. Een normale klantprijs voor de hele film is daarom niet vastgesteld. Providerindicatie voor alleen de opening, als de QC was geslaagd: startplaat gemeten, eindplaat niet gemaakt, 5 s Q3 Turbo 1080p = 65 credits × $0,005 = $0,325.

Publieke catalogusprijzen zijn niet gewijzigd. Inactieve prijsvoorstellen zijn niet geactiveerd.

## 8. Eerste CHEFF-transformatie

Preflight vóór de paid flag:

- LLM live voor Steve
- geauthenticeerde chat
- project `cmy2u04av0007l208etwgblpc`
- frontend en worker `329e5b97`
- beide CHEFF-portretten bereikbaar
- private media beschermd
- Vidu start-end2video beschikbaar in de bestaande adapter
- plate-reserve verhoogd naar `$0,25` omdat `$0,04` geen veilige gpt-image-2-bovengrens is

Uitgevoerd:

- startplaat `scene-1` gegenereerd uit bestaande CHEFF-referentie
- vision-QC uitgevoerd
- productie gestopt op `PLATE_QC_FAILED`

Niet uitgevoerd:

- eindplaat
- start-end2video
- lipsync
- masterclip
- RASTA/DESIGNER-generatie
- volledige film

Visuele controle van de startplaat: herkenbare CHEFF-mascotte, witte muts, wit jasje, groene das, groen schort, witte handschoenen, zwarte schoenen. Het schort toont **CHEF** in plaats van **CHEFF**. Dat is een bewezen QC-fail. Verdere betaalde productie is gestopt. Geen automatische retry.

Review: `docs/fase575-screens/fase575-plate-qc-review.png`.  
Private plate: `/api/studio/owned-media?projectId=cmy2u04av0007l208etwgblpc&kind=live-plate&id=scene-1`.

Studio besprak daarna in hetzelfde gesprek: plaat gemaakt, schorttekst afgekeurd, geen nieuwe productie, voorstel om de ontbrekende F op een kopie te zetten.

## 9. Kosten en wallet

Chat, vandaag, Steve, `studio_customer_llm`:

- 17 calls
- bekend totaal `$0,139252`
- resterend chatbudget `$0,360748` van `$0,50`

Media op dit project:

| Post | Werkelijk | Certainty |
|---|---|---|
| scene-plate gpt-image | `$0,020257` | calculated |
| multimodal vision | `$0,005614` | calculated |
| lokale QC | `$0,0018` | estimated, intern |
| notificatie | `$0,0004` | estimated, intern |
| eindplaat | niet gemaakt | — |
| Vidu-motion | niet gestart | — |

Bekende extra providerkost chat + media: `$0,165123`.  
Resterend mediabudget van de bekende providerkost: `$2,474129` van `$2,50`.  
Cumulatief nieuw plafond `$3,00` niet overschreden.

HC afgeschreven: 0. Wallet 2356 → 2356.

5.73F-kosten blijven apart en zijn niet als nul behandeld.

## 10. Intrekken en hervatten

Na de proef zijn de vier tijdelijke 5.75-vlaggen verwijderd en is production opnieuw gedeployed. Live controle: `LIVE_LLM_NOT_PERMITTED`, `providerCalls: 0`. Shielded quote niet meer beschikbaar. Geen open pending/running jobs.

Behouden: chatgeschiedenis, project, startplaat, QC, kosten, planning.  
Hervatten kan vanuit hetzelfde gesprek, maar alleen met een nieuw goedgekeurd budget en opnieuw gezette tijdelijke flags.

Volgende voorgestelde stap, nog niet uitgevoerd: startplaat herstellen tot het schort CHEFF toont, daarna pas eindplaat en 5s start-endclip. Geen RASTA/DESIGNER-transformatie in die stap.

## 11. Verificatietabel

| Vlag | Status | Toelichting |
|---|---|---|
| EXISTING_CHAT_ARCHITECTURE_REUSED | SOFTWARE_VERIFIED | bestaande chat, draft, LLM en productie |
| CUSTOMER_LLM_ROOT_CAUSE_IDENTIFIED | LIVE_VERIFIED | `STUDIO_CUSTOMER_LLM` ontbrak; key aanwezig |
| CUSTOMER_LLM_LIVE_CONNECTED | LIVE_VERIFIED | live `gpt-6.2-sol` / `gpt-6-luna` tijdens de test |
| CUSTOMER_LLM_TEST_ACCESS_SCOPED | LIVE_VERIFIED | alleen Steve, server-side, expiry |
| PUBLIC_PAID_CHAT_REMAINS_CLOSED | LIVE_VERIFIED | publieke flag uit; na revoke ook Steve dicht |
| NATURAL_CONVERSATION_LIVE_VERIFIED | LIVE_VERIFIED | vrije tekst en LLM-antwoorden |
| FREE_TEXT_FOLLOW_UP_VERIFIED | LIVE_VERIFIED | meerdere vrije follow-ups |
| CONTEXTUAL_CLARIFICATION_VERIFIED | LIVE_VERIFIED | Studio vroeg door en nam antwoorden over |
| CREATIVE_COLLABORATION_VERIFIED | LIVE_VERIFIED | verhaal, opening, duurwijziging |
| CONVERSATION_CONTEXT_RELOAD_VERIFIED | LIVE_VERIFIED | herladen hield project en replies |
| CHARACTER_VARIANT_SELECTION_LIVE_VERIFIED | LIVE_VERIFIED | originele CHEFF vs CHEFF Realistisch |
| PRODUCTION_PROPOSAL_IN_CHAT_VERIFIED | LIVE_VERIFIED | opening, duur, kosten in chat |
| SINGLE_INITIAL_REQUEST_VERIFIED | LIVE_VERIFIED | één openingsopdracht |
| SINGLE_CONVERSATION_FILM_PROJECT_CREATED | LIVE_VERIFIED | `cmy2u04av0007l208etwgblpc` |
| MODULAR_STORYBOARD_CREATED | LIVE_VERIFIED | 4 scènes in het gesprek; draft later versmald tot 5s-fragment |
| AFFILIATE_INFORMATION_VERIFIED | LIVE_VERIFIED | live affiliatepagina |
| COMPLETE_FILM_BUDGET_PREPARED | INCONCLUSIVE | catalogus deels bekend; 1080p/lipsync ongeprijsd, geen publiek totaal |
| EXISTING_CHEFF_MEDIA_REUSED | MEDIA_VERIFIED | bestaande portretten als referentie |
| MISSING_CHARACTER_VARIANTS_IDENTIFIED | LIVE_VERIFIED | RASTA/DESIGNER realistisch ontbreken |
| TRANSFORMATION_PREFLIGHT_PASSED | LIVE_VERIFIED | flags, SHA, portretten, budget |
| TRANSFORMATION_PROVIDER_CAPABILITIES_VERIFIED | SOFTWARE_VERIFIED | start-end2video in bestaande adapter; live clip niet gemaakt |
| TRANSFORMATION_CLIP_GENERATED | BLOCKED | gestopt na startplaat-QC |
| REAL_TRANSFORMATION_MEDIA_VERIFIED | BLOCKED | geen transformatieclip |
| CANONICAL_IDENTITY_PRESERVED | INCONCLUSIVE | startplaat herkenbaar als CHEFF, maar QC/identiteit niet volledig bewezen |
| REALISTIC_VARIANT_RECOGNIZABLE | BLOCKED | eindplaat en clip niet gemaakt |
| WARDROBE_CONTINUITY_VERIFIED | BLOCKED | schort toont CHEF i.p.v. CHEFF |
| TRANSFORMATION_QC_PASSED | BLOCKED | `PLATE_QC_FAILED` |
| REUSABLE_FILM_MASTER_SAVED | BLOCKED | geen master |
| MASTER_PLAYBACK_VERIFIED | BLOCKED | geen master |
| MASTER_DOWNLOAD_VERIFIED | BLOCKED | geen master |
| CONTINUED_DISCUSSION_IN_SAME_CHAT_VERIFIED | LIVE_VERIFIED | QC-bespreking in hetzelfde project |
| CHAT_BUDGET_ENFORCED | LIVE_VERIFIED | `$0,139252` ≤ `$0,50` |
| MEDIA_BUDGET_ENFORCED | LIVE_VERIFIED | bekende media `$0,025871` ≤ `$2,50`; productie stopte vóór motion |
| ACTUAL_CHAT_PROVIDER_COST | LIVE_VERIFIED | `$0,139252` |
| ACTUAL_MEDIA_PROVIDER_COST | LIVE_VERIFIED | `$0,025871` bekend; lokale QC/notificatie estimated |
| TOTAL_ADDITIONAL_PROVIDER_COST | LIVE_VERIFIED | `$0,165123` bekend |
| REMAINING_CHAT_BUDGET | LIVE_VERIFIED | `$0,360748` |
| REMAINING_MEDIA_BUDGET | LIVE_VERIFIED | `$2,474129` t.o.v. bekende providerkost |
| ACTUAL_HC_DEDUCTED | LIVE_VERIFIED | 0 |
| STEVE_WALLET_BEFORE | LIVE_VERIFIED | 2356 |
| STEVE_WALLET_AFTER | LIVE_VERIFIED | 2356 |
| PRIVATE_MEDIA_ACCESS_PRESERVED | LIVE_VERIFIED | 401/403 zonder sessie |
| PUBLIC_CATALOG_PRICES_UNCHANGED | LIVE_VERIFIED | 12 HC beeld; 1080p/lipsync nog `null` |
| TEMPORARY_TEST_ACCESS_REVOKED | LIVE_VERIFIED | flags weg, LLM dicht |
| NO_UNAUTHORIZED_PAID_JOBS_REMAINING | LIVE_VERIFIED | geen pending/running jobs |
| FRONTEND_DEPLOYED | LIVE_VERIFIED | `329e5b97` |
| WORKER_DEPLOYED | LIVE_VERIFIED | `329e5b97` |
| LIVE_VERSION_CONSISTENCY_VERIFIED | LIVE_VERIFIED | `shaMatch: true` bij afronding van de code |
| TESTS_PASSED | SOFTWARE_VERIFIED | 5993 |
| TESTS_FAILED | SOFTWARE_VERIFIED | 0 |
| READY_TO_CONTINUE_AFFILIATE_FILM_IN_SAME_CHAT | LIVE_VERIFIED | project en gesprek blijven; paid toegang is dicht tot nieuw budget |

## 12. Resterende blockers

1. Startplaat is afgekeurd op schorttekst CHEF/CHEFF.
2. Geen eindplaat, geen transformatieclip, geen master.
3. RASTA Realistisch en DESIGNER Realistisch ontbreken.
4. 1080p en lipsync blijven publiek ongeprijsd.
5. Chat-draft versmalde de 45s-film tot het 5s-fragment.
6. Gegenereerde plaat staat op de reviewpagina, nog niet als beluisterbare master in de chat.
7. Tijdelijke LLM- en paid flags zijn ingetrokken; hervatten vraagt nieuwe toestemming.
