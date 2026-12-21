# Fase 5.8 overdracht

Studio-repo: `/Users/sergioarrias/HomeCheffProjects/homecheff video ai`  
Git: `main` @ `41252629`, niet gecommit, niet gepusht.  
Workspace `homecheff-motion` is een andere checkout. Werk staat in `homecheff video ai`.  
Bestaand werk behouden. Geen reset, clean, stash, betaalde generatie, echte HC, productiedeploy of push naar main.

## Fasevoortgang

| Fase | Status | Kort |
|---|---|---|
| 0 | PASS | Repo, HEAD, server `127.0.0.1:3010`, geen andere schrijvende agent. |
| 5.8A | PASS | v8, 14 platen, 38 s, `awaiting_first_approval`. Oude schatting van 6 afwijkende platen is achterhaald. |
| 5.8B | PASS | Identiteit gescheiden van kleding. Digitale kledingkast op `/studio/app/wardrobe`. |
| 5.8C | PARTIAL | Winteroutfits staan in concept en prompts. v8-platen zijn nog niet opnieuw gerenderd. |
| 5.8D | PARTIAL | Verhaallijn vastgelegd in concept. v8-montage blijft de laatst gerenderde versie. |
| 5.8E | PARTIAL | Referenties zijn lokaal aanwezig en gekoppeld. Flashbackplaten zijn nog niet gerenderd. Niets verzonnen. |
| 5.8F | PARTIAL | Emma D en bestaande kaarten behouden. Nieuwe Demy-zin alleen als voorstel. |
| 5.8G | PASS | Concept v9 naast v8. Gewenste kleding is niet als gerenderd gemeld. |
| 5.8H | PARTIAL | Nieuwe montages blokkeren vrijgave. Huidige v8-database heeft nog `internalQcPassed=true` en `qcNeedsReview=true`; review blokkeert goedkeuring. |
| 5.8I | PARTIAL | Eerste review zichtbaar en geblokkeerd. Tweede review niet live getest: aflevering 1/2 hebben geen live-handoff, projectpagina vraagt login. |
| 5.8J | PASS | 70 presets zichtbaar, hart/voorbeeld gescheiden, geen “Bewaard”, reviewspeler vrij van de mobiele balk na scrollen. |
| 5.8K | PASS | Vrije chat opent voorstel. Kleding wijzigt alleen kleding. “Zet klaar” start geen betaalde productie. |
| 5.8L | PASS | VIP26-serieflow lokaal, publiek inactief, geen klant-HC. |
| 5.8M | PARTIAL | Rechtenmodel aanwezig. Bestaande publieke blob-URL’s blijven werken. Nieuwe privéproductie-URL’s niet live uitgerold. |
| 5.8N | PASS | Job-temp cleanup en workerherstel in code en unit test. Geen algemene Mac-schoonmaak. |
| 5.8O | PARTIAL | Formules herberekend. 34 providerregels hebben lege `actualUsd`. Btw en transactiekosten blijven onbekend. Prijzen niet geactiveerd. |
| 5.8P | PARTIAL | Lokale platformkeuze werkt. Native app blijft Android Capacitor. Geen storepublicatie. |
| 5.8Q | PARTIAL | Kosteloze UI/API-routes getest. Niet alle 20 praktijktests zijn met login of achtergrondworker uitgevoerd. |
| 5.8R | PASS | Dit document. |

## Aflevering 3

Huidige productie blijft versie 8. Conceptversie 9 is niet gerenderd.

- CURRENT_PROJECT_URL: http://127.0.0.1:3010/studio/app/projects/cmxuxj6n50001dhoi31whf53v
- CURRENT_REVIEW_URL: http://127.0.0.1:3010/studio/app/projects/cmxuxj6n50001dhoi31whf53v/review?stage=preproduction&token=cmsnergcy0000ih04f3fl6ljp.cmxuxj6n50001dhoi31whf53v.preproduction.8.e6cac45bf377f927.82a784b0bc572787186b5a7e&version=8
- LATEST_STORYBOARD_URL: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxj6n50001dhoi31whf53v/v8b-full.mp4
- CURRENT_AUDIO_URL: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxj6n50001dhoi31whf53v/v8b-audio-master.m4a
- ALL_SCENE_IMAGES_URL: reviewpagina hierboven, platen onder `https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxj6n50001dhoi31whf53v/`
- UPDATED_SHOT_LIST: reviewsectie Conceptversie 9 en `src/lib/studio-episode-3-v9-concept.ts`
- UPDATED_OUTFIT_PLAN: http://127.0.0.1:3010/studio/app/wardrobe
- DEMY_REFERENCE_STATUS: aanwezig, lokaal privé (`demy-face`). Identiteitsgebruik voor deze productie bevestigd. Externe AI-verwerking nog niet goedgekeurd.
- STALL_REFERENCE_STATUS: aanwezig (`20261029_164545`, `20261029_164550`, `20261029_164554`, extra `20261029_164606`)
- PRAXIS_REFERENCE_STATUS: aanwezig als oude Street View uit november 2022, alleen lokale ruimtelijke indeling. Niet in de video en niet naar providers.
- REFERENCE_LAYOUT: Sweet & Salt links, huidige kraam in het midden, Praxis rechtsachter. Zwarte auto's uit de oude Street View zijn vervangen door de kraam.
- CUSTOMER_ON_STALL_PHOTOS: niet overnemen. Sergio komt op die plaats.
- FLASHBACK_STORYBOARD_STATUS: concept, referenties gekoppeld, niet gerenderd
- TOTAL_REUSED_PLATES: omgeving, plant, pot, vijf oliebollen en zakidentiteit blijven herbruikbaar; kleding niet
- TOTAL_REQUIRED_NEW_PLATES: 6 flashback/commercial
- TOTAL_REQUIRED_CORRECTED_PLATES: 10
- TOTAL_REQUIRED_NEW_VOICES: 1 voorgestelde Emma D-zin, niet opgenomen
- ESTIMATED_PREPRODUCTION_CORRECTION_COST: $0.878–$1.369 platen + $0.03 stem
- ESTIMATED_MOTION_COST: $2.8724 historisch, niet opnieuw gemeten
- ESTIMATED_LIPSYNC_COST: $0.40 geschat; CHEFF blijft zonder spraak, stem of lipsync
- ESTIMATED_QC_COST: $0.0252 lokaal historisch
- ESTIMATED_TOTAL_REMAINING_COST: ongeveer $4.70 bij de bovenkant van de plaatreramingen, exclusief onbekende `actualUsd`
- MAXIMUM_PROPOSED_BUDGET: $6.50 inclusief herstelruimte, pas na goedkeuring

Oude schatting van zes afwijkende platen geldt niet meer. Na de winterwijziging vragen alle tien woonkamerplaten kledingcorrectie. Vier commerciële platen tonen geen Demy, Sweet & Salt of Praxis en moeten worden vervangen na eigenaarsgoedkeuring en budget. De referenties zijn nu lokaal aanwezig. Eerdere lokale correcties met witte vlekken niet hergebruiken.

Gewenste outfits, nog niet gerenderd:

- Sergio: donkerblauwe halfzip, wit overhemd, donkere jeans, witte sneakers
- Rasta: donkergroene wintertrui, donkere jeans, casual schoenen
- DESIGNER: bordeauxrode wintertrui, donkere nette broek, enkellaarsjes, baret mag blijven
- CHEFF: crème wintertrui, koksmuts, poedersuiker, aangebeten oliebol, geen schort, geen spraak

## Studio

- DIGITAL_WARDROBE_IMPLEMENTED: PASS
- CHARACTER_IDENTITY_LOCK_VERIFIED: PASS in unit test; v8-platen zelf niet opnieuw gegenereerd
- REFERENCE_ROUTING_VERIFIED: PASS in unit test
- GENERIC_FLASHBACK_SUPPORT: PASS in planner
- GENERIC_LOCATION_CONTINUITY: PARTIAL, Demy-locatie heeft lokale referenties; platen nog niet gerenderd
- FIRST_CUSTOMER_APPROVAL_VERIFIED: PARTIAL, review toont platen, audio, ondertiteling, eindpose en kosten; goedkeuren blijft uit door QC
- SECOND_CUSTOMER_APPROVAL_VERIFIED: NOT_RUN op een live eindfaseproject
- INTERNAL_QC_VERIFIED: PARTIAL
- MOBILE_STUDIO_VERIFIED: PASS op 360×640, 390×844, 430×932 en desktop
- ALL_PRESETS_TESTED: PARTIAL, 70 kaarten gerenderd; niet elke creative-template is handmatig doorgelopen
- TOTAL_WORKING_PRESETS: 70
- TOTAL_BROKEN_PRESETS: 0 in de catalogusroutes die HTTP 200 gaven
- CHAT_TO_TEMPLATE_VERIFIED: PASS voor “zet klaar” naar presets
- CHAT_TO_PRODUCTION_VERIFIED: PASS dat productie niet start
- BACKGROUND_EXECUTION_VERIFIED: NOT_RUN
- NOTIFICATIONS_VERIFIED: PARTIAL, in-app/simulatie aanwezig; geen echte mail of push. Studio mist `RESEND`/`SMTP`/`EMAIL_FROM`
- AUTOMATIC_STORAGE_CLEANUP_VERIFIED: PASS in unit test

Overige lokale links:

- http://127.0.0.1:3010/studio/app
- http://127.0.0.1:3010/studio/app/presets?group=all
- http://127.0.0.1:3010/studio/app/proposal
- http://127.0.0.1:3010/studio/app/wardrobe
- http://127.0.0.1:3010/studio/app/series-participation
- http://127.0.0.1:3010/studio/platforms?stay=1
- http://127.0.0.1:3010/admin/vip26-series
- http://127.0.0.1:3010/studio/app/templates/business-location

## VIP26 en Growth

- ENTREPRENEUR_PARTICIPATION_IMPLEMENTED: PASS, lokaal en inactief
- VIP26_INTEGRATION_STATUS: geen eerdere VIP26-implementatie gevonden; nieuwe laag wijzigt bestaande prijzen niet
- MARKETING_BUDGET_SEPARATION: PASS
- CUSTOMER_HC_PROTECTION: PASS
- BUSINESS_REFERENCE_MANAGEMENT: PARTIAL
- COMMERCIAL_PERMISSION_MANAGEMENT: PARTIAL, ontbrekende toestemming wordt niet goedgekeurd

## Native app

- CURRENT_NATIVE_ARCHITECTURE: Android Capacitor WebView naar https://homecheff.eu
- UNIFIED_APP_IMPLEMENTATION_STATUS: lokale keuzepagina’s in Studio en marketplace
- PLATFORM_SWITCHING_VERIFIED: PASS lokaal in Studio, keuze Studio opende `/studio/app`
- SHARED_AUTHENTICATION_STATUS: bestaande accounts, geen tokenoverdracht tussen domeinen
- CENTRAL_PUSH_STATUS: PARTIAL
- DEEP_LINK_STATUS: PARTIAL
- ANDROID_READINESS: bestaande app behouden, niet opnieuw gepubliceerd
- IOS_READINESS: geen `ios/`-boom, alleen voorbereiding
- STORE_COMPLIANCE_REMAINING_WORK: storepublicatie, App Links, iOS en betaalregels voor digitale credits

Marketplace-repo: `/Users/sergioarrias/HomeCheffProjects/homecheff-app`  
Growth-repo: `/Users/sergioarrias/HomeCheffProjects/homecheff-leads`

## Financieel

- ACTUAL_NEW_PROVIDER_REQUESTS: 0
- ACTUAL_ADDITIONAL_COST: $0
- ACTUAL_VIDU_CREDITS_USED: 0
- REAL_HC_RESERVED: 0
- REAL_HC_CONSUMED: 0
- ESTIMATED_RECURRING_EPISODE_COST: $4.0543 historisch
- ESTIMATED_100_VIP26_EPISODES_COST: $469.66 bij de huidige v9-restschatting
- NORMAL_CUSTOMER_PRICE_HC: 491 bij 55%
- BRANDED_CUSTOMER_PRICE_HC: 442, korting niet geactiveerd
- ESTIMATED_GROSS_MARGIN: 55% op de bestaande formule; btw en transactiekosten onbekend

39 providerregels op dit project, waarvan 34 zonder `actualUsd`. Leeg is onbekend, niet nul.

Scenario’s bij 55%: vervolg met nieuwe outfits 657 HC, nieuwe ondernemer 588 HC, nieuwe bedrijfsomgeving 600 HC, hergebruikte commercial 388 HC. 10/25/50/100 vervolgafleveringen: $40.54 / $101.36 / $202.72 / $405.43. Prijzen niet geactiveerd.

## Technisch

- TOTAL_TESTS_PASSED: 5733
- TOTAL_TESTS_FAILED: 0
- TOTAL_REAL_END_TO_END_TESTS: review, presets, chat, kleding, wardrobe, VIP26-stappen, platformwissel, oude reviewlink
- TOTAL_SIMULATED_TESTS: notificatiemail blijft simulatie
- TYPECHECK_STATUS: PASS
- BUILD_STATUS: PASS met `NODE_OPTIONS=--max-old-space-size=3072`. Standaardbuild faalde twee keer op heap OOM op deze 8 GB Mac
- LINT_STATUS: FAIL, 12 bestaande errors, 0 warnings. Geen nieuwe lintfout in de 5.8-bestanden na herstel van de platformpagina
- NEW_REGRESSIONS: geen in de 5733 tests
- FREE_STORAGE_BEFORE: ongeveer 19–20 GiB
- FREE_STORAGE_AFTER: ongeveer 14 GiB na builds
- EXISTING_WORK_PRESERVED: ja
- REQUIRED_MIGRATIONS: geen
- REQUIRED_ENVIRONMENT_VARIABLE_NAMES: voor echte mail later `RESEND` of `SMTP` plus `EMAIL_FROM`
- REQUIRED_DEPLOYMENT_ORDER: eerst lokale goedkeuring, daarna pas gecontroleerde deploy. Nu niet uitvoeren
- ROLLBACK_PLAN: v8 en eerdere versies blijven staan; concept v9 is niet de actieve preview

Auditief: de volledige v8-mix, mono en telefoonsimulatie zijn in deze sessie niet opnieuw beluisterd. NOT_RUN.

## Readiness

- READY_FOR_PAID_IMAGE_CORRECTIONS: nee, eerst eigenaarsgoedkeuring en budget. Demy-referenties zijn lokaal aanwezig. Externe verwerking van Street View blijft verboden.
- READY_FOR_OWNER_PREPRODUCTION_APPROVAL: nee, QC blokkeert en v9 is niet gerenderd
- READY_FOR_PHASE_B_ANIMATION: nee
- READY_FOR_CONTROLLED_DEPLOYMENT: nee
- READY_FOR_NORMAL_PAYING_CUSTOMERS: nee
- READY_FOR_VIP26_ENTREPRENEURS: nee, propositie blijft inactief

## Beslissingen die toestemming nodig hebben

1. Budget voor gerichte kledingcorrectie van de 10 woonkamerplaten.
2. Toestemming voor externe AI-verwerking van Demy’s gezicht en de kraamfoto’s. Identiteitsgebruik voor deze productie is bevestigd. Publicatie en commerciële promotie blijven uit.
3. Street View blijft alleen lokaal; niet naar providers en niet in de video. Dit is nu zo vastgelegd.
4. Nieuwe Emma D-opname: “Ook zin in verse oliebollen? Haal ze bij Demy van Sweet & Salt, bij de Praxis in Vlaardingen.”
5. Conceptversie 9 als volgende voorproductie, zonder v8 te overschrijven.
6. Eerste klantgoedkeuring pas nadat verplichte QC is afgerond.
7. Beweging, lipsync en echte HC pas na die goedkeuring.
8. Publieke activering van “Jouw bedrijf in de HomeCheff-serie”.
9. Echte mail/push en ontbrekende Studio-mailconfiguratie.
10. Prijswijzigingen, brandingkorting, storepublicatie en productiedeploy.

Aanvulling 20 december 2026: de zes aangeleverde foto’s staan privé in `.local-media/references/cmxuxj6n50001dhoi31whf53v/`. Review toont de koppeling per flashbackshot. Conceptversie 9 blijft ongerenderd. Fase-5.8-tests 12/12, typecheck PASS met grotere heap. Geen betaalde generatie.

Stop hier. Geen betaalde generatie, geen echte afschrijving, geen productiedeploy, geen externe publicatie.
