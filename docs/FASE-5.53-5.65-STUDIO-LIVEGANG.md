# Fase 5.53–5.65 — Studio livegang

Datum: 22 december 2026.  
Repo: `/Users/sergioarrias/HomeCheffProjects/homecheff video ai` op `main`.  
Beschermde producties zijn niet opnieuw gerenderd, niet van stem, mix, muziek, lipsync of eindkaart veranderd, en niet openbaar gemaakt.

## Productie na livegang

- Frontend: `https://studio.homecheff.eu`, Vercel `dpl_CJNM5aXwxZvvzr5kyvvejEHS4cVh`
- Git / frontend-SHA van de laatste code-release: `43f28ff00cb720b7b497880bf510d836dd5ca57e`
- Worker: `https://homecheff-motion.onrender.com`, `sourceCommitSha` `43f28ff00cb720b7b497880bf510d836dd5ca57e`
- Worker deploy: `dep-dclbjjss728c73epbm0g`
- Worker health/video: ok, ffmpeg met drawtext, subtitles en ass
- Worker vision: object detector READY
- Rollback frontend: `a7ab1a3b` / `dpl_AJuLVaBbrFi1oXCYnFt5DuFzzZFY`, of eerder `5ab7916d` / `dpl_HDkhGArCcUbGP6TN1Fg72UzGupTN`
- Rollback worker: `5ab7916d` of `266b6884`

Een functie die alleen in code staat is niet als LIVE_VERIFIED gerapporteerd.

## Wat live is gezet

- Eerlijke prijstekst: catalogus-HC zichtbaar, automatische bijschrijving uit
- Nieuwe abonnementscheckout gepauzeerd zolang Stripe €7,99 / €24,99 / €79,90 niet gelijk is aan €15 / €29 / €79
- `/abonnementen` met gratis, limiet, HC en nog-niet-beschikbaar
- 70 presets geprijsd als voorstel, niet actief
- Presetklik opent `/studio/app/templates/[id]`
- Vier herstelniveaus, standaard zelf controleren
- Publieke juridische pagina’s zonder interne reviewcodes
- Cookiebanner met weigeren en intrekken
- Landingspagina’s en `/voorbeelden` zonder openbare films
- Login en admin achter noindex; anonieme `/admin` gaat naar login
- Canonical, hreflang en titels zonder dubbele merknaam op de gecontroleerde kernpagina’s
- `/make-ai-video` heeft `lang=en`
- `/hoe-het-werkt`, `/hoe-werkt-studio` en `/studio/examples` hebben een eigen canonical
- Publieke leespagina’s hebben leesbaar contrast op de donkere site-achtergrond
- FAQ noemt geen interne code `failed_generation_refund` meer

## Wat dicht blijft

- Nieuwe commerciële tarieven
- Maandelijkse HC-toekenning
- Betaalde AI-chat
- Openbare publicatie van de drie afleveringen
- Verwijderen of migreren van bestaande blobs
- Echte klantbetalingen en saldowijzigingen

## Beschermde versies, opnieuw gelezen

| Productie | Admin | Steve |
|---|---|---|
| Alles uit eigen tuin | 8 | 8 |
| Onder de lampen | 11 | 11 |
| O Dennenboom | 32 | 11 |

Full-, mobile- en HQ-bestanden van 5.52 gaven HTTP 200. Er is geen Steve-browseressie gebruikt.

## Lokale kwaliteit van de laatste code-release

- prisma validate/generate: PASS
- lint: 0 errors, 588 warnings
- typecheck: PASS via productiebuild
- tests: 5873/5873 na de extra SEO-herstelronde; live SHA volgt na deploy
- productiebuild: PASS
- extra providerkost deze ronde: 0
- extra HC deze ronde: 0

## Open punten

Zie het eindrapport. Eigenaarsbesluiten staan daar onderaan.
