# Studio — fase 5.73C REAL PRODUCTION QUALITY & SELF-SERVICE HARDENING

Datum: 24 december 2026.  
Uitgangspunt: de echte 5.73B-commercial, versie 2 en versie 4.  
Geen nieuwe betaalde AI-generatie in deze fase.

## 1. Oorzaak van de personagefouten

De bestaande character locks stonden op de originele personages. De live klantroute las die locks niet.

Bewezen keten:

1. `CHEFF`, `DESIGNER` en `Rasta` hadden kleding, appearance en `voiceLock`.
2. De realistische varianten waren nieuwe records zonder die velden.
3. Live productie laadde alleen naam en portret-URL.
4. `"CHEFF Realistisch"` miste de exacte garderobenaam `CHEFF`.
5. Elke scène werd opnieuw vanaf het portret gemaakt. Unieke `locationId`s verhinderden continuïteitsplaten.
6. gpt-image kreeg portretbytes plus prompt. `input_fidelity` bestaat niet op gpt-image-2.
7. Vidu img2video krijgt alleen de plaat. Extra identiteitsreferenties ondersteunt die call niet.
8. QC kon een ontbrekende hoed niet hard afkeuren.

Daardoor had scène 1 muts en schort, scène 2 geen muts, de eerste eindkaart een trui, en de vervolgeindkaart opnieuw andere kleding.

## 2. Wat zonder nieuwe generatie is hersteld

- Centrale lock: `studio-character-production-lock.ts` hergebruikt wardrobe, identity en variantnamen.
- Dezelfde lock gaat mee in live productie, de generieke planner, storyboard-scènebeelden, presets, foto-naar-video en gated plaatherstel.
- Live productie laadt kleding, accessoires, appearance en voiceLock, en erft die van het origineel als de variant leeg is. Realistische en animatievarianten gebruiken dezelfde overerving.
- Een klant kan een stijlvariant als nieuw personagerecord opslaan. Het origineel blijft staan. De portretconversie start geen betaalde generatie.
- Lokale varianten hebben die locks nu overgenomen. De originelen zijn niet overschreven.
- Garderobe en planner houden één outfit vast, tenzij de klant een andere outfit vraagt.
- Vorige scèneplaat gaat mee als continuïteitsreferentie.
- Bibliotheek- en lokale portret-URL's blijven bruikbaar als identiteitsreferentie.
- Eindkaartprompt vraagt geen getekend logo meer. Montage plaatst `logo-lockup.png` als laag.
- Lokale persist bewaart een nieuwe hash per inhoud, zodat herstel oude bestanden niet overschrijft.
- Eindgoedkeuring is een klantkijkcontrole. Automatische release blijft QC-pass eisen.
- Review heeft een downloadlink. Voorstelcijfers volgen de shots.
- Merkspelling in script en ondertitel is HomeCheff. Whisper blijft geen uitspraakbewijs.
- Betaalde vision- en muziekcalls schrijven voortaan een kostenevent.

## 3. Lokale montage op bestaande versie 4

Versie 2 en 4 zijn onaangeroerd. Er is een nieuwe lokale testkopie `full-v5-logo-overlay.mp4`.

Op die kopie:

- het officiële lockup staat onderin met marge;
- de verzonnen HomeChe-tekst is afgedekt;
- het grijze afdekvlak blijft zichtbaar.

Een schone eindkaart zonder verzonnen logo vraagt een nieuwe plaat. Die is niet gegenereerd.

## 4. Tijd en kosten van 5.73B

Bron: lokale ledger van project `cmy1tzx63000f2jw5xp4szkzc`. Geen nieuwe providerkost in 5.73C.

| Venster | UTC | Duur | Inhoud |
|---|---|---:|---|
| Eerste platen en stem | 17:24–17:35 | ~11 min | 3 platen, 2 stemmen |
| Technische onderbreking | 17:35–17:51 | ~16 min | QC, persist, montageherstel, herstarts |
| Storyboard tot beweging | 17:51–17:58 | ~7 min | eerste goedkeuring en look-check |
| Beweging, lipsync, montage | 17:58–18:03 | ~5 min | Vidu plus eindmontage |
| Vervolg | 18:07–18:10 | ~3 min | alleen eindkaart opnieuw |

Bekende 5.73B-kost blijft $1,8201 plus de onbekende CHEFF-variant. 5.73C additional provider cost: $0.

## 5. Wat een echte productieproef nog moet bewijzen

- Of gpt-image de aangescherpte lockprompt en continuïteitsplaat in nieuwe scènes vasthoudt.
- Of een nieuwe eindkaart zonder getekend logo ontstaat.
- Of lipsync-offset op mondframes meetbaar is. Die meting is nu `unmeasured`.
- Of een klant zonder ontwikkelaar een nieuwe variant kan laten maken. Betaalde conversie blijft uit tot toestemming.
- Of Vidu ooit extra identiteitsbeelden aankan. Op img2video is dat nu niet zo.

## 6. Vlaggen

| Vlag | Stand |
|---|---|
| EXISTING_CHARACTER_ARCHITECTURE_REUSED | ja |
| CHARACTER_CONTINUITY_ROOT_CAUSE_IDENTIFIED | ja |
| ALL_PRODUCTION_ROUTES_CONNECTED | ja voor de centrale lockprompt; Vidu blijft plaat-only |
| CHARACTER_REFERENCES_REACH_PROVIDER | portret ja bij image edit; Vidu alleen de plaat |
| REALISTIC_VARIANT_LOCKS_VERIFIED | ja, lokaal overgenomen |
| CHARACTER_CONTINUITY_REGRESSION_TESTS_PASSED | ja, prompt/lock tests; geen nieuwe pixelproef |
| CHARACTER_CONTINUITY_FIXED | prompt en locks ja; 5.73B-pixels blijven fout |
| ORIGINAL_LOGO_COMPOSITING_VERIFIED | montagepad ja; lokale v5-reparatie deels |
| SILENT_SCENE_BEHAVIOR_VERIFIED | prompt en QC-regel ja; 5.73B v2 blijft fout |
| LIPSYNC_MEASUREMENT_STATUS | unmeasured |
| REAL_MEDIA_QC_VERIFIED | ja, fixtures v2/v4 geven proven fails, geen automatische pass |
| CUSTOMER_SELF_SERVICE_BLOCKERS_RESOLVED | ja voor opslaan, goedkeuren, download, variantrecord; betaalde variantpixels blijven dicht |
| JOB_RECOVERY_VERIFIED | stale-job hervatting na 90 seconden; persist overschrijft niet meer |
| PRODUCTION_TIME_ANALYZED | ja |
| COMPLETE_PROVIDER_COST_TRACKING | deels: nieuwe calls wel; oude CHEFF-variant onbekend |
| EXISTING_MEDIA_REUSE_PRESERVED | ja |
| CINEMATIC_TRANSFORMATION_READY | plan klaar, film niet gemaakt |
| TESTS_PASSED | 5951/5951 |
| TESTS_FAILED | 0 |
| TOTAL_ADDITIONAL_PROVIDER_COST | $0 |
