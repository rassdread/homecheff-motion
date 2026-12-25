# Studio — fase 5.74 INTELLIGENT CONVERSATIONAL STUDIO & MODULAR FILM PRODUCTION

Datum: 25 december 2026.  
Uitgangspunt: fase 5.73F, project `cmy28gz210003p202bzeoec6m`.  
Betaalde mediageneratie en betaalde Customer LLM-calls: **niet uitgevoerd**.  
Cinematografische affiliatefilm: **voorbereid, niet gestart**.

Software, simulatie, live UI en echte media zijn hieronder gescheiden.

## 1. Actuele live stand bij afronding

Historische SHA’s uit 5.73F zijn niet overgenomen. Opnieuw gemeten:

| Controle | Actuele stand |
|---|---|
| Frontend | `227d1f16dd90f8791d1009ba24387c6ec2a0af74`, Vercel `dpl_GzaZBjdohaNsgzkPb5dB2LSkZ8Tk` |
| Worker | `227d1f16dd90f8791d1009ba24387c6ec2a0af74`, Render Manual Deploy `dep-dcmvnemi0phs73e7baag` |
| Compatibility | `ok: true`, `shaMatch: true`, `contractMatch: true`, resolver `574-variant-selection-v2`, QC `real-media-qc-v2` |
| Worker health / video-health | ok |
| Account | Steve, `cmszybweq0000jl046b7qqvt5`, `steve@homecheff.eu` |
| Wallet | 2356 HC |
| Project 5.73F | `needs_review` / `PLATE_QC_FAILED`, geen master, 0 HC afgeschreven |
| Tijdelijke 5.73F-vlaggen | afwezig op Vercel production |
| `STUDIO_CUSTOMER_LLM` | niet gezet op Vercel production |
| `STUDIO_PAID_PHASE_A` / `STUDIO_PAID_LIVE_MOTION` | niet gezet |
| Publieke checkout | pack checkout aan, subscription checkout uit |
| Catalogus | pack 250 HC = €4,99 ongewijzigd |

## 2. Historische architectuuraudit

Er is geen parallelle Studio gebouwd. Bestaande chat, planner, resolver, locks, QC, private media, orchestrator, quotes en wallet zijn hergebruikt.

### Chat en intelligentie

| Onderdeel | Bestaat | In gebruik | Omzeild / deels | Uit | Dubbel | Herbruikbaar |
|---|---|---|---|---|---|---|
| AI-first Studio `/studio/app` | ja | ja | voorstelpagina bleef kaart/formulier | nee | home + proposal | ja |
| Vrije tekstinvoer | ja | ja, knop `Stuur` | suggestieknoppen blijven optioneel | nee | nee | ja |
| Conversation history | sessionStorage-thread per sessie/project | ja | geen server-LLM-geheugen | nee | draft + thread | ja |
| Conversation state | `currentProposalMessages`, draft, memory | ja, na 5.74 houdt een follow-up de openingsbrief vast | structured projectstatus zit vooral in live state | nee | deels | ja |
| Intent recognition | `readCustomerIntent`, chat director | ja, regel/deterministisch | Customer LLM uit | LLM uit | director + intent | ja |
| Clarifying questions | proposal questions | ja | herhaalt soms bekende gaten | nee | nee | ja |
| Samenvattingen | director cards | ja | templates, geen live LLM | LLM uit | nee | ja |
| Productievoorstellen | `buildCustomerProposal` | ja | 1080p vaak unpriced | nee | quote + proposal | ja |
| Productieplanning | `planLiveShots` / generic plan | live route | proposal-storyboard nog grof | nee | music storyboard apart | ja |
| Storyboard | director + live shots | deels | klant ziet 3 generieke shots | nee | music vs live | ja |
| Context persistence | session + live project | ja voor herladen in dezelfde browsersessie | later opnieuw inloggen is sessiegebonden | nee | nee | ja |
| Attachment resolution | library picks + owned refs | ja | proposal matchte korte namen eerst niet | nee | library match | ja |
| Customer LLM | `studio-2-customer-ai` | code aanwezig | live routing uit | ja, flag ontbreekt | fallback templates | ja, niet publiek aangezet |
| Model routing | `OPENAI_CHAT_MODEL` aanwezig | niet voor klantchat | — | LLM uit | nee | ja |
| Feature flags | `STUDIO_CUSTOMER_LLM` + key | key aanwezig, flag niet | — | ja | paid flags apart | ja |
| Follow-up interpretation | director `ask_cost` / `ask_status` | ja | zonder LLM beperkt creatief | LLM uit | nee | ja |
| Production revision | proposal composer | ja | geen automatische betaalde regen | nee | review change request | ja |
| Gespreksherstel na herladen | session thread | live gezien | andere browser/sessie niet hetzelfde | nee | nee | ja |
| Projecthistorie | projecten + live state | ja | chat en live project nog niet één record | nee | nee | ja |

Oorzaak van de beperkte chatintelligentie: combinatie van uitgeschakelde Customer LLM, deterministische templates, proposal-domeinen die follow-ups de openingsbrief lieten overschrijven, en library-match die alleen volledige recordnamen zag. Publieke betaalde chat is niet aangezet.

### Productie

| Onderdeel | Bestaat | In gebruik | Omzeild / deels | Uit | Dubbel | Herbruikbaar |
|---|---|---|---|---|---|---|
| Studio Orchestrator / live production | `advanceLiveProduction` | ja | 5.73F stopte bij plaat-QC | paid gates uit | queue + inline | ja |
| Production plans | live shots + customer proposal | ja | twee planners | nee | ja | ja, verbonden via variantselectie |
| Scene planning | generic live plan | ja | commercial-lijnen blijven tuincommercial-achtig | nee | episode 3 apart | ja |
| Character resolution | centrale resolver | ja | preferredIds moest variantveilig | nee | nee | ja |
| Character variants | CHEFF Realistisch aanwezig | ja | RASTA/DESIGNER realistisch ontbreken in Steve-bibliotheek | nee | parent + variant | ja |
| Character locks | centrale lock + parent inheritance | ja | parent mag locks geven, niet het portret vervangen | nee | nee | ja |
| Appearance / wardrobe | clothing + locks | ja | — | nee | digital wardrobe | ja |
| Voice locks | parent voice | ja | live 5.73F kwam niet tot stem | paid uit | nee | ja |
| Continuity references | resolver portrait | ja | 5.73F gebruikte origineel CHEFF-portret | nee | nee | ja |
| Private media | private blob + owned-media | ja | review gebruikte raw blob-URL | nee | character media proxy | ja |
| Provider adapters | OpenAI image, Vidu, ElevenLabs | aanwezig | deze fase niet aangeroepen | paid uit | nee | ja |
| Job queues / recovery | live queue | ja | geen open jobs | nee | nee | ja |
| QC | plate + multimodal + vision | ja | 5.73F bewaarde failreden niet | nee | local + vision | ja |
| Cost tracking | estimated/actual per call | deels | vision actual bleef null | nee | quote vs provider | ja, unknown blijft unknown |
| HC-quotes | catalog + shielded 573F | catalogus ja | 1080p publiek unpriced | shielded test uit | nee | ja |
| Wallet settlement | centrale Growth-wallet | ja | lokale StudioWallet is niet de live bron | nee | nee | ja |
| Montage | FFmpeg worker | ja | 5.73F had geen master | nee | nee | ja |
| Cinematic transformation | bestaande planner | nu gekoppeld aan appearances | geen betaalde film | paid uit | style conversion apart | ja |
| Media reuse | follow-up + approved masters | softwarematig | 5.73F heeft geen goedgekeurde master | nee | nee | ja |

## 3. Oorzaak verkeerde characterselectie

De 5.73F-brief noemde zowel `HomeCheff - The Journey - CHEFF` als `CHEFF Realistisch`. De live library werd op naamlengte gesorteerd. De planner koos het eerste trefferrecord: de originele 3D-CHEFF.

Parent inheritance heeft het realistische portret niet overschreven. De variant werd nooit geselecteerd. Extra risico’s: canonieke preferredIds konden de parent teruggeven, en substring-match kon `CHEFF` in `CHEFF Realistisch` zien.

Herstel:

- expliciete visuele variantselectie;
- parent levert locks, variant houdt eigen id en portret;
- korte officiële namen (`CHEFF`, `RASTA`, `DESIGNER`) matchen productierecords;
- fotorealistische opdracht kiest `CHEFF Realistisch`;
- bewuste transformatie start bij de originele mascotte en eindigt bij de realistische variant als die bestaat.

Canonieke identiteit blijft `cmxgs7c7h000xkw08txg58duk`. Geselecteerde variant blijft `cmy1tpn0f00012j15czoyx3t1` met eigen portret. Er is geen nieuw variantportret gegenereerd.

## 4. Oorzaak ontbrekende QC-diagnostiek

Bij `PLATE_QC_FAILED` zette de live route de foutcode en gooide de multimodale bevindingen weg. Het bestaande 5.73F-project heeft nog steeds 0 opgeslagen records. De review toont daarom eerlijk: de oorspronkelijke multimodale foutreden is niet bewaard. Die productie is niet achteraf goedgekeurd.

Nieuwe QC-records bewaren job, project, scène, methode, resultaat, reden, tijd en kosten (`null` als actual ontbreekt). Resultaten: `PROVEN_PASS`, `PROVEN_FAIL`, `INCONCLUSIVE`, `UNMEASURED`, `MANUAL_REVIEW_REQUIRED`. Een niet-gedetecteerde mascotte wordt geen harde people-count-fail. Tuinplanten blijven review. Afgekeurde platen gaan niet naar animatie. Recheck zet een fail niet stil terug naar generating.

## 5. Oorzaak private media 404

De reviewpagina zette de private blob-URL rechtstreeks in `<img>`. Die host is niet publiek leesbaar. De creative-production media-route serveert renditions, geen live platen. Een onvoltooide productie heeft geen master; die URL hoort geen complete video te tonen.

Herstel: owner-scoped `/api/studio/owned-media?kind=live-plate`. Live gezien: Steve ziet de afgekeurde scene-1-plaat. Unauth owned-media: HTTP 401. Private blob zonder auth: HTTP 403. Preview van de incomplete productie blijft leeg. Media is niet publiek gemaakt.

## 6. Chat, context en follow-up

Live Steve-demo, zonder betaalde call:

1. Originele affiliate-opdracht gegeven.
2. Voorstel ontvangen.
3. Vrij gevolg: `Gebruik CHEFF Realistisch, voeg DESIGNER toe... Wat kost de eerste korte proef?`
4. Keuze gewijzigd: opening mysterieus, RASTA in de kas.
5. Personages zichtbaar: Rasta Entrepreneur, DESIGNER, originele CHEFF, CHEFF Realistisch.
6. Herladen hield alle drie de berichten en dezelfde personages vast.
7. Wallet bleef 2356 HC.

Dit is live UI + deterministische planning. Het is geen live LLM-gesprek.

Resterend: antwoorden blijven template-achtig; Customer LLM staat uit; storyboard in de proposal is nog grof (3 scènes); kosten totaal wacht op 1080p-prijs.

Vervolgopdrachten op `needs_review` / failed / incomplete hermonteren geen eindfilm en starten geen automatische betaalde generatie.

## 7. Conversation state en modulair filmproject

Ruwe thread en gestructureerde live state blijven gescheiden. `planModularFilmFromRequest` maakt van één opdracht één project met acts, appearances en cinematic plan, zonder betaalde start. Goedgekeurde masters blijven herbruikbaar. Schone masters zonder ingebakken eindlogo blijven het bestaande montagecontract; deze fase heeft geen nieuwe master gemaakt.

## 8. Kosten

5.73F: plaat actual `$0,016717`, vision actual `null`. Deze fase voegt `$0` toe. Onbekend blijft onbekend. Publieke prijzen ongewijzigd. Interne retry schrijft niet dubbel af; er is geen nieuwe productie gestart.

## 9. Affiliate-informatie

Bronnen: Studio-FAQ en fase 5.67C, plus de live affiliatepagina.

- Aanmelden/CTA: `https://homecheff.eu/affiliate?product=studio#commissies`
- Commissie ontstaat bij kwalificerend betaald gebruik, niet bij klik, like of aanmelding.
- Geen gegarandeerd inkomen.
- Commissie niet over HC-face, btw of verkopersopbrengst.
- Eligible grondslag: 50% van eligible platform revenue.
- Direct: 50% van eligible zonder parent.
- Subaffiliate MAIN10_SUB40: partner 40% van eligible, main 10%, totaal 50%.
- Studio-voorbeeld op de affiliatepagina: €8,22 per kwalificerende Studio-periode. Dat is een commissievoorbeeld, geen inkomensbelofte.
- Pack- en plancommissies zijn percentages van eligible platformdeel, niet van de volledige klantprijs alsof HC-face commissiebasis is.

## 10. Voorbereid project: HomeCheff: The Transformation

Creatieve richting, geen vast storyboard. Eén gesprek, één project.

Beschikbaar in Steve’s bibliotheek:

- originele CHEFF, DESIGNER, Rasta Entrepreneur, Sergio
- CHEFF Realistisch met parentstempel en portret

Ontbreekt, niet gegenereerd:

- RASTA realistisch
- DESIGNER realistisch

Voorlopig storyboard (plan, geen productie):

| Act | Scène | Personages | Variant |
|---|---|---|---|
| 1 Opening | mascottes in hun eigen wereld | CHEFF, RASTA, DESIGNER | origineel |
| 1 Transformatie | zichtbare overgang | per personage | origineel → realistisch waar variant bestaat |
| 2 Werelden | CHEFF-intro, RASTA-kas, DESIGNER-atelier | afzonderlijk | realistisch indien beschikbaar, anders bestaande mascotte |
| 3 Ontmoeting | samenkomen + affiliateboodschap | alle drie | consistente eindvariant |
| 3 Slot | CTA naar affiliatepagina | optioneel | goedgekeurde masters hergebruiken |

Eerste korte betaalde proef, pas na aparte toestemming: alleen de CHEFF-transformatieopening, met bestaande portretten, als bruikbaar openingsdeel van deze film. Geen willekeurige demovideo.

Indicatieve begroting, geen nieuw plafond:

| Onderdeel | Providerindicatie | HC |
|---|---|---|
| CHEFF-transformatieplaat | orde 5.73F-plaat `$0,02` plus QC | catalogus/unpriced 1080p blijft leidend |
| Realistische CHEFF-continuïteit | extra platen + motion | 1080p publiek unpriced |
| RASTA-kas / DESIGNER-atelier | eerst variantinventaris | geen generatie van ontbrekende varianten in deze fase |
| Stem / lipsync / montage | bestaande adapters | pas na QC-pass |
| Eerste 15s-proef uit 5.73F | shielded 261 HC was test, nu ingetrokken | publieke catalogus ongewijzigd |

Hard cumulatief plafond: **niet aangenomen**. Wacht op aparte toestemming.

Stopvoorwaarden: QC-fail, ontbrekende variant, ontbrekende prijs, walletwijziging zonder bevestiging, paid flag die publiek aangaat.

## 11. Tests

Laatste groene ronde op de intent-fix: lint 0 errors / 602 warnings, typecheck geslaagd, build geslaagd, tests **5985/5985**.

Nieuwe/uitgebreide tests in `src/lib/studio-fase574.test.ts`: 5.73F-brief kiest CHEFF Realistisch; parent houdt variantportret; transformatie; korte namen; follow-up wist openingsbrief niet; film blijft `new_video`; QC-reden; private media; follow-up safety; modulair plan; paid flags uit; unknown cost blijft unknown.

Simulatie dekt de filmflow. Live LLM is niet gedraaid. Echte nieuwe media zijn niet gemaakt. De 5.73F-plaat is live opnieuw bekeken als bestaande mislukte media.

## 12. Gewijzigde bestanden

Zie git `9d492c86..227d1f16`: variantselectie, resolver, generic plan, QC-records, multimodal findings, owned-media, review, proposal/home chat, follow-up, modular film, cinematic appearances, library match, customer intent, release contract, 5.74-tests en dit rapport.

## 13. Screenshots

- Review 5.73F, opnieuw gezien op live `227d1f16`: eigenaar ziet scene-1-plaat via `/api/studio/owned-media`, `PLATE_QC_FAILED`, ontbrekende oorspronkelijke reden, geen eindvideo. De historische plaat toont nog de oorspronkelijke 3D-CHEFF; die productie is niet opnieuw gegenereerd.
- Proposal na herstel: drie chatberichten, personages inclusief CHEFF Realistisch, wallet 2356 HC.

## 14. Beveiliging

Private media blijft private. Unauth geblokkeerd. Publieke paid chat, subscriptions en catalogusprijzen ongewijzigd. 5.73F-testautorisatie blijft ingetrokken. Wallet 2356 HC.

## 15. Blockers voor echte filmproductie

- Geen aparte toestemming en geen kostenplafond.
- Customer LLM uit; natuurlijke creatieve dialoog is live niet LLM-bewezen.
- 1080p publiek unpriced.
- RASTA/DESIGNER realistische varianten ontbreken.
- 5.73F-plaat blijft afgekeurd; geen motion/voice/lipsync/montage van die proef.
- Chat zit nog deels in sessie-opslag, niet als volledig serverprojectgeheugen.

## 16. Deployment

Codecommits: `3a5e119c`, `a3ff6211`, `ab7304d3`, `9aa43316`.  
Documentatiecommit: `227d1f16`.  
Frontend: Vercel `dpl_GzaZBjdohaNsgzkPb5dB2LSkZ8Tk`, SHA `227d1f16`.  
Worker: Render Manual Deploy `dep-dcmvnemi0phs73e7baag`, SHA `227d1f16`. Auto-Deploy bleef uit.  
Compatibility groen, SHA en contract gelijk. Een latere documentatiecorrectie van deze SHA-regel wijzigt de runtime niet.

## 17. Verplichte vlaggen

| Vlag | Status |
|---|---|
| HISTORICAL_CHAT_ARCHITECTURE_AUDITED | ja |
| HISTORICAL_PRODUCTION_ARCHITECTURE_AUDITED | ja |
| EXISTING_ARCHITECTURE_REUSED | ja |
| CHARACTER_VARIANT_ROOT_CAUSE_IDENTIFIED | ja, langste naam won; variant nooit gekozen |
| CHARACTER_VARIANT_SELECTION_FIXED | ja, software + live proposal |
| PARENT_INHERITANCE_VARIANT_SAFE | ja, tests |
| REALISTIC_REFERENCE_PRIORITY_VERIFIED | ja, software; geen nieuwe plaat gegenereerd |
| INTENT_TO_PROVIDER_VARIANT_PROPAGATION_VERIFIED | software/plan; live provider niet aangeroepen |
| CINEMATIC_TRANSFORMATION_CONNECTED | ja, planner; unpaid |
| ORIGINAL_CHARACTER_IDENTITY_PRESERVED | ja |
| QC_FAILURE_REASON_PERSISTED | ja voor nieuwe runs; 5.73F-historie blijft zonder oorspronkelijke reden |
| MASCOT_QC_SUPPORTED | ja, software |
| PRIVATE_REVIEW_MEDIA_FIXED | ja, live owner preview |
| AUTHENTICATED_PREVIEW_VERIFIED | ja, plaat; eindvideo n.v.t. |
| UNAUTHORIZED_MEDIA_ACCESS_BLOCKED | ja, 401/403 |
| FAILED_PRODUCTION_FOLLOW_UP_SAFE | ja, software; live geen remount |
| CUSTOMER_LLM_ARCHITECTURE_AUDITED | ja |
| CUSTOMER_LLM_CONFIGURATION_STATUS | uit: `STUDIO_CUSTOMER_LLM` niet gezet; key wel aanwezig |
| NATURAL_CONVERSATION_SUPPORTED | deels: vrije tekst live; LLM niet live |
| FREE_TEXT_RESPONSE_SUPPORTED | ja, live |
| OPTIONAL_SUGGESTION_BUTTONS | ja |
| CONTEXTUAL_CLARIFICATION_SUPPORTED | deels, deterministisch |
| CREATIVE_DISCUSSION_SUPPORTED | deels, templates; geen live LLM |
| ATTACHMENT_CONTEXT_PRESERVED | ja, library match + picks |
| CHAT_HISTORY_PERSISTED | ja, live herladen in dezelfde sessie |
| LONG_RUNNING_PROJECT_CONTEXT_PRESERVED | deels: live project + sessiechat |
| PRODUCTION_PROPOSAL_EDITABLE_IN_CHAT | ja, live follow-up |
| CUSTOMER_APPROVAL_FLOW_VERIFIED | ja, bestaande gescheiden stappen; geen nieuwe start |
| MODULAR_FILM_PRODUCTION_CONNECTED | ja, planner |
| SINGLE_INITIAL_REQUEST_SUPPORTED | ja, live proposal + simulatie |
| SINGLE_CONVERSATION_FILM_WORKFLOW_SUPPORTED | ja, live chat tot voorstel; geen productie |
| SCENE_LEVEL_QUALITY_GATES | ja |
| APPROVED_MASTER_ASSETS_PRESERVED | contract ja; 5.73F heeft geen master |
| PROJECT_RESUME_VERIFIED | ja, proposal herladen; failed project review |
| FOLLOW_UP_MEDIA_REUSE_VERIFIED | software; geen nieuwe master |
| HC_QUOTE_ARCHITECTURE_REUSED | ja |
| COMPLETE_PROVIDER_COST_TRACKING | deels: unknown blijft unknown; 5.73F vision actual nog null |
| PUBLIC_CATALOG_PRICES_UNCHANGED | ja |
| PUBLIC_PAID_CHAT_UNCHANGED | ja, uit |
| PUBLIC_SUBSCRIPTION_CHECKOUT_UNCHANGED | ja, uit |
| PRIVATE_MEDIA_ACCESS_PRESERVED | ja |
| WALLET_INTEGRITY_VERIFIED | ja, 2356 HC |
| FRONTEND_DEPLOYED | ja |
| WORKER_DEPLOYED | ja, `227d1f16` |
| LIVE_VERSION_CONSISTENCY_VERIFIED | ja, frontend en worker `227d1f16` |
| LIVE_CHAT_UI_VERIFIED | ja |
| LIVE_LLM_CONVERSATION_VERIFIED | nee |
| SIMULATED_END_TO_END_FILM_FLOW_VERIFIED | ja, mocks/tests |
| AFFILIATE_FILM_PROJECT_PREPARED | ja, plan |
| AFFILIATE_INFORMATION_VERIFIED | ja |
| REUSABLE_PRODUCTION_TEST_PLAN_READY | ja |
| FILM_BUDGET_PREPARED | ja, indicatief, geen plafond |
| NEW_PAID_GENERATION_COUNT | 0 |
| TOTAL_ADDITIONAL_PROVIDER_COST | $0 |
| TESTS_PASSED | 5985 |
| TESTS_FAILED | 0 |
| READY_FOR_CONTROLLED_FILM_PRODUCTION | nee, wacht op aparte toestemming |

## 18. Advies

Start geen betaalde film tot aparte toestemming, een hard plafond, en een besluit over ontbrekende realistische RASTA/DESIGNER-varianten. De eerste proef moet de CHEFF-opening van *The Transformation* zijn, met bestaande portretten, in hetzelfde gesprek.
