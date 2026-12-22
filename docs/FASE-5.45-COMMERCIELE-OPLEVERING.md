# Fase 5.45 — commerciële oplevering

Dit is het overdrachts- en managementrapport voor fase 5.31 tot en met 5.45.
Drie eigen afleveringen zijn een voorlopige steekproef, geen marktprijs.
Nieuwe tarieven, automatische HC-bijschrijving en betaalde AI-chat zijn niet geactiveerd.
Er is geen nieuwe betaalde beeld-, animatie-, lipsync-, stem-, muziek- of chatgeneratie gedaan.
Er is geen HC-saldo gewijzigd en er is geen Stripe-betaling gedaan.

## 1. Werkelijke kosten per geproduceerde aflevering

Gemeten in de fase 5.15-lipsyncadministratie, 11 taken van 20 Vidu-credits, `$0,10` per taak, samen `$1,10`.
De creditwaarde `$0,005` komt overeen met de bestaande gemeten Vidu-waarde in de code.
Dit is alleen de Denzel-update. Oudere productiekosten staan hier niet nog een keer bij opgeteld.

| Aflevering | Gebruikte lipsync | Extra lipsync | Gemeten lipsync |
|---|---|---|---|
| Alles uit eigen tuin | 4 | 0 | $0,40 |
| Onder de lampen | 4 | 1 (`ep2-count-prior`) | $0,50 |
| O Dennenboom | 2 | 0 in deze administratie | $0,20 |

Spraak van de hele Denzel-ronde is conservatief `$0,07536` op het teksttarief en `$0,030` volgens de providerheader.
Die bedragen zijn niet per aflevering gefactureerd en worden daarom niet als gemeten afleveringskosten verdeeld.
De Denzel-update van alle drie de films zit niet volledig in aflevering 3.

Een volledige historische factuur per aflevering is niet opnieuw opgebouwd.
Eerdere posten uit fase 5.22, waaronder een band rond `$10,40` voor een productie als O Dennenboom, blijven een bandbreedte.
Overlap tussen faserapporten is niet hard uitgesloten. Die band is geen factuur.

## 2. Verwachte kosten van een volgende aflevering

Als beeld, stem en muziek worden hergebruikt, blijft een vergelijkbare stemupdate in de buurt van vier lipsyncs: `$0,40`, plus een kleine spraakpost op `$0,08` per 1.000 tekens.
Zonder de extra Onder de lampen-poging is het gemiddelde van de drie gebruikte lipsync-bundels `$0,333`.
Een nieuwe aflevering met nieuwe platen en animatie is een andere orde. Die blijft de onbevestigde historische band, niet dit lipsync-gemiddelde.

## 3. Gemiddelde kosten per productieonderdeel

Voor de gemeten Denzel-ronde:

- Lipsync: `$0,10` per geslaagde taak.
- Spraak: header `$0,030` voor de ronde, teksttarief `$0,07536`.
- Lokale montage, toonhoogte en eindkaart: `$0` provider.

Andere onderdelen, zoals intake, storyboard, opslag en dataverkeer, zijn in deze ronde niet als aparte providerfactuur gemeten.
De rekenwaarden in de presetexport gebruiken bestaande waarnemingen: afbeelding `$0,04`, korte animatiescène `$0,15`, visuele controle `$0,015`, export `$0,02`.
Dat zijn geen nieuwe facturen.

## 4. Regeneratie

Beelden, één eerdere steekproef: 30 aanvragen, 16 gebruikte platen, 14 extra.

- 14 van 30 aanvragen is 46,7% van alle aanvragen.
- 14 extra op 16 platen is 87,5% extra productie.
- Die twee percentages zijn niet door elkaar gebruikt.

Deze ronde heeft de 14 afzonderlijke afwijzingen niet opnieuw bij de provider opgevraagd.
De oorzaken zijn daarom niet als een volledige telling per categorie gerapporteerd.
In de latere filmrondes zijn wel deze soorten fouten gezien: verkeerde identiteit, verkeerde objecten, verkeerde locatie, lipsync op een al open mond, overlappende tekst en een gewijzigde creatieve wens.
Dat is geen optelsom die tot 14 komt.

Lipsync in de Denzel-administratie: 1 extra op 10 gebruikte shots, dus 10% extra op de geslaagde shots, of 1 van 11 aanvragen.
Animatie heeft in deze ronde geen nieuwe telling. Het realistische presetscenario gebruikt daar de bestaande buffer van 8%, niet een gemeten faalpercentage.

De drie scenario's in de prijsengine zijn optimistisch, realistisch en conservatief.
Het realistische scenario telt beeld-, animatie- en lipsync-extra één keer, elk op de eigen post.

## 5 tot en met 7. Presets, verkoopprijs en marge

Er zijn 70 presets: 67 motionpresets en 3 bedrijfskaarten.
Iedere preset staat in `docs/FASE-5.34-PRESET-PRIJZEN.csv`.
De adviesprijzen zijn niet geactiveerd.

De motionpresets volgen het bestaande sceneplan: vijf scènes van vier seconden, niet één korte clip.
Een fotomontage zonder animatie blijft goedkoop. Productreclame en bedrijfslocatie komen uit op `$0,036` en 23 HC.
Een doelpuntviering komt uit op `$1,301` en 265 HC.
Een sprekende preset met één lipsync, zoals de podcastclip, komt uit op `$1,397` en 283 HC.
De indicatieve winkelprijs daarbij ligt rond €5 tot €6 inclusief btw.
De marge op het pakket van 1.000 HC voor €19,99 ligt na de formule rond 67%.
Geen preset is verlieslatend op de gepubliceerde Studio-catalogus van 5.000 HC wanneer die adviesprijs wordt aangehouden.
Die conclusie geldt alleen voor dit voorstel, niet voor een oude lagere actieprijs.

## 8 en 9. Abonnementen

De publieke catalogus en de nieuwe serverzichtbare prijzenblok zijn:

| Plan | Maand | Jaar | Catalogus-HC | Opslag |
|---|---|---|---|---|
| Gratis | €0 | — | 0 | 1 GB |
| Creator | €15 | €150 | 900 | 5 GB |
| Pro | €29 | €290 | 1.800 | 25 GB |
| Studio | €79 | €790 | 5.000 | 100 GB |

`STUDIO_PLANS` houdt `monthlyCredits` op 0.
De oude Stripe-lijstprijzen €7,99, €24,99 en €79,99 blijven de historische lijst en zijn niet de getoonde consumentenprijs.
Een automatische maandelijkse of jaarlijkse HC-bijschrijving is daarom niet bevestigd.
Bij 100% gebruik van de gepubliceerde catalogus is de opbrengst exclusief btw ongeveer €0,0138, €0,0133 en €0,0131 per HC.
Bij 25%, 50% of 75% gebruik blijft de abonnementsomzet gelijk en daalt de variabele kost, dus stijgt de marge.
Het risico zit bij volledig gebruik en bij opgespaarde credits die in één periode worden besteed: de opbrengst per HC blijft de lage abonnementswaarde, terwijl de providerkost gewoon doorloopt.
Losse pakketten liggen hoger, rond €0,0165 exclusief btw per HC bij 1.000 HC voor €19,99.
De kleinste pakketprijs is niet als enige rekenwaarde gebruikt.

Voorstel A. De europrijzen blijven staan en de grants blijven uit tot de configuratie klopt.
Voorstel B. De europrijzen blijven staan en de gepubliceerde HC-aantallen worden pas bijgeschreven na een gecontroleerde grant.
Voorstel C. Prijzen en hoeveelheden allebei opnieuw zetten.

Voorkeur: B. Niet uitvoeren zonder akkoord. De pagina belooft nu hoeveelheden die de server niet automatisch bijschrijft. Dat verschil moet dicht voordat het een leveringsbelofte wordt.

## 10. Gratis functies

Tekst, ondertiteling, lettertype, logo, eigen beeld, eigen muziek, vrijgegeven bibliotheekmuziek, volume, ducking, volgorde, standaardovergangen, lokale foto-effecten, download, heropenen, concept en hergebruik starten geen nieuwe providergeneratie.
Een nieuwe AI-afbeelding, animatie, stem, lipsync, AI-muziek, betaalde transcriptie, betaalde analyse of betaalde reparatie blijft een aparte prijs.
Opslagquota blijven de rem tegen onbeperkt renderen. Een aparte exportteller per dag is niet nieuw gebouwd.

## 11. AI-chat

De Basisassistent is de gratis laag en start geen betaalde productie.
De intelligente assistent blijft uit tot een apart chatbudget.
Het voorstel, niet actief: Creator 20, Pro 80 en Studio 200 gesprekken per maand.
Een vrijblijvend gesprek zet geen productie klaar.

## 12 en 13. Kwaliteitscontrole en herstelbudget

Een onzekere uitkomst wordt `NEEDS_REVIEW`.
Een onzekere controle reserveert geen betaalde herstelpoging.
De klant kan zelf controleren, slim herstellen of uitgebreid controleren.
Het bevestigde HC-maximum kan niet worden overschreden door een tweede reservering bovenop de eerste.
Dit is in de rekenlogica getest. Het is geen nieuwe gemeten detectiescore.
Eerdere automatische detectie was onvoldoende. Er is geen nieuwe betaalde visietest gedaan.
Detectiepercentage, fout-positieven en fout-negatieven blijven daarom onbevestigd.

## 14. Steve

De nieuwe Onder de lampen-versie staat op het productieaccount.

- Adminproject `cmxuxflfu0005dhqq9e16he5i`, versie 3.
- Steveproject `cmxwnd2m000052jks28mqu4tr`, versie 3.
- Volledig bestand: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxflfu0005dhqq9e16he5i/fase531-ep2-product-full.mp4
- Duur 52,388 s. Een Range-verzoek op byte 15.000.000 gaf HTTP 206 op een bestand van 33.727.436 bytes.
- De mediaroute zonder login gaf HTTP 401.
- De vorige Denzel-versie is niet overschreven.
- Aflevering 1 en 3 zijn inhoudelijk niet gewijzigd. Hun bestaande bestanden geven ook HTTP 206 voorbij de eerste megabytes.
- Ingelogd afspelen in de browser als Steve is niet gedaan.

Centrale Growth-HC is niet aangepast.

## 15 en 16. Rechten en privacy

Het product in aflevering 2 is https://homecheff.eu/product/b0cfeaa5-9978-47cf-b7bd-7a4d2ba0d0e9
Titel: Gekleurde boompje in de ring. Aanbieder: Wioleta Kozlik. Prijs: €25.
Het aanbod is actief, maar niet bestelbaar: voorraad 0, status SOLD, checkout uit, betaalwijze contact.
Daarom staat er niet “Bestel ’m”, maar:

Ook zo’n handgemaakt boompje?
Ontdek de boompjes op HomeCheff
homecheff.eu

Wioleta en de Studio-promotie blijven staan. Er is geen zwart tekstvlak. De boompjes blijven in beeld tijdens de producttekst.

Denzel en muziek B blijven juridisch onbevestigd voor doorverkoop aan andere klanten.
De nieuwe film staat nog op een publieke blob, net als de vorige versies. Oude publieke bestanden zijn niet verwijderd.
Algemene voorwaarden noemen het verschil tussen de getoonde catalogus en `monthlyCredits` 0, en markeren dat als juridische review.

## 17. SEO

De prijzenpagina krijgt een serverzichtbaar blok met Creator, Pro, Studio en de HC-pakketten.
`llms.txt` noemt de marktplaats, Studio en Growth apart, en de prijzen zonder de grants als vaststaand te presenteren.
Bestaande gidsen, use-cases en de sitemap zijn niet vervangen door een reeks bijna gelijke landingspagina’s.
Op 22 december 2026 is de live HTML van https://studio.homecheff.eu/pricing opgehaald. Daarin staat het serverblok `public-price-facts` met Creator, 15 en 900. De letterlijke tekst “Loading pricing catalog” staat niet in die HTML. `llms.txt` en `/terms` bevatten de nieuwe zinnen over `monthlyCredits`. `robots.txt` en `sitemap.xml` antwoorden 200. Search Console, Bing en Core Web Vitals zijn in deze ronde niet opnieuw gemeten.

## 18. Livegang

De filmversie is naar de bestaande database en blobopslag geschreven.
De applicatiecode staat op `main` als `b6dd04db65ebefc6c7952aa23a07de158337a259`.
Vercel-productie `dpl_HHwT44kMrP3M94SHEi3Qq8ngjHj8` is Ready en gekoppeld aan https://studio.homecheff.eu.
De worker is niet gewijzigd en is in deze ronde niet opnieuw gezondheidsgecontroleerd.
Het vorige rollbackpunt is `9d32ca0d`.

## 19. Beslissingen voor de eigenaar

1. De voorgestelde presetprijzen activeren, of eerst het sceneplan van vijf scènes terugbrengen naar één clip.
2. De gepubliceerde 900, 1.800 en 5.000 HC daadwerkelijk maandelijks bijschrijven.
3. Betaalde AI-chat en een chatbudget aanzetten.
4. Automatisch betaald herstel aanzetten nadat de detectie op een testset is gemeten.
5. Denzel en muziek B commercieel aan andere klanten aanbieden.
6. Publieke filmblobs vervangen door afgeschermde links.

## 20. Links

- Studio: https://studio.homecheff.eu
- Prijzen: https://studio.homecheff.eu/pricing
- Hoe Studio werkt: https://studio.homecheff.eu/hoe-werkt-studio
- AI-disclosure: https://studio.homecheff.eu/ai-disclosure
- Voorwaarden: https://studio.homecheff.eu/terms
- Privacy: https://studio.homecheff.eu/privacy
- Marktplaats: https://homecheff.eu
- Boompje: https://homecheff.eu/product/b0cfeaa5-9978-47cf-b7bd-7a4d2ba0d0e9
- Growth: https://growth.homecheff.eu
- Steve, Onder de lampen: https://studio.homecheff.eu/studio/app/projects/cmxwnd2m000052jks28mqu4tr

## Eindstatus

TOTAL_PRESETS_FOUND: 70
TOTAL_PRESETS_COST_CALCULATED: 70
TOTAL_PRESETS_PRICE_VERIFIED: PARTIAL
TOTAL_PRESETS_TESTED: PARTIAL
TOTAL_LOSS_MAKING_PRESETS: 0

EPISODE_1_ACTUAL_COST: PARTIAL
EPISODE_2_ACTUAL_COST: PARTIAL
EPISODE_3_ACTUAL_COST: PARTIAL
AVERAGE_RECURRING_EPISODE_COST: PARTIAL

AVERAGE_IMAGE_REGENERATION_RATE: PARTIAL
AVERAGE_ANIMATION_REGENERATION_RATE: UNVERIFIED
AVERAGE_LIPSYNC_REGENERATION_RATE: PARTIAL

PRICING_ENGINE_IMPLEMENTED: PARTIAL
PRICING_CONSISTENCY_VERIFIED: PARTIAL
SUBSCRIPTION_ENTITLEMENTS_VERIFIED: PARTIAL
MONTHLY_HC_GRANT_VERIFIED: FAIL
ANNUAL_HC_GRANT_VERIFIED: FAIL
CENTRAL_WALLET_VERIFIED: PARTIAL

FREE_FEATURES_IMPLEMENTED: PARTIAL
AI_CHAT_IMPLEMENTED: PARTIAL
AI_CHAT_LIVE_ENABLED: FAIL
AI_CHAT_BUDGET_PROTECTED: PARTIAL

AUTOMATIC_QC_IMPLEMENTED: PARTIAL
AUTOMATIC_QC_DETECTION_RATE: UNVERIFIED
AUTOMATIC_QC_FALSE_POSITIVE_RATE: UNVERIFIED
AUTOMATIC_REPAIR_PROTECTED: PARTIAL
CUSTOMER_BUDGET_CAP_VERIFIED: PARTIAL

STEVE_ALL_EPISODES_AVAILABLE: PARTIAL
STEVE_LATEST_VERSIONS_VERIFIED: PARTIAL
EPISODE_2_PRODUCT_CTA_UPDATED: PASS
EPISODE_2_PRODUCT_ORDERABLE_VERIFIED: FAIL

PRIVATE_MEDIA_ACCESS_VERIFIED: PARTIAL
CROSS_CUSTOMER_ACCESS_BLOCKED: PARTIAL
MUSIC_RIGHTS_VERIFIED: FAIL
VOICE_RIGHTS_VERIFIED: FAIL
LEGAL_REVIEW_REQUIRED: PARTIAL

SEO_IMPLEMENTED: PARTIAL
SEO_LIVE_VERIFIED: PARTIAL
AI_DISCOVERABILITY_IMPLEMENTED: PARTIAL
SITEMAP_VERIFIED: PARTIAL
STRUCTURED_DATA_VERIFIED: PARTIAL

TOTAL_TESTS_PASSED: 5822
TOTAL_TESTS_FAILED: 0
PRODUCTION_BUILD_STATUS: PASS
PRODUCTION_DEPLOYMENT_STATUS: PASS
PRODUCTION_WORKER_STATUS: UNVERIFIED
COMMIT_SHA: b6dd04db65ebefc6c7952aa23a07de158337a259
DEPLOYMENT_ID: dpl_HHwT44kMrP3M94SHEi3Qq8ngjHj8

TOTAL_ADDITIONAL_PROVIDER_COST: 0
TOTAL_ACTUAL_HC_CONSUMED: 0

READY_FOR_OWNER_USE: PARTIAL
READY_FOR_FREE_CUSTOMERS: PARTIAL
READY_FOR_SUBSCRIPTIONS: PARTIAL
READY_FOR_PAID_PRODUCTION: PARTIAL
READY_FOR_COMMERCIAL_LAUNCH: FAIL
