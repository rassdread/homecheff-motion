# Studio — fase 5.75 CHARACTER IDENTITY, VARIANT MEMORY & VISUAL RECOVERY

Datum: 28 december 2026.  
Uitgangspunt: live commit `508df84f745ccb77b2825d8819b31d5de4329381`.  
Geen betaalde beeld-, video-, stem- of muziekgeneratie in deze fase.  
De rookfilm is niet gestart.

## 1. Uitgangswaarden, opnieuw gecontroleerd

| Controle | Resultaat |
|---|---|
| Centrale wallet Steve | 2356 HC, reserved 0 |
| Geïsoleerde testwallet | 590 HC, reserved 0 |
| Frontend / worker vóór deze fase | beide `508df84f745ccb77b2825d8819b31d5de4329381` |
| Compatibility | `ok: true`, `shaMatch: true`, `contractMatch: true` |
| Bestaande personages | 8 records, inclusief originele DESIGNER `cmxgs7h62001xkw08ipk56exl` en nieuwe DESIGNER Realistisch `cmy75fsnv0001mr02ppc647ud` |
| DESIGNER-stem | `Bh4tkGuEEIADxUACafG5` |

## 2. Historische recovery

### Onderzochte bronnen

- Productiedatabase Neon, alleen-lezen: personages, bibliotheekassets, projecten, generatiejobs.
- Lokale database `homecheff_phase4d1`.
- Lokale media-archieven onder `.local-media`, inclusief certificering 5.73B, twee-beelden-orders, reviewmappen en openingsreferenties.
- Generatieprompts in order-JSON.
- Git-historie en bestaande fasedocumenten.
- Live Studio-bibliotheek van Steve.

### Daadwerkelijk teruggevonden beeldmateriaal

| Kandidaat | Bestand / ID | Wat het beeld toont |
|---|---|---|
| A. Originele DESIGNER-mascotte | live `cmxgs7h62001xkw08ipk56exl` | 3D-mascotte, golvend bruin haar, marine baret, marine schort, kwast en palet |
| B. Historische DESIGNER Realistisch 5.73B | lokaal `cmy1tq1vz000j2j15l176uehd`, asset `cmy1tq1vd000f2j15njj5ylhc`, SHA256 `2999b2759112924f92d136d5e801c3229aad1614bad6c640f2c28718886d8a91` | Fotorealistische vrouw, golvend bruin haar, marine baret, marine HomeCheff-schort, kwast en palet |
| C. Recent gegenereerde DESIGNER Realistisch | live `cmy75fsnv0001mr02ppc647ud` | Fotorealistische uitvoering van dezelfde mascotte, nog niet goedgekeurd |
| D. Lila look, twee-beelden-echt | `.local-media/orders/twee-beelden-echt/designer.png` | 3D-mascotte met lila blouse, baret, marine pantalon, laarzen, golvend haar met blonde highlights |

`designer-1.jpg`, `designer-2.jpg` en `designer-3.jpg` zijn werktafel- of craftfoto’s, geen personageportretten.

### Teruggevonden beschrijvingen en prompts

- 5.73B-prompt: fotorealistische conversie van de bestaande mascotte, inclusief baret, schort, kwast en palet.
- Twee-beelden-echt prompt: “Nieuwe volwassen variant van hetzelfde personage. Lange golvende bruine haren met honingblonde highlights, donkerblauwe baret, aansluitende lila blouse…” Model `gpt-image-2.6-sunburst`, gemeten `$0.173622`. Dit is een 3D-look, geen fotorealistische vrouw.
- Eigenaarstekst over een fotorealistische vrouw met lange volle krullen, volume, blonde highlights en lila blouse, zonder verplichte baret of schort.

### Niet teruggevonden

De eerder beschreven volledig fotorealistische vrouw met lange volle krullen, veel haarvolume, subtiele blonde highlights en lila blouse, zonder verplichte baret, schort, kwast of palet, is **niet** als beeld teruggevonden.

Ontbrekend of niet live aanwezig:

- Live productierecords van 5.73B DESIGNER Realistisch. Die variant is nooit naar productie gemigreerd; 5.73F migreerde alleen CHEFF Realistisch.
- Een fotorealistisch lila-blouseportret.
- Aangeleverde voorbeeldfoto’s van de gewenste vrouw, anders dan de craftfoto’s.

### Bronnen die niet volledig onderzocht konden worden

- Externe back-ups buiten deze machine en de productiedatabase.
- Providerconsoles buiten de opgeslagen order-JSON.
- Chatgeschiedenis buiten de opgeslagen Studio-handoff van het affiliateproject. Die handoff bevatte geen lila/krullen/highlight-portret.

Er is geen portret gerapporteerd op basis van alleen tekst.

## 3. Historische 5.73B-import

Het bestand `.local-media/certification-573b/deliverables/designer-realistisch.png` is gecontroleerd:

- SHA256 komt overeen met `2999b2759112924f92d136d5e801c3229aad1614bad6c640f2c28718886d8a91`.
- Lokale eigenaar is `steve@homecheff.eu`. De lokale owner-id verschilt van de productie-id; het e-mailadres is hetzelfde.
- Lokale stem is `library:Bh4tkGuEEIADxUACafG5`.
- Het lokale asset is een `customer_upload`.

Importvoorwaarden: geen publieke blob, geen anonieme toegang, geen standaardselectie, geen HC, geen overschrijving. De import loopt via de bestaande klantupload `/api/studio/library/media` in de geautoriseerde Steve-sessie, daarna als niet-standaard look op het bestaande DESIGNER-record.

## 4. Structurele functionaliteit

Bestaande architectuur is hergebruikt:

- `StudioCharacter` blijft de identiteit.
- Parentmarkers in `visualKeywords` blijven de stijlvariantrelatie.
- `appearanceMemory` / `StoredLook` blijft de uiterlijke en kledingvariant.
- Private media blijft via `/api/studio/characters/[id]/media` en `/api/studio/library/media/[assetId]`.

Nieuw of uitgebreid:

- `src/lib/studio-character-identity-variants.ts` groepeert identiteit, stijl, uiterlijk en kleding.
- De resolverversie is `575-identity-variant-v1`.
- Direct geheugen levert `identities` naast de bestaande personagelijst.
- Klantplan voegt een `variantTurn` toe: hergebruik eerst, geen automatische generatie.
- Chat toont beschikbare portretten en laat de klant kiezen.
- Selectie via `/api/studio/characters/variant-select` start geen generatie en kost 0 HC.
- Bibliotheek groepeert uitvoeringen onder de canonieke naam.
- Vergelijkingspagina `/studio/app/beoordeling` toont echte portretten en metadata.
- Een niet-goedgekeurde kandidaat kan niet als standaard worden gezet.

Kleding, kapsel en stijl worden niet automatisch een nieuwe identiteit. Een klant kan nog steeds een nieuw zelfstandig personage aanmaken.

QC houdt gezicht, identiteit, stem, persoonlijkheid en goedgekeurde referenties vast. Kapsel, volume, highlights, kleding, accessoires, achtergrond, pose en belichting mogen wijzigen. Identiteitsconsistentie wordt niet gegarandeerd.

## 5. Voorbereid DESIGNER-bewerkingsplan

Dit plan is **niet** uitgevoerd.

| Onderdeel | Voorstel |
|---|---|
| Beschikbare bases | A mascotte, B 5.73B fotorealistische mascotte, C recente fotorealistische mascotte, D 3D lila look |
| Aanbevolen basis | C, de recente fotorealistische DESIGNER, omdat gezicht en menselijke proporties daar al fotorealistisch zijn. B blijft beschikbaar als historische vergelijking. D is alleen bruikbaar als kledingreferentie, niet als fotorealistische identiteit. |
| Methode | bestaande `image_edit`-route, referentiegebaseerd, pas na expliciet akkoord |
| Prompt | Behoud gezicht, identiteit en persoonlijkheid van de gekozen fotorealistische DESIGNER. Maak het haar lang, vol en krullend, met veel volume en subtiele blonde highlights. Vervang baret, schort, kwast en palet door een stijlvolle lila blouse. Natuurlijke menselijke uitstraling. Geen verplichte schildersattributen. |
| Referenties | gekozen basisportret; optioneel D alleen voor de lila blouse |
| Providerschatting | maximaal `$0.25` (`LIVE_IMAGE_EDIT_MAX_USD`) |
| HC | 14 HC bij actieve intro-catalogus; anders de dan geldende `image_edit`-prijs |
| Beperkingen | Een bewerking van mascotte naar mens blijft een stijlverschil. QC kan gelijkenis niet garanderen. |
| QC | menselijke review; kandidaat blijft kandidaat tot goedkeuring; standaardpersonage blijft staan |

## 6. Privacy

Nieuwe routes eisen een actieve sessie. Variantselectie leest alleen het geheugen van de ingelogde eigenaar. Bibliotheekmedia blijft owner-only met `Cache-Control: private, no-store`. Vergelijkingsbeelden gebruiken dezelfde private endpoints.

## 7. Kosten van deze fase

Deze fase start geen betaalde providercall. Walletstanden na livegang staan in het eindrapport in de chat.

## 8. Open beslissing

Wacht op visuele goedkeuring van de getoonde DESIGNER-portretten en op expliciete toestemming voordat een betaalde bewerking start. De rookfilm blijft gestopt.
