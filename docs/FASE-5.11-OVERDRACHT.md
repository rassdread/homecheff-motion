# Fase 5.11 overdracht

Studio-repo: `/Users/sergioarrias/HomeCheffProjects/homecheff video ai`  
Git: `main` @ `41252629`, niet gecommit, niet gepusht.  
Workspace `homecheff-motion` is een andere checkout.  
Bestaand werk behouden. Geen reset, clean, stash, push, productiedeploy of live migratie.

Versie 11 blijft de stilstaande voorproductie. Animatie en lipsync zijn niet gestart. Versie 12 is niet gemaakt. De drie kerstreggae-varianten zijn voorbereid en niet gegenereerd, omdat `MUSIC_GENERATION_BUDGET_USD = 0.50` nog niet is vrijgegeven.

## Links

- PROJECT_URL: http://127.0.0.1:3010/studio/app/projects/cmxuxj6n50001dhoi31whf53v
- REVIEW_V11_URL: http://127.0.0.1:3010/studio/app/projects/cmxuxj6n50001dhoi31whf53v/review?stage=preproduction&token=cmsnergcy0000ih04f3fl6ljp.cmxuxj6n50001dhoi31whf53v.preproduction.11.5fc6e748211d00db.a9ee9f8ce4f5f29ee1770912&version=11
- EPISODE_3_V11_PREVIEW_URL: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxj6n50001dhoi31whf53v/v11-full.mp4
- STANDALONE_MUSIC_V11_URL: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxj6n50001dhoi31whf53v/v11-standalone-music.mp3
- STUDIO_CHAT_URL: http://127.0.0.1:3010/studio/app
- MUSIC_LIBRARY_URL: http://127.0.0.1:3010/studio/app/library/muziek
- PRESETS_URL: http://127.0.0.1:3010/studio/app/presets?group=all
- PRESET_GOAL_URL: http://127.0.0.1:3010/studio/creative?preset=goal_celebration&group=sport
- TEMPLATE_URL: http://127.0.0.1:3010/studio/app/templates/filled?template=business-location
- PROPOSAL_URL: http://127.0.0.1:3010/studio/app/proposal
- PREPARED_VARIANTS_LOCAL: `.local-media/fase511/prepared-variants.json`
- MUSIC_VARIANT_A_URL: niet gegenereerd
- MUSIC_VARIANT_B_URL: niet gegenereerd
- MUSIC_VARIANT_C_URL: niet gegenereerd
- FULL_FILM_PREVIEW_A_URL: niet gemaakt
- FULL_FILM_PREVIEW_B_URL: niet gemaakt
- FULL_FILM_PREVIEW_C_URL: niet gemaakt

Review v11: HTTP 200, 40,041 s, 6.722.173 bytes, etag `8366c4454721019ed6598a9e5b4f1be0`. Speler bereikte 1,15 / 40,04. Goedkeuren blijft geblokkeerd. v11 is niet overschreven.

De blob-URL’s blijven publiek bereikbaar zonder reviewtoken.

## Muziekbronnen

| Productie | Bron | Bestand | Provider | Prompt | Originele duur | Gemonteerde duur | Verlengd | Geloopt | Opnieuw gegenereerd | Uit eerdere versie | Rechten | Werkelijke kosten |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Aflevering 1 | ElevenLabs Music, 4F.13 | `comedy-acceptance-private/phase4f9/film/4f13/reggae-instrumental.mp3` | ElevenLabs Music | tuinreggae, 82 BPM, geen zang | 35,004063 s | gebruikt in 4F.13/4F.14 | later in ep. 3 verlengd | niet als kerstloop bewezen | ja, 2026-12-17 | nee | UNVERIFIED voor huidig plan | `$0.0875` in ledger |
| Aflevering 2 | lokale stem `local-episode-onder-de-lampen` | `music-v71.mp3` 46,186 s, md5 `15144bbf28f447f7cf5aff34fc19c9a2` | UNVERIFIED | UNVERIFIED | 46,186 s | 46,186 s in v71-stem | UNVERIFIED | UNVERIFIED | niet bytegelijk aan 4F.13 | mogelijk hergebruik, niet bewezen | UNVERIFIED | geen aparte gemeten 5.11-kosten |
| Aflevering 3 v8 | standalone mix | `v8-standalone-music.mp3` 38,000 s, md5 `ea02e40e7cca9723b7ca658bae975889` | hergebruik eerdere reggae | geen nieuwe kerstprompt | 38 s | 38 s | ja t.o.v. 35 s | waarschijnlijk verlengd | nee in v8-assemblage | ja | UNVERIFIED | geen nieuwe 5.11-generatie |
| Aflevering 3 v9 | standalone mix | `v9-standalone-music.mp3` 56,000 s, md5 `89333eefb8aac623e5974c150eaa26a9` | hergebruik/verlenging | geen nieuwe kerstprompt | 56 s | 56 s | ja | verlengd, niet als nieuwe compositie | nee | ja | UNVERIFIED | geen nieuwe generatiekosten gevonden |
| Aflevering 3 v10 | `fase510a-assemble-v10.ts` wees naar v9-standalone | `v10-standalone-music.mp3` 40,000 s, md5 `2df1aca5057f862ec0dfb83a29ac887d` | hergebruik | geen nieuwe kerstprompt | 40 s | 40 s | ingekort t.o.v. v9 | nee als nieuw bestand | nee | ja, uit v9 | UNVERIFIED | 0 |
| Aflevering 3 v11 | `fase510b-assemble-v11.ts` wees naar v9-standalone | `v11-standalone-music.mp3` 40,000 s, md5 `2df1aca5057f862ec0dfb83a29ac887d` | hergebruik | geen nieuwe kerstprompt | 40 s | 40 s | gelijk aan v10 | nee | nee | ja, bytegelijk aan v10 | UNVERIFIED | 0 |

Aflevering 1-prompt uit de ledger:

`Instrumental reggae, about 82 BPM, no vocals, no singing and no humming. Warm deep bass on the offbeat, relaxed one-drop drums, soft skank guitar and a little warm organ. Sunny Caribbean garden, sultry and cheerful, not childish, not electronic and not chiptune. Leave clear room under spoken dialogue.`

Die prompt vraagt geen kerstmelodie, geen slee bells en geen glockenspiel. Versie 11 klinkt daardoor als de eerdere tuinreggae, niet als kerstreggae.

`live-montage-job.ts` hergebruikte eerder elke bestaande `standaloneMusicUrl` en genereerde alleen als die ontbrak. `customer-live-production.ts` kopieerde de vorige URL. De cache kon op dezelfde mood matchen. Dat is hersteld: een gewijzigde muziekwens wint niet meer van een oude URL. `KEEP_EXISTING_MUSIC` blijft hergebruik toestaan bij passende fingerprint, eigenaar, project en rechten.

## Kosten, rechten, budget

Officiële prijs opnieuw gelezen op `https://elevenlabs.io/pricing/api`: Music `$0.15` per minuut.  
42 s = `$0.105`. Drie varianten = `$0.315`. Dat blijft onder `$0.50`. De prijs is niet hoger dan de historische inschatting.

`/v1/user` en `/v1/user/subscription` gaven 401, ontbrekende `user_read`. Saldo, abonnement en exacte planrechten blijven UNVERIFIED. Er is geen sleutel in dit document gezet.

Music Terms: `https://elevenlabs.io/music-terms`, bijgewerkt 9 oktober 2026. Starter+ noemt mediarechten voor online/offline commercieel gebruik, met uitzonderingen voor film, tv, radio en Studio Games. Starter/Creator/Pro zijn Individual Use Only. Losse downloads en hergebruik over klantprojecten zijn niet als geverifieerd vrijgegeven. Onbekende rechten blijven UNVERIFIED. Er is geen fictieve commerciële vrijgave.

TikTok Commercial Music Library blijft Direct Post only en mag niet in een downloadbare standalone-MP4. Er is geen TikTok-publicatie, review of Developer App Submission gestart.

Budgetpoort: `FASE511_MUSIC_BUDGET_RELEASED` is niet gezet. Maximaal drie betaalde generaties, geen automatische retry na timeout, geen vierde variant. Ledger nog leeg. Geschatte kosten zijn geen gemeten kosten.

Voorbereide varianten:

- A Jamaicaanse kerstreggae, 42 s, ongeveer 85 BPM, `$0.105`
- B Caribische kerstmuziek, 42 s, ongeveer 92 BPM, `$0.105`
- C Grappige kerstreggae, 42 s, ongeveer 88 BPM, `$0.105`

## Wat kosteloos is gebouwd

- Muziekintenties: KEEP, SELECT_LIBRARY, GENERATE_NEW, UPLOAD_OWN, SELECT_TIKTOK, REMOVE
- Versiegebonden fingerprint met account, project, keuze, bron, stijl, genre, duur, tempo, instrumentatie, sfeer, instrumental, provider, model, instructies en rechten
- Volume, ducking, fade en timing starten geen nieuwe generatie
- Cache matcht niet meer alleen op mood
- Idempotentie van generate-music neemt project en `forceNewVariant` mee
- Onthouden muziek in localStorage is eigenaar- en sessiegebonden; de oude globale sleutel wordt niet automatisch teruggezet
- Studio-chat geeft bij kerst/reggae een voorstel en acht aanklikbare keuzes
- `Akkoord, zet klaar` opent de template en start geen betaalde productie
- Muziekbibliotheek toont de drie voorbereide titels; afspelen blijft uit tot er audio is
- Presetkaarten tonen bestaande voorbeeldafbeeldingen en menselijke uploadnamen
- QC: onzekere hangende-bollentelling wordt `NEEDS_HUMAN_REVIEW`, nooit automatisch PASS
- Private-media helper en route falen dicht; bestaande publieke blobs zijn niet gemigreerd
- Meldtitels: `Je beelden en geluid staan klaar om te beoordelen.` en `Je video staat klaar om te beoordelen.`

## Browsercontrole

Werkelijk in de browser, lokale server `127.0.0.1:3010`:

- Chat `Ik wil een grappig kerstfilmpje met een beetje Caribische reggaemuziek.` gaf het reggaevoorstel en acht keuzes
- Keuze `Grappige kerstreggae` werd bewaard
- `Akkoord, zet klaar` opende `business-location`, toonde gekozen muziek, ontbrekende velden, `$0.52 · 81 HC`, en hield Productie starten uit
- Muziekbibliotheek toont A/B/C als nog niet gemaakt
- Preset `Doelpunt vieren` opent de template; `Maken` blijft uit; geen melding `Bewaard`
- 360×640: `Maak een voorstel` zichtbaar, CTA-onderkant 542, navigatie 584, geen horizontale overflow
- 375, 390, 393, 430, tablet 768 en desktop 1280: CTA zichtbaar of desktop zonder overflow
- Voorstelkeuzes zijn na scrollen volledig boven de navigatie
- Review v11 speelt; versie blijft 11

Niet volledig bewezen: geopend toetsenbord, twee echte klantaccounts in de browser, menselijk luisteren naar nieuwe mixen, A/B/C-filmpreviews.

Live modelchat is in deze fase niet opnieuw uitgevoerd. `STUDIO_CUSTOMER_LLM` blijft uit. De chatroute in de browser gebruikte de lokale director, geen betaalde chat.

## QC

Herberekend op de bestaande 14 blinde voorbeelden uit 5.10B, zonder nieuwe vision-aanroep en zonder bestandsnaamherkenning. Producttelling alleen is nu onzeker, geen automatische FAIL.

- Dataset 14, goedgekeurd 6, afgekeurd 8
- True positives 4, true negatives 1, false positives 2, false negatives 0
- Detectie 0.50, false positive 0.333, false negative 0, onzeker 0.50
- Kosten `$0`
- Methode: lokale herbereking van opgeslagen pixelbevindingen onder de nieuwe onzekerheidsregel
- Dit is beter dan 0.25 / 0.833, maar niet genoeg voor automatische klantproductie
- Betaalde multimodale QC blijft nodig voor gezicht, kledinglogo’s, locatie, schaal en twijfelgevallen

## Isolatie, privacy, goedkeuring, achtergrond

Account-, project- en sessiesleutels voor chatconcepten blijven gescheiden. Muziek-localStorage is nu ook gescopeerd. Publieke blob-URL’s blijven een open lek. Er is geen destructieve opslagmigratie uitgevoerd.

Eerste klantgoedkeuring: review v11 bestaat, goedkeuren blijft geblokkeerd door interne QC. Tweede goedkeuring na animatie: NOT_RUN.

Achtergrondqueue en meldingen zijn in unit tests en eerdere lokale simulatie aanwezig. In deze fase is geen echte mail of push verstuurd. Worker is niet opnieuw langdurig gedraaid.

## Native app en VIP26

Bestaande Android Capacitor-app staat in `/Users/sergioarrias/HomeCheffProjects/homecheff-app`. Geen tweede app, geen storebuild, geen iOS-boom in de Studio-repo. VIP26 blijft inactief. Centrale push blijft PARTIAL.

## Klantscenario’s, prijzen niet geactiveerd

Basis `$2.038` plus `$0.20` herstelreserve. HC via bestaande centrale structuur.

| Scenario | Provider | Met reserve | HC | Euro slechtste pack |
|---|---|---|---|---|
| A bestaande muziek | $2.038 | $2.238 | 349 | €6.97 |
| B één nieuwe track | $2.143 | $2.343 | 365 | €7.29 |
| C drie nieuwe tracks | $2.353 | $2.553 | 398 | €7.94 |
| D vervolg, zelfde muziek | $2.038 | $2.238 | 349 | €6.97 |
| E alleen muziek wijzigen | $2.143 | $2.343 | 365 | €7.29 |
| F eigen upload | $2.038 | $2.238 | 349 | €6.97 |
| G alleen TikTok | $2.038 | $2.238 | 349 | €6.97 |

Drie voorbeelden zijn als drie generaties gerekend. `technicalHcFromProviderUsd(4.2109) = 656` en `4.9289 = 767` opnieuw bevestigd. Catalogus dekt één 42 s-generatie nog met 22 HC. Prijzen blijven uit.

Lokale QC, fingerprint, duckingmontage en chatdirector zijn gratis. Muziekgeneratie, beeld, stem, live chat en multimodale QC kosten geld.

Aflevering 3 tot nu toe blijft `$2.642967` uit 5.10B. Deze fase voegde `$0` providerkosten toe.

## Tests

- Volledige suite: 5764/5764
- Typecheck: PASS met `NODE_OPTIONS=--max-old-space-size=3072`
- Lint gewijzigde bestanden: 0 errors, 14 bestaande warnings
- Productiebuild: NOT_RUN, 8 GB RAM en zware swap
- Volledige 70-preset functionele herhaling: niet opnieuw gedaan; gedeelde presetopening is wel in de browser gecontroleerd

## Rapportstatus

- EXISTING_MUSIC_GENERATION_FOUND: PASS
- PREVIOUS_EPISODE_1_MUSIC_SOURCE: 4F.13 ElevenLabs reggae, 35,004063 s, `$0.0875`
- PREVIOUS_EPISODE_2_MUSIC_SOURCE: lokale `music-v71.mp3`, prompt UNVERIFIED
- CURRENT_EPISODE_3_MUSIC_SOURCE: hergebruikte standalone reggae, v10=v11
- ROOT_CAUSE_INCORRECT_CHRISTMAS_MUSIC: oude niet-kerstreggae bleef staan; nieuwe kerstwens startte geen nieuwe compositie
- ELEVENLABS_MUSIC_API_AVAILABLE: PASS, sleutel aanwezig; generatie niet gestart
- ELEVENLABS_CURRENT_MUSIC_PRICE: `$0.15` per minuut
- ELEVENLABS_COMMERCIAL_RIGHTS_VERIFIED: UNVERIFIED
- CUSTOMER_VIDEO_USAGE_RIGHTS_VERIFIED: UNVERIFIED
- STANDALONE_EXPORT_RIGHTS_VERIFIED: UNVERIFIED
- ADVERTISING_RIGHTS_VERIFIED: UNVERIFIED
- MUSIC_DOWNLOAD_RIGHTS_VERIFIED: UNVERIFIED
- MUSIC_CONTEXT_ISOLATION_VERIFIED: PASS in unit tests en montagepoort
- STALE_MUSIC_REUSE_PREVENTED: PASS
- DUPLICATE_MUSIC_CHARGES_PREVENTED: PASS in budget- en idempotentietests; live dubbelklik niet betaald uitgevoerd
- MUSIC_BUDGET_PROTECTION_VERIFIED: PASS, budget dicht
- MUSIC_VARIANT_A_STATUS: BLOCKED, wacht op budgetvrijgave
- MUSIC_VARIANT_B_STATUS: BLOCKED
- MUSIC_VARIANT_C_STATUS: BLOCKED
- MUSIC_VARIANT_A_URL: none
- MUSIC_VARIANT_B_URL: none
- MUSIC_VARIANT_C_URL: none
- FULL_FILM_PREVIEW_A_URL: none
- FULL_FILM_PREVIEW_B_URL: none
- FULL_FILM_PREVIEW_C_URL: none
- ACTUAL_MUSIC_DURATION_A: NOT_RUN
- ACTUAL_MUSIC_DURATION_B: NOT_RUN
- ACTUAL_MUSIC_DURATION_C: NOT_RUN
- MUSIC_DUCKING_VERIFIED: PARTIAL, bestaande sidechain/loudnorm blijft; nieuwe mixen niet gemaakt
- MUSIC_CONTINUITY_VERIFIED: NOT_RUN voor nieuwe mixen
- DIALOGUE_INTELLIGIBILITY_VERIFIED: NOT_RUN voor nieuwe mixen
- SOUND_EFFECTS_VERIFIED: PARTIAL, v11-stems blijven beschikbaar
- MOBILE_AUDIO_VERIFIED: NOT_RUN
- HUMAN_LISTENING_REQUIRED: yes
- STUDIO_MUSIC_LIBRARY_IMPLEMENTED: PASS voor lege/voorbereide bibliotheek
- CHAT_MUSIC_SELECTION_VERIFIED: PASS in browser met lokale director
- CHAT_MUSIC_ADJUSTMENT_VERIFIED: PASS in unit tests; volume start geen generatie
- CHAT_TO_TEMPLATE_VERIFIED: PASS, template toont gekozen muziek en houdt productie dicht
- CHAT_TO_CUSTOMER_PRODUCTION_VERIFIED: PARTIAL, geen echte klantproductie
- MOBILE_UX_VERIFIED: PARTIAL
- MOBILE_360X640_VERIFIED: PASS voor CTA en overflow; keuzes vragen scroll
- PRESET_PREVIEWS_IMPLEMENTED: PASS, bestaande lokale beelden
- PRESET_TEMPLATE_OPENING_VERIFIED: PASS via preset-URL; klik op de kaart zelf was in de automatisering niet altijd navigatie
- ACCOUNT_ISOLATION_VERIFIED: PARTIAL
- PROJECT_ISOLATION_VERIFIED: PARTIAL
- SESSION_ISOLATION_VERIFIED: PARTIAL
- SCENE_ISOLATION_VERIFIED: PARTIAL
- CROSS_CUSTOMER_ISOLATION_VERIFIED: PARTIAL
- PRIVATE_MEDIA_ACCESS_VERIFIED: FAIL voor bestaande publieke blobs; helper faalt dicht
- ACTUAL_QC_DATASET_SIZE: 14
- ACTUAL_QC_DETECTION_RATE: 0.50
- ACTUAL_QC_FALSE_POSITIVE_RATE: 0.333
- ACTUAL_QC_FALSE_NEGATIVE_RATE: 0
- ACTUAL_QC_UNCERTAIN_RATE: 0.50
- ACTUAL_QC_COST: 0
- FIRST_CUSTOMER_APPROVAL_VERIFIED: PARTIAL
- SECOND_CUSTOMER_APPROVAL_VERIFIED: NOT_RUN
- BACKGROUND_EXECUTION_VERIFIED: PARTIAL
- NOTIFICATIONS_VERIFIED: PARTIAL
- NATIVE_APP_CURRENT_STATUS: bestaande Android Capacitor-app, niet opnieuw gebouwd
- VIP26_CURRENT_STATUS: inactief
- TOTAL_TESTS_PASSED: 5764
- TOTAL_TESTS_FAILED: 0
- TYPECHECK_STATUS: PASS
- BUILD_STATUS: NOT_RUN
- LINT_STATUS: PASS op gewijzigde bestanden, 0 errors
- ACTUAL_PROVIDER_BALANCE_BEFORE: UNVERIFIED
- ACTUAL_PROVIDER_BALANCE_AFTER: UNVERIFIED
- ACTUAL_MUSIC_GENERATION_COST: 0
- ACTUAL_ADDITIONAL_COST: 0
- ACTUAL_HC_CONSUMED: 0
- ACTUAL_VIDU_CREDITS_USED: 0
- TOTAL_EPISODE_3_COST_TO_DATE: 2.642967
- ESTIMATED_REMAINING_ANIMATION_COST: 2.60
- ESTIMATED_REMAINING_LIPSYNC_COST: 0.90
- ESTIMATED_RECURRING_EPISODE_COST: 4.238 zonder nieuwe kerstmuziek; plus `$0.105` bij één nieuwe track
- ESTIMATED_CUSTOMER_PRICE_HC: 656 voor de oude v11-grondslag; 365 bij scenario B; niet geactiveerd
- ESTIMATED_PRODUCTION_MARGIN: 0.65 doel
- FREE_STORAGE_BEFORE: ongeveer 10–11 GiB
- FREE_STORAGE_AFTER: 11 GiB
- READY_FOR_MUSIC_OWNER_SELECTION: FAIL, tracks nog niet gegenereerd
- READY_FOR_FIRST_CUSTOMER_APPROVAL: PARTIAL
- READY_FOR_ANIMATION: FAIL
- READY_FOR_GENERIC_CUSTOMER_PRODUCTION: FAIL
- READY_FOR_CONTROLLED_DEPLOYMENT: FAIL
- READY_FOR_COMMERCIAL_LAUNCH: FAIL

## Stopmoment

Kosteloos werk is uitgevoerd. Betaalde muziekgeneratie wacht op expliciete toestemming van de eigenaar voor:

- maximaal drie ElevenLabs Music-generaties
- maximaal `$0.50`
- geschat `$0.315` bij de huidige `$0.15` per minuut
- geen Vidu, lipsync, nieuwe beelden, nieuwe stemmen, echte HC, betaalde chat of betaalde multimodale QC

Na toestemming: A/B/C genereren, drie filmvoorbeelden op v11 maken, audio controleren, daarna wachten op de muziekkeuze. Pas daarna mag versie 12 worden samengesteld. Versie 11 blijft staan.
