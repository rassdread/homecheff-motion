# Fase 5.10A overdracht

Studio-repo: `/Users/sergioarrias/HomeCheffProjects/homecheff video ai`  
Git: `main` @ `41252629`, niet gecommit, niet gepusht.  
Workspace `homecheff-motion` is een andere checkout.  
Bestaand werk behouden. Geen reset, clean, stash, push, productiedeploy of live migratie.

Versies 1 tot en met 9 blijven beschikbaar. Versie 10 is een kosteloze hermontage voor eigenaarsbeoordeling. Goedkeuring is niet automatisch gegeven.

## Links

- PROJECT_URL: http://127.0.0.1:3010/studio/app/projects/cmxuxj6n50001dhoi31whf53v
- REVIEW_V10_URL: http://127.0.0.1:3010/studio/app/projects/cmxuxj6n50001dhoi31whf53v/review?stage=preproduction&token=cmsnergcy0000ih04f3fl6ljp.cmxuxj6n50001dhoi31whf53v.preproduction.10.03893cff66b92b32.e07c58037cd933a46f875a8e&version=10
- REVIEW_V9_URL: http://127.0.0.1:3010/studio/app/projects/cmxuxj6n50001dhoi31whf53v/review?stage=preproduction&token=cmsnergcy0000ih04f3fl6ljp.cmxuxj6n50001dhoi31whf53v.preproduction.9.d4176edd927a4d82.446f92edb14cd0be07752eeb&version=9
- EPISODE_3_V10_PREVIEW_URL: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxj6n50001dhoi31whf53v/v10-full.mp4
- V9_FULL_URL: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxj6n50001dhoi31whf53v/v9-full.mp4
- V10_V9_COMPARISON_URL: reviewpagina hierboven, sectie Vergelijking met vorige versie. v9 blijft 56,041 s.
- ALL_SCENE_PLATES_URL: reviewpagina, sectie Alle scènebeelden. Gebruikte platen blijven de bestaande v9-bestanden, zonder de afgekeurde overdracht.
- AUDIO_MASTER_V10_URL: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxj6n50001dhoi31whf53v/v10-audio-master.m4a
- SFX_V10_URL: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxj6n50001dhoi31whf53v/v10-sfx-stem.m4a
- COMMERCIAL_V10_URL: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxj6n50001dhoi31whf53v/v10-commercial-stem.m4a
- FINAL_GROUP_POSE_URL: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxj6n50001dhoi31whf53v/v9-ep3-final-pose-plate.png
- STUDIO_CHAT_URL: http://127.0.0.1:3010/studio/app
- PRESETS_URL: http://127.0.0.1:3010/studio/app/presets?group=all
- SUBTITLES_V10_URL: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxj6n50001dhoi31whf53v/v10-dialogue.srt

Geëxporteerde v10-video: 40,041 s, 9:16, HTTP 200. v9 blijft HTTP 200 en 9.145.899 bytes.

## Contextisolatie

Onderzochte vervuiling:

- Vaste chatsleutel `hc-chat-production-draft`
- Gedeelde `new`-conceptopslag
- Heropenen van een concept op titel
- Laatste draft ophalen zonder project-id
- Home-prompt en klantdraad zonder sessie
- Hergebruik alleen op bestandsnaam

Hersteld:

- Nieuwe producties krijgen een unieke sessie, ook vóór opslaan.
- Chat, prompt, klantdraad en conceptgeschiedenis zijn sessie- of projectgebonden.
- Een nieuw project opent geen draft op titel of op “laatste draft”.
- Een vervolg mag personages, stemmen, merkstijl en schaal meenemen. Kleding, locatie, muziek en scènes alleen na expliciete keuze.
- Oude gedeelde sleutels worden bij openen van Studio genegeerd en verwijderd.

Nog open: de browsersleutel gebruikt nog `local` als eigenaar zolang de client geen account-id heeft. De server blijft eigenaar- en projectgebonden.

## Referenties en locatie

Iedere referentie heeft rollen. Een gezichtsopdracht krijgt geen groepsfoto. Street View blijft lokaal.

Aanwezige Street View-foto’s, alleen lokaal:

- `street-view-praxis-front.jpg`
- `street-view-sweet-salt-close.jpg`
- `street-view-parking-side.jpg`
- `street-view-sweet-salt-full.jpg`
- eerdere `praxis-location-overview.jpg`

Provider-safe blijft: `demy-face.jpg` plus vier actuele kraamfoto’s. Geen Street View naar providers en geen Street View-pixels in de video.

Lokale ruimtelijke lezing: Sweet & Salt links, huidige houten kraam op de oude parkeerplaats, Praxis rechtsachter. De vier nieuwe hoeken bevestigen die indeling. De kraamfoto’s blijven leidend voor de kraam zelf.

## Productiecontrole

Vóór een betaalde plaatrequest draait nu `preGenerationQc`. Street View, afgekeurde overdracht en vreemde eigenaar blokkeren of blijven lokaal. Fingerprints maken hergebruik afhankelijk van inhoud, niet van een bestandsnaam. Een muziekwijziging hoeft geen nieuwe platen te maken.

Na beeld blijft ruimtelijke QC actief. Onzekerheid wordt geen PASS. De afgekeurde overdracht faalt.

Automatisch herstel blijft begrensd. Deze fase startte geen herstelgeneratie.

## Chat

Live AI-chat blijft uit (`STUDIO_CUSTOMER_LLM` staat niet aan). Er is geen betaald chatverzoek gedaan.

Wel in de browser gecontroleerd: de zin over de oliebollenkraam opent het voorstel, vat de wens samen en vraagt ontbrekende gegevens. De bakkerijtekst uit een eerdere sessie kwam daarna niet terug. `Bedrijfslocatie` toont uploads, `$0.52 · 81 HC` en een geblokkeerde startknop.

Praktijktest live AI, nog niet gestart:

- 8 beurten ongeveer `$0.0454`
- 10 / 25 / 50 berichten ongeveer `$0.053` / `$0.1325` / `$0.265`
- maximum voor een korte praktijktest: `$0.27`

## Montage v10

Doel 38–40 s. Werkelijke duur 40,041 s.

Behouden: vijf oliebollen, wintertruien, goedgekeurde personages, bestaande stemmen, Emma-commercial, HomeCheff-afsluiting.

Montage:

- Opening tot Sergio blijft de bestaande woonkamerplaten.
- `10 MINUTEN EERDER…` via de zak.
- Flashback: kraam, product, Demy achter de balie, Sergio met zak op de locatie, weglopen.
- Geen afgekeurde overdracht.
- Geen herhaalde kraamcommercial na terugkeer.
- Eindpose met Sergio, Rasta, DESIGNER, CHEFF en de plant.

Open beeldpunten:

- DESIGNER draagt op de telplaat nog witte handschoenen.
- 9:16 toont Sweet & Salt deels, Praxis vaak alleen deels.
- Extra medewerker achter de kraam.
- Wegloopplaat toont `Versgebakken`.
- Demy blijft fotorealistischer dan de seriestijl.
- Sweet & Salt staat niet op de houten kraam. De commercialkaart noemt nog `Demy · Sweet & Salt`.

Commercialzin ongewijzigd, zonder nieuwe stem:

`Ook zin in verse oliebollen? Haal ze bij Demy van Sweet & Salt, bij de Praxis in Vlaardingen.`

Alternatief ter beoordeling:

`Ook zin in verse oliebollen? Haal ze bij Demy van Oliebollenkraam Vlaardingen, bij de Praxis.`

## Muziek

Reviewpagina meldt: TikTok-fragment 22 s, video 40 s, zelfstandige mix gebruikt een aparte toegestane track. Officiële preview duurt 22,368 s en is niet in de downloadbare MP4 vastgezet. Menselijk luisteren, telefoon en mono blijven open. Mono-downmix is wel gemaakt; piek 0,0 dB, gemiddeld −18,0 dB.

## Kosten

Vorige voorproductie: `$1.932024` van `$2.00`. Resterend `$0.067976`. Deze fase: `$0`.

| Post | Bedrag | Soort |
|---|---|---|
| Eerste beeldgeneratie | $1.0037 | herberekend uit 16/30 |
| Herstelgeneraties | $0.8783 | 14 van 30 verzoeken |
| Herstelpercentage | 46,7% | 14/30 |
| Spraak | $0.05 | eerder geschat |
| Chat deze fase | $0 | live chat uit |
| Beeld/audio/video-QC | $0 | lokaal |
| Beweging | $3.33 | geschat, niet gestart |
| Lipsync | $0.40 | geschat, niet gestart |
| Herstelreserve | $0.8789 | 46,7% van plaatkosten |
| Vervolgaflevering | $4.9289 | hergebruik + animatie + reserve |
| Technische klantprijs | 767 HC | niet geactiveerd |
| Marge | 65% | bestaande doelstelling |

Interne Studiofouten worden niet als nieuwe klantopdracht geboekt. Prijzen blijven uit.

Vermijdbare hergeneraties in v9: groepslekken, kleding, overdracht door de wand, herhaalde commercialshots. Dat zijn Studio- of selectiefouten, geen nieuwe klantwens.

## Voorbereide betaalde correcties

Niet uitgevoerd. Conservatieve raming `$0.12` per plaat, maximum `$0.18`. Resterend fasebudget `$0.067976` is te laag.

1. Telplaat DESIGNER zonder witte handschoenen. Referenties: huidige DESIGNER-plaat, kleding wintertrui. Provider krijgt geen Street View. Goedkoper alternatief: ontbreekt, de fout zit in het bestaande beeld.
2. Kraamshot 9:16 met Sweet & Salt, kraam en Praxis, zonder extra medewerker. Referenties: vier kraamfoto’s plus lokale ruimtelijke notitie. Street View blijft lokaal.
3. Demy achter de balie in seriestijl, zonder wandoorsnijding. Referenties: `demy-face` en kraamfoto. Geen overdracht forceren.
4. Wegloopshot zonder `Versgebakken` en zonder extra medewerker. Referenties: kraamfoto’s en huidige leave-plaat als compositie, niet als goedgekeurde tekst.
5. Optionele echte overdracht alleen als Demy, balie en zak ruimtelijk kloppen. Anders blijft de huidige montage: Demy, product, Sergio met zak.

Nieuwe commercialzin alleen na toestemming, geschat `$0.05`.

## Tests

- Unit tests: 5750/5750
- Fase 5.10A-tests: 9/9
- Typecheck: PASS
- Lint: 0 errors, 587 warnings
- Build: PASS
- Echte browsertests: review v10, chatvoorstel, bedrijfslocatietemplate, 70/70 presets
- Simulaties: 8 branches plus isolatie, rollen, QC, kosten
- Presetduur: 932 s voor 70 presets, ongeveer 13 s per preset. De eerdere 30 s-wacht zit niet meer in het huidige script; de resterende tijd is pagina, upload en mobiel formaat.

Projectpagina zonder login vraagt om inloggen. Review met token opent wel.

## Metrics

- CONTEXT_ISOLATION_IMPLEMENTED: PASS
- ACCOUNT_ISOLATION_VERIFIED: PARTIAL
- PROJECT_ISOLATION_VERIFIED: PASS
- SESSION_ISOLATION_VERIFIED: PASS
- SCENE_ISOLATION_VERIFIED: PARTIAL
- CROSS_CUSTOMER_ISOLATION_VERIFIED: PARTIAL
- REFERENCE_ROLES_IMPLEMENTED: PASS
- MULTIPLE_LOCATION_REFERENCES_SUPPORTED: PASS
- REFERENCE_SELECTION_VERIFIED: PASS
- OLD_INSTRUCTIONS_EXCLUDED: PASS
- UNWANTED_GROUP_COMPOSITION_PREVENTED: PARTIAL
- STALE_GENERATION_REUSE_PREVENTED: PASS
- PRE_GENERATION_QC_IMPLEMENTED: PASS
- POST_GENERATION_QC_IMPLEMENTED: PASS
- SPATIAL_INTERSECTION_QC_IMPLEMENTED: PASS
- AUTOMATIC_REPAIR_IMPLEMENTED: PARTIAL
- AUTOMATIC_REPAIR_LIMITS_VERIFIED: PASS
- ACTUAL_QC_DETECTION_RATE: NOT_RUN
- FALSE_POSITIVE_RATE: NOT_RUN
- INTELLIGENT_CHAT_IMPLEMENTED: PARTIAL
- LIVE_AI_CHAT_ACTUALLY_TESTED: NOT_RUN
- CHAT_TO_TEMPLATE_VERIFIED: PASS
- CUSTOMER_APPROVAL_FLOW_VERIFIED: PARTIAL
- BACKGROUND_EXECUTION_VERIFIED: PARTIAL
- NOTIFICATIONS_VERIFIED: PARTIAL
- EPISODE_3_V10_PREVIEW_URL: zie links
- ACTUAL_VIDEO_DURATION: 40.041
- ALL_APPROVED_DIALOGUE_PRESERVED: PASS
- DUPLICATE_COMMERCIAL_SCENES_REMOVED: PASS
- INCORRECT_WALL_INTERSECTION_REMOVED: PASS
- ACTUAL_LOCATION_ACCURACY: PARTIAL
- SWEET_AND_SALT_CORRECT_POSITION: PARTIAL
- OLIEBOLLENKRAAM_CORRECT_POSITION: PASS
- PRAXIS_CORRECT_POSITION: PARTIAL
- MUSIC_CONTINUITY_VERIFIED: PARTIAL
- TIKTOK_MUSIC_PREVIEW_VERIFIED: PARTIAL
- ORIGINAL_SERIES_STYLE_VERIFIED: PARTIAL
- FINAL_GROUP_POSE_VERIFIED: PASS
- TOTAL_TESTS_PASSED: 5750
- TOTAL_TESTS_FAILED: 0
- TOTAL_REAL_BROWSER_TESTS: review, chat, template, 70 presets
- TOTAL_SIMULATED_TESTS: 8 branches plus unitisolatie
- TYPECHECK_STATUS: PASS
- BUILD_STATUS: PASS
- LINT_STATUS: PASS, 0 errors
- ACTUAL_ADDITIONAL_COST: 0
- ESTIMATED_REMAINING_IMAGE_COST: 0.48
- ESTIMATED_REMAINING_AUDIO_COST: 0.05
- ESTIMATED_REMAINING_ANIMATION_COST: 3.33
- ESTIMATED_QC_COST: 0.0252
- ESTIMATED_REPAIR_RESERVE: 0.8789
- ESTIMATED_RECURRING_EPISODE_COST: 4.9289
- ESTIMATED_CUSTOMER_PRICE_HC: 767
- ESTIMATED_PRODUCTION_MARGIN: 0.65
- READY_FOR_OWNER_REVIEW: PARTIAL
- READY_FOR_PAID_IMAGE_CORRECTIONS: FAIL
- READY_FOR_ANIMATION: FAIL
- READY_FOR_GENERIC_CUSTOMER_PRODUCTION: FAIL
- READY_FOR_CONTROLLED_DEPLOYMENT: FAIL

## Toestemming nodig

1. Eigenaarsbeoordeling van v10.
2. Extra beeldbudget boven `$0.067976`. Vier noodzakelijke platen: verwacht `$0.48`, maximum `$0.72`.
3. Optionele overdrachtsplaat alleen als de montage zonder overdracht niet volstaat: extra `$0.12` tot `$0.18`.
4. Optionele nieuwe commercialstem: ongeveer `$0.05`.
5. Live AI-chatpraktijktest: maximum `$0.27`.
6. Animatie en lipsync blijven dicht tot QC en budget dat toelaten.

Gestopt vóór nieuwe betaalde generatie.
