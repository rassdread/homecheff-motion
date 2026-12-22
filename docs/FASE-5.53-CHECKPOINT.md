# Fase 5.53 — checkpoint productie-inventarisatie

Datum: 22 december 2026.
Repo: `/Users/sergioarrias/HomeCheffProjects/homecheff video ai` op `main`.
Andere checkout `homecheff-motion` staat op `feature/passion-character-masters-preview` en is niet aangeraakt.

## SHA

Dit checkpoint beschrijft de start van 5.53. De livegang daarna staat in `docs/FASE-5.53-5.65-STUDIO-LIVEGANG.md`.

Start-SHA bij inventarisatie:

- Git `main` / `origin/main`: `c7d4a3177e27b08f0c86bad9d1b3f3a4ff21c87a` (fase 5.47).
- Live frontend: `https://studio.homecheff.eu`, Vercel `dpl_3zZfpVS8ebkrp3cgeriU1xBzgSN8`.
- Render-worker: `https://homecheff-motion.onrender.com`, `sourceCommitSha` `266b68847631ce32524b33e96662c7939047a467`.

Lokale 5.48–5.52-code stond toen niet op `origin/main`. De drie films zelf stonden wel in de productiedatabase en blobopslag.

## Beschermde producties

- Aflevering 1 admin 8 / Steve 8
- Aflevering 2 admin 11 / Steve 11
- Aflevering 3 admin 32 / Steve 11

Geen nieuwe render, stem, mix of eindkaart in deze ronde.

## Statuslabels

| Onderdeel | Status | Toelichting |
|---|---|---|
| studio.homecheff.eu | LIVE_VERIFIED | Homepage 200, lang=nl, canonical aanwezig |
| Frontend 5.48–5.52 | LOCAL_ONLY | Niet gecommit, niet gedeployed |
| Render-worker | LIVE_VERIFIED | SHA 266b6884, achter op lokale montagecode |
| Productiedatabase | LIVE_VERIFIED | Kosten-events en projecten leesbaar |
| Centrale authenticatie | PARTIAL | Sessiecookies bestaan; Steve-login in deze ronde nog niet opnieuw gedaan |
| Centrale HC-wallet | PARTIAL | Growth is spend authority bij centrale flags; maandgrant ontbreekt |
| Stripe | IMPLEMENTED | Webhooks voor checkout, subscription, invoice.paid; geen refund-cases |
| Abonnementen | PARTIAL | Prijzen €15/€29/€79 live; monthlyCredits blijft 0 |
| Creditpakketten | LIVE_VERIFIED | 250/500/1000/2500 HC op /pricing |
| Presets | IMPLEMENTED | 70 kaarten; klik opent template of creative |
| Muziekbibliotheek | PARTIAL | Free Music bestaat; niet in deze ronde opnieuw beluisterd |
| Stemmenbibliotheek | PARTIAL | Denzel E blijft officiële Rasta-stem in code |
| AI-chat | PARTIAL | Basisassistent live; betaalde chat uit |
| Automatische QC | PARTIAL | Plaat/blur deels echt; video/lipsync vaak NEEDS_HUMAN_REVIEW |
| Mediabeveiliging | PARTIAL | Auth-route bestaat; oude public blobs blijven open |
| SEO | PARTIAL | robots/sitemap 200; dubbele titels, interne codes, hreflang zwak |
| Juridische pagina's | PARTIAL | Live, maar interne reviewcodes zichtbaar |
| Maandelijkse HC-toekenning | FAILED | Publiek beloofd, server schrijft niet bij |

## Oorzaak maandelijkse HC

`STUDIO_NL_TARGET_CATALOG` toont 900 / 1.800 / 5.000.
`STUDIO_PLANS.monthlyCredits` is 0.
`invoice.paid` zet alleen `billingStatus` en schrijft geen HC.
FAQ `plan-hc` belooft toekenning; FAQ `hc-accumulate` ontkent een maandquotum.

Vervolg: bron gelijk trekken, grant-pad achter een uitgeschakelde vlag, geen echte bijschrijving zonder eigenaarsgoedkeuring.
