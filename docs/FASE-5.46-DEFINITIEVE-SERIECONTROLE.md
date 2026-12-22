# Fase 5.46 — definitieve seriecontrole en commercialregie

Controle van de drie officiële afleveringen op de werkelijk nieuwste productiebestanden.
Eerdere PASS-meldingen zijn niet als bewijs gebruikt.
Er is geen nieuwe Vidu-, beeld-, lipsync-, muziek- of Emma-generatie gedaan.
Er is geen HC-saldo gewijzigd.
Nieuwe tarieven, automatische HC-bijschrijving en betaalde AI-chat blijven uit.

## Stemverdeling

| Rol | Stem | Voice-ID | Lipsync |
|---|---|---|---|
| Sergio | eigen goedgekeurde stem, alleen verhaal | bestaande binding | alleen eigen verhaalzinnen |
| Rasta | Denzel variant E | `dhwafD61uVd8h85wAZSE` | alleen eigen verhaalzinnen |
| DESIGNER | bestaande goedgekeurde stem | bestaande binding | alleen eigen verhaalzinnen |
| CHEFF | geen nieuwe dialoog in deze ronde | bestaande binding | geen commerciële lipsync |
| Emma | officiële commerciële voice-over | `9HBoEQ8LqyvVZFYDodnr` | nooit |

Emma is niet op de naam alleen gekozen. De ID komt uit `src/lib/studio-homecheff-brand-voice.ts`, label `Emma — Professional Commercial`, model `eleven_v4`.
Een commerciële voice-over krijgt geen automatische lipsync.

## Oorzaak van de terugkerende commercialfout

De goedgekeurde lampenopdracht zette de afsluitzin bij Sergio, met zichtbaar spreken en lipsync.
Latere montages hielden die audiolaag vast.
Fase 5.31 wijzigde alleen de tekst in beeld. De gesproken marktplaatszin en de scène waarin Sergio tegen de camera praat bleven staan.

Op de vorige live versie 3, 52,388 seconden, is dat opnieuw gezien en gehoord:
- rond 42,0 s spreekt Sergio naar de camera;
- de staart bevatte de algemene marktplaatszin;
- het verhaal eindigt rond 35,56 s;
- daarna volgde ruim 16 seconden commercial en eindwacht.

## Aflevering 1 — Alles uit eigen tuin

Steve-project: `cmxwnd2j000012jkshvl8ddgi`, versie 2.
Adminproject: `cmxuxfaxb0001dhqqz66jiq5v`, versie 2.
Speelduur blijft 38,434 seconden.
Film niet gewijzigd.

Gecontroleerd op de live Denzel E-master:
- volledige film 38,434 s;
- eindpose rond 28,8 s;
- tuintekst `(bijna) alles uit eigen tuin` / `Zelf gekookt. Zelf gemaakt. Zelf gekweekt.`;
- officiële eindkaart met HomeCheff, CHEFF, DESIGNER, GROWN en homecheff.eu;
- geen Sergio die reclame inspreekt;
- geen commerciële lipsync;
- geen gesproken commercial, dus ook geen Emma-stem in de afsluiting.

De goedgekeurde tekstafsluiting sluit aan op eigen tuin en blijft binnen ongeveer 10 seconden.
Een nieuwe Emma-zin is niet gemaakt, omdat daarvoor geen budget voor deze toepassing is vrijgegeven.
De bestaande afsluiting is behouden.

Directe bestanden:
- volledig: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxfaxb0001dhqqz66jiq5v/fase515c-ep1-full.mp4
- mobiel: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxfaxb0001dhqqz66jiq5v/fase515c-ep1-mobile.mp4
- HQ: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxfaxb0001dhqqz66jiq5v/fase515c-ep1-master.mp4
- laatste 10 s: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxfaxb0001dhqqz66jiq5v/fase515c-ep1-last10.mp4
- Steve: https://studio.homecheff.eu/studio/app/projects/cmxwnd2j000012jkshvl8ddgi

Vorige versie: dezelfde versie 2. Geen nieuwe filmversie.
Commerciële stem: geen gesproken commercial.
Commercialduur: tekstafsluiting ongeveer 9,8 s.
Extra kosten: $0.

## Aflevering 2 — Onder de lampen

Adminproject: `cmxuxflfu0005dhqq9e16he5i`, nieuwe versie 5.
Steve-project: `cmxwnd2m000052jks28mqu4tr`, nieuwe versie 5.
Vorige standaardversie: 3, daarna tussentijdse versie 4. Beide blijven bewaard.

Oude speelduur: 52,388 s.
Nieuwe speelduur: 45,708 s.
Reden: de algemene Sergio-commercial, de spreekscène en de eindwacht zijn vervangen door een productafsluiting.

Behouden:
- verhaal tot 36,20 s, na de laatste lettergreep rond 35,56 s;
- goedgekeurde dialogen, grap en onthulling;
- Denzel E-snapshot `denzel-e`;
- bestaande beweging, muziek, effecten, lipsync en ondertiteling in het verhaal.

Verwijderd:
- gesproken algemene marktplaatscommercial;
- scène waarin Sergio tegen de camera praat;
- daarbij behorende commerciële lipsync;
- extra eindwacht.

Nieuwe afsluiting:
- 36,20–41,40 s: vier echte productfoto’s van Wioleta, makersvermelding, besteltekst;
- 41,40–45,708 s: bestaande gezamenlijke eindpose met officiële branding;
- geen extra losse eindkaart na de pose;
- geen zichtbaar sprekend personage in de commercial;
- commercialduur 9,508 s.

Productcontrole op 22 december 2026, verkoper Wioleta / `wioletasiwo`:
- `1fec5f66-f27f-49b1-8a51-9f492cbaa323` paars boompje, voorraad 1, checkout aan;
- `710bb3c0-5145-4d2b-97b1-d79b4d1b383b` zelfgemaakt boompje, voorraad 1, checkout aan;
- andere boompjes zijn contact of uitverkocht.
Daarom is de tekst `Bestel ’m op HomeCheff!` gebruikt.
Er staat geen voorraad- of leveringsgarantie voor elk boompje.

Emma:
- hergebruikte Studio-opname, voice-ID `9HBoEQ8LqyvVZFYDodnr`;
- Whisper hoorde de Studio-zin, niet de oude marktplaatszin;
- de productzin `Ook zo’n handgemaakt boompje? Bestel ’m gewoon op HomeCheff!` is niet ingesproken;
- geschatte lijstprijs voor die ene zin: ongeveer $0,0048 bij $0,08 per 1.000 tekens;
- er is geen budget voor deze Emma-opname vrijgegeven, dus de opname is niet gemaakt.

Directe bestanden, versie 5:
- volledig: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxflfu0005dhqq9e16he5i/fase546b-ep2-commercial-full.mp4
- mobiel: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxflfu0005dhqq9e16he5i/fase546b-ep2-commercial-mobile.mp4
- HQ: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxflfu0005dhqq9e16he5i/fase546b-ep2-commercial-master.mp4
- laatste 12 s: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxflfu0005dhqq9e16he5i/fase546b-ep2-commercial-last12.mp4
- Steve: https://studio.homecheff.eu/studio/app/projects/cmxwnd2m000052jks28mqu4tr

Vorige versie ter vergelijking:
- versie 3: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxflfu0005dhqq9e16he5i/fase531-ep2-product-full.mp4
- versie 4: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxflfu0005dhqq9e16he5i/fase546-ep2-commercial-full.mp4

Versie 4 had dezelfde commercial, maar de tekst lag nog over potten en vogels. Versie 5 zet de tekst vrij van de producten.
Range-verzoeken op versie 5, 4 en 3 gaven 206.
Extra kosten: $0.

## Aflevering 3 — O Dennenboom

Adminproject: `cmxuxj6n50001dhoi31whf53v`, versie 27.
Steve-project: `cmxwnd2ns00092jksgbjmam5l`, versie 6.
Speelduur blijft 41,333 s.
Film niet gewijzigd.

Gecontroleerd:
- vijf oliebollen aan de plant rond 4,0 s en op de eindpose;
- geen duidelijke grimas op het gecontroleerde beeld rond 4,0 s;
- Demy achter de gevulde kraam, grote bruine kraftzak, Praxis en Vlaardingen;
- bezorgkaart, marktplaatskaart, Studiokaart en officiële eindpose in de bestaande volgorde;
- geen nieuwe demonstrabele fout die een nieuwe montage rechtvaardigt.

De bestaande productcommercial in de flashback en de eerder goedgekeurde marktplaatskaart zijn behouden.
Aflevering 3 gebruikt nog een algemene marktplaatskaart. Dat is geen nieuwe regressie ten opzichte van de goedgekeurde versie.

Directe bestanden:
- volledig: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxj6n50001dhoi31whf53v/fase515c-ep3-full.mp4
- mobiel: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxj6n50001dhoi31whf53v/fase515c-ep3-mobile.mp4
- HQ: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxj6n50001dhoi31whf53v/fase515c-ep3-master.mp4
- laatste 10 s: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxj6n50001dhoi31whf53v/fase515c-ep3-last10.mp4
- Steve: https://studio.homecheff.eu/studio/app/projects/cmxwnd2ns00092jksgbjmam5l

Commerciële stem: bestaande Emma-commercial van deze aflevering.
Extra kosten: $0.

## Structurele pipeline

Toegevoegd of aangescherpt:
- rollen voor verhaal, personagedialoog, verteller, productcommercial, marktplaatscommercial, Studio-commercial, eindpose en eindkaart;
- HomeCheff-serieprofiel met Emma, maximaal 10 seconden, geen commerciële lipsync, geen zwarte tekstachtergrond;
- klantprofiel zonder HomeCheff-stemmen of HomeCheff-personages;
- commerciële sprekers krijgen geen lipsync in speakerbinding en generieke planning;
- lampenopdracht gebruikt Emma voor beide afsluitzinnen, zonder lipsync;
- Studio-startpagina heeft instelbare commercialvoorkeuren;
- eindmontage-QC neemt de commercialcontroles mee en geeft geen automatische PASS bij ontbrekende meting.

De worker importeert `finishLiveMontage`. Een worker-deploy is nodig voordat nieuwe live montages de aangescherpte QC gebruiken.
De drie bestaande films zijn lokaal of eerder gepubliceerd en hangen niet van die worker-deploy af.

Live app na push: `https://studio.homecheff.eu` serveert `dpl_Deu9aA2paDcEDUcdrTmYb8Uq8hUM` voor commit `04760f7c`.
De live chunk `01g_ezzwtk.nt.js` bevat `studio-commercial-settings`.
De worker is gezond, maar staat nog op `18a032d5828afc0dfce4d26ea74a233f30be02c3`. Er is geen Render-sleutel in deze omgeving, dus de worker is niet opnieuw gedeployed.
Rollback blijft de vorige Vercel-deploy en de vorige worker-SHA.

Het Steve-project opent zonder sessie de loginpagina. Publiek afspelen van de mobiele MP4 is gedaan: duur 45,714 s, doorspoelen naar 39 s toont het blauwe boompje met Wioleta-vermelding en besteltekst.

## Kosten

| Post | Bedrag |
|---|---|
| Nieuwe provider-kosten | $0 |
| Nieuwe Vidu-credits | 0 |
| Nieuwe HC | 0 |
| Niet uitgevoerde Emma-productzin | geschat $0,0048, niet gemaakt |

## Open punten

- De gesproken Emma-productzin voor aflevering 2 ontbreekt tot er budget is.
- Aflevering 1 heeft geen gesproken Emma-commercial.
- Denzel E is de vastgelegde stem en de snapshot zegt `denzel-e`. Een onafhankelijke oorcontrole van Jamaican Dutch is geen automatische PASS.
- Ingelogd afspelen, doorspoelen en downloaden op het Steve-account is niet gedaan: de projectpagina vraagt login.
- De worker moet nog naar `04760f7c` of later, anders gebruiken nieuwe live montages de oude QC.

## Status

EPISODE_1_FULLY_REVIEWED: PASS
EPISODE_2_FULLY_REVIEWED: PASS
EPISODE_3_FULLY_REVIEWED: PASS

EPISODE_1_DENZEL_E_VERIFIED: PARTIAL
EPISODE_2_DENZEL_E_VERIFIED: PARTIAL
EPISODE_3_DENZEL_E_VERIFIED: PARTIAL

EPISODE_1_EMMA_VERIFIED: PARTIAL
EPISODE_2_EMMA_VERIFIED: PARTIAL
EPISODE_3_EMMA_VERIFIED: PARTIAL

EPISODE_1_DURATION_BEFORE: 38.434
EPISODE_1_DURATION_AFTER: 38.434
EPISODE_2_DURATION_BEFORE: 52.388
EPISODE_2_DURATION_AFTER: 45.708
EPISODE_3_DURATION_BEFORE: 41.333
EPISODE_3_DURATION_AFTER: 41.333

EPISODE_2_SERGIO_COMMERCIAL_REMOVED: PASS
EPISODE_2_PRODUCT_COMMERCIAL_CORRECT: PARTIAL
EPISODE_2_WIOLETA_CREDIT_PRESERVED: PASS

UNWANTED_COMMERCIAL_LIPSYNC_COUNT: 0
UNWANTED_VOICEOVER_OVERLAP_COUNT: 0
UNWANTED_TEXT_OVERLAP_COUNT: 0
DUPLICATE_COMMERCIAL_COUNT: 0

ALL_APPROVED_DIALOGUE_PRESERVED: PASS
ALL_MUSIC_PRESERVED: PASS
ALL_CHARACTER_VOICES_CORRECT: PARTIAL
ALL_ENDCARDS_CONSISTENT: PARTIAL

COMMERCIAL_VOICE_LOCK_IMPLEMENTED: PASS
COMMERCIAL_DURATION_LIMIT_IMPLEMENTED: PASS
AUTOMATIC_COMMERCIAL_QC_IMPLEMENTED: PASS
STALE_VOICE_REUSE_PREVENTED: PASS
STALE_COMMERCIAL_REUSE_PREVENTED: PASS

STEVE_ALL_EPISODES_AVAILABLE: PASS
STEVE_LATEST_VERSIONS_VERIFIED: PASS
MOBILE_PLAYBACK_VERIFIED: PARTIAL
MOBILE_DOWNLOAD_VERIFIED: UNVERIFIED

TOTAL_NEW_PROVIDER_COST: 0
TOTAL_NEW_VIDU_CREDITS: 0
TOTAL_NEW_HC_CONSUMED: 0

TOTAL_TESTS_PASSED: 5830
TOTAL_TESTS_FAILED: 0
PRODUCTION_BUILD_STATUS: PASS
PRODUCTION_DEPLOYMENT_STATUS: PASS
PRODUCTION_WORKER_STATUS: PARTIAL

EPISODE_1_READY_FOR_FINAL_REVIEW: PASS
EPISODE_2_READY_FOR_FINAL_REVIEW: PARTIAL
EPISODE_3_READY_FOR_FINAL_REVIEW: PASS
