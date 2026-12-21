# Fase 5.12 overdracht

Studio-repo: `/Users/sergioarrias/HomeCheffProjects/homecheff video ai`  
Workspace `homecheff-motion` is een andere checkout.  
Versie 11 blijft de stilstaande voorproductie. Versie 12 is niet gemaakt. Animatie en lipsync zijn niet gestart.

## Bereikte resultaten

Drie kerstreggae-tracks zijn gegenereerd en als vergelijkingsmontages op versie 11 gezet. Alleen de achtergrondmuziek verschilt. Het bestaande Steve-productieaccount is geverifieerd. Aflevering 1, 2 en 3 staan als geïmporteerde masters op dat account. Originele producties onder `admin@homecheff.eu` zijn behouden. Wallet en andere klanten zijn niet gewijzigd.

De gecontroleerde Studio-wijzigingen staan op `main` en zijn live op `https://studio.homecheff.eu`. De Render-worker is handmatig naar dezelfde commit gezet, omdat auto-deploy uit staat.

## Muziek

- MUSIC_A_URL: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxj6n50001dhoi31whf53v/fase512-music-a.mp3
- MUSIC_B_URL: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxj6n50001dhoi31whf53v/fase512-music-b.mp3
- MUSIC_C_URL: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxj6n50001dhoi31whf53v/fase512-music-c.mp3
- FULL_PREVIEW_A_URL: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxj6n50001dhoi31whf53v/fase512-preview-a.mp4
- FULL_PREVIEW_B_URL: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxj6n50001dhoi31whf53v/fase512-preview-b.mp4
- FULL_PREVIEW_C_URL: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxj6n50001dhoi31whf53v/fase512-preview-c.mp4

MUSIC_GENERATED_COUNT: 3  
ACTUAL_MUSIC_COST: geschat `$0.315` bij `$0.15` per minuut. Gemeten providerbedrag is niet beschikbaar.  
MUSIC_RIGHTS_STATUS: PARTIAL. API-toegang werkt. `/v1/user` en `/v1/user/subscription` blijven 401 zonder `user_read`. Exact plan en downloadrechten blijven UNVERIFIED.  
MUSIC_SELECTION_REQUIRED: ja. Kies A, B of C.

Tracks: A 42,057 s, B 42,031 s, C 41,979 s. Previews: 40,041 s, 1080x1920. Oude achtergrondmuziek is uit de mix. Eindfade is ongeveer 1 seconde. Menselijk luisteren blijft nodig.

## Steve-account

Productie-Steve: `cmszybweq0000jl046b7qqvt5`, `steve@homecheff.eu`, centralUserId `c54bbbcf-1323-4539-8e30-c2a6b7f95662`.  
Lokaal Steve is een ander account: `cmxs0o6w50000dh5miesiz8h9`, central id `local-steve-homecheff`.  
Afleveringen 1-3 stonden op productie onder `admin@homecheff.eu` (`cmsnergcy0000ih04f3fl6ljp`).  
`sergio@homecheff.eu` is een apart adminaccount met 41 projecten en walletsaldo 9625. Dat account is niet samengevoegd.

STEVE_PRODUCTION_ACCOUNT_VERIFIED: PASS  
STEVE_PROJECTS_BEFORE: 4  
STEVE_PROJECTS_AFTER: 7  
TOTAL_OWN_PROJECTS_FOUND: 7 op Steve na koppeling, plus 7 originele admin-producties en 41 projecten op het aparte Sergio-adminaccount  
TOTAL_OWN_PROJECTS_LINKED: 3 geïmporteerde masters  
TOTAL_MEDIA_FILES_FOUND: 19 bibliotheekitems op Steve na koppeling, plus de drie masters  
TOTAL_MEDIA_FILES_LINKED: 19 bibliotheekitems plus 3 masters  
TOTAL_MISSING_MEDIA: UNVERIFIED voor niet-benoemde hashbestanden  
TOTAL_DUPLICATES_PREVENTED: 3, bestaande bundleKeys worden hergebruikt  
ORIGINAL_FILES_PRESERVED: PASS  
STEVE_WALLET_UNCHANGED: PASS, saldo 0  
OTHER_CUSTOMERS_UNCHANGED: PASS. Sergio bleef 41 projecten en saldo 9625. Admin bleef 7 projecten. Episode 3-bron `cmxuxj6n50001dhoi31whf53v` bleef van admin.

EPISODE_1_AVAILABLE_IN_STEVE: PASS als geïmporteerde master, project `cmxwnd2j000012jkshvl8ddgi`  
EPISODE_2_AVAILABLE_IN_STEVE: PASS als geïmporteerde master, project `cmxwnd2m000052jks28mqu4tr`  
EPISODE_3_AVAILABLE_IN_STEVE: PASS als geïmporteerde master van v11, project `cmxwnd2ns00092jksgbjmam5l`  
Deze drie zijn geen volledig bewerkbare Studio-projecten.

CHARACTERS_AVAILABLE_IN_STEVE: PASS voor Sergio, Rasta, CHEFF en DESIGNER in bibliotheek en personages.  
VOICES_AVAILABLE_IN_STEVE: PARTIAL. Sergio, Rasta, CHEFF-opname en bestaande stemitems zijn gekoppeld.  
WARDROBE_AVAILABLE_IN_STEVE: PARTIAL. Rasta-kleding is gekoppeld.  
MUSIC_AVAILABLE_IN_STEVE: PASS voor reggae plus A/B/C.  
SFX_AVAILABLE_IN_STEVE: PARTIAL. Deur en v11-effectenstem zijn gekoppeld.  
BRANDING_AVAILABLE_IN_STEVE: PARTIAL. HomeCheff-logo is gekoppeld.

Demy-referenties zijn niet in de algemene bibliotheek gezet.  
Inloggen als Steve op de live site is niet uitgevoerd: wachtwoord is niet gewijzigd en niet beschikbaar in deze sessie. Databasekoppeling is geen bewijs van een geslaagde browserlogin.

Backup: `.local-media/fase512/steve-backup-manifest.json`  
Masters blijven bereikbaar via publieke blob-URL’s wanneer de MacBook uitstaat. Dat is tegelijk een privacyprobleem.

## Live website

LIVE_STUDIO_URL: https://studio.homecheff.eu  
LIVE_CHAT_URL: https://studio.homecheff.eu/studio/app  
LIVE_PRESETS_URL: https://studio.homecheff.eu/studio/app/presets?group=all  
LIVE_PROJECTS_URL: https://studio.homecheff.eu/studio/app/projects  
LIVE_LIBRARY_URL: https://studio.homecheff.eu/studio/app/library  
LIVE_MUSIC_LIBRARY_URL: https://studio.homecheff.eu/studio/app/library/muziek  
LIVE_WARDROBE_URL: https://studio.homecheff.eu/studio/app/wardrobe  
LIVE_EPISODE_3_URL: https://studio.homecheff.eu/studio/app/projects/cmxwnd2ns00092jksgbjmam5l  
LIVE_REVIEW_URL: https://studio.homecheff.eu/studio/app/projects/cmxwnd2ns00092jksgbjmam5l/review  

Deze app-routes vragen login. Zonder Steve-wachtwoord is openen van projecten, bibliotheek, upload en download UNVERIFIED.

COMMIT_SHA: `b746ec4cc6324ed0e3d43f1ae146e30ed2421841`  
PUSH_STATUS: OK, `main`  
DEPLOYMENT_ID: `dpl_CtbVmBdho1k3PG34pF4LiDfBMwJ3`  
DEPLOYMENT_STATUS: Ready, alias `https://studio.homecheff.eu`  
Eerdere go-livecommits: `0a5742a14b2022ac552507477fdf82b8c27aae06`, `2d655214712f2b50c33f73647fcfc998c252b230`  
Rollback: `dpl_EhX7UoNDLapNsaS5TSgA7nyUQsve` / `41252629`, of `dpl_DrWXyjrMhHCXo14yyNi8Y3MJdVVk` / `0a5742a1`  
Worker: `https://homecheff-motion.onrender.com`, handmatige deploy `dep-dck90756e07s73f865n0`, SHA `0a5742a14b2022ac552507477fdf82b8c27aae06`. Latere commits wijzigen de worker niet.  
Worker `/health/video`: ok, ASS beschikbaar. `/health/vision?probe=1`: RT-DETR READY.  
`POST /jobs/live-production/process` zonder geheim: 401.

Lokale `.env` wijst naar dezelfde Neon-database als productie. Lokale ontwikkeldatabase is `homecheff_phase4d1` op localhost.  
`STUDIO_CUSTOMER_LLM` staat niet in de Vercel-productievariabelen. `OPENAI_API_KEY` is wel aanwezig. De chatbudgetledger staat in een tijdelijke map en is geen duurzame productiebudgetpoort. Daarom is de betaalde AI-chat niet opengezet.  
Onbeschermde chat-POST zonder login: 401. Project-, notificatie- en private-media-API’s zonder login: 401.

Publieke blob-URL’s van privéproducties blijven zonder login bereikbaar. Privacy is geen PASS.

Publieke homepage is live gecontroleerd op 360x640, 375x667, 390x844, 393x852, 430x932, tablet 768 en desktop 1280. Geen afgesneden kopknoppen en geen horizontale overflow. Loginpagina is bruikbaar. Ingelogde Studio-schermen, chat met toetsenbord, upload, muziekspeler, review en download zijn zonder Steve-login UNVERIFIED.

Kwaliteit vóór de eerste commit: prisma PASS, lint 0 errors / 587 warnings, typecheck PASS, tests 5764/5764, productiebuild PASS met heap 3072.

## Privacy

ACCOUNT_ISOLATION_VERIFIED: PARTIAL. API’s weigeren anonieme toegang. Twee echte klantlogins zijn niet uitgevoerd.  
CROSS_CUSTOMER_ACCESS_BLOCKED: UNVERIFIED zonder tweede klantsessie.  
PRIVATE_MEDIA_ACCESS_VERIFIED: FAIL voor directe blob-URL’s.  
PUBLIC_PRIVATE_MEDIA_REMAINING: ja, onder meer v11-full.mp4 en de drie episode-masters.  
CRITICAL_SECURITY_BLOCKERS: publieke privémedia. Geen destructieve opslagmigratie uitgevoerd.

## Achtergrond en meldingen

De worker draait de live-productiepoller op de nieuwe commit. Vercel start dezelfde poller via `instrumentation.ts`. Een echte klantjob is niet gestart.  
Notificatieteksten bestaan: “Je beelden en geluid staan klaar om te beoordelen.” en “Je video staat klaar om te beoordelen.” Er is geen mail naar echte klanten gestuurd.  
BACKGROUND_EXECUTION_VERIFIED: PARTIAL  
NOTIFICATIONS_VERIFIED: PARTIAL

Automatische klantproductie blijft dicht zolang QC menselijke controle nodig heeft.

## Film

CURRENT_EPISODE_VERSION: 11  
CURRENT_DURATION: 40.041  
CURRENT_RESOLUTION: 1080x1920  
OWNER_MUSIC_SELECTION_REQUIRED: ja  
PREPRODUCTION_APPROVAL_REQUIRED: ja  
FINAL_ANIMATION_SHOT_COUNT: 16  
Vidu-tarief opnieuw gelezen: Q3 Turbo 1080p 13 credits/s, 1 credit `$0.005`, lipsync 20 credits per begonnen 5 s.

| Shot | Duur | Spreker | Lipsync | Beweging |
|---|---|---|---|---|
| ep3-plant | 3 | DESIGNER | ja | natuurlijke reactie, geen kale zoom |
| ep3-oliebollen | 2 | DESIGNER | ja | lichte nadruk op de vijf oliebollen |
| ep3-rasta | 2 | Rasta | ja | eigen regel |
| ep3-count | 2 | DESIGNER | ja | eigen regel |
| ep3-rasta-twenty | 3 | Rasta | ja | eigen regel |
| ep3-cheff | 3 | geen | nooit | alleen visuele reactie |
| ep3-sergio | 3 | Sergio | ja | punchline, CHEFF zonder lipsync |
| ep3-cheff-bag | 2 | geen | nooit | zak blijft zichtbaar |
| ep3-flashback-transition | 1 | geen | nee | titelkaart |
| ep3-flashback-stall | 3 | geen | nee | kraamgeometrie behouden |
| ep3-flashback-product | 2 | Emma | nee | voice-over |
| ep3-flashback-demy | 2 | geen | nee | Demy zonder eigen dialoog |
| ep3-flashback-bag-hold | 2 | geen | nee | papieren zak |
| ep3-flashback-leave | 3 | geen | nee | vertrek met zak |
| ep3-return-living-room | 2 | geen | nee | terugkeer |
| ep3-final-pose | 5 | Emma | nee | eindpose, voice-over |

ESTIMATED_VIDU_CREDITS: 520 motion + 120 lipsync = 640  
ESTIMATED_ANIMATION_COST: `$2.60`  
ESTIMATED_LIPSYNC_COST: `$0.60`  
ESTIMATED_REPAIR_RESERVE: `$0.80`  
PROPOSED_FINAL_PRODUCTION_BUDGET: `$4.00`  
Animatie start pas na muziekkeuze, voorproductiegoedkeuring, interne controle en expliciet animatiebudget.

Exports A-D zijn voorbereid als plan. Sociale publicatie is niet uitgevoerd.  
TOTAL_ACTUAL_ADDITIONAL_COST: geschat `$0.315` muziek  
ACTUAL_HC_CONSUMED: 0  
ACTUAL_VIDU_CREDITS_CONSUMED: 0

## Eindstatus

STEVE_ACCOUNT_COMPLETE: PARTIAL  
STUDIO_ACTUALLY_LIVE: PASS voor de gedeployde site, PARTIAL voor ingelogde eigenaarscontrole  
STUDIO_READY_FOR_OWNER_USE: PARTIAL  
STUDIO_READY_FOR_CUSTOMERS: PARTIAL  
STUDIO_READY_FOR_PAID_PRODUCTION: FAIL  
EPISODE_3_READY_FOR_OWNER_APPROVAL: PASS als stilstaande v11 plus muziekkeuze  
EPISODE_3_READY_FOR_ANIMATION: FAIL  
EPISODE_3_READY_FOR_PUBLICATION: FAIL

## Beslissingen van de eigenaar

1. Kies muziek A, B of C.
2. Keur de voorproductie van versie 11 goed of af.
3. Geef een expliciet animatiebudget.
4. Log zelf in met het bestaande Steve-account en controleer de gekoppelde projecten.
5. Privacy blijft open zolang privéblobs publiek zijn. Een destructieve opslagmigratie vraagt aparte toestemming.
6. Betaalde AI-chat blijft dicht tot er een duurzame productiebudgetpoort is en jij die route vrijgeeft.
