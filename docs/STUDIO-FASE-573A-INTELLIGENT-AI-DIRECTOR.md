# Studio — intelligente AI-regisseur en klantbeleving

Datum: 24 december 2026.  
Fase: 5.73A.  
Status: chat, voorstelkaarten, geheugen, kosten en goedkeuring aangescherpt. Betaalde AI-chat, introductieprijzen, checkout en betaalde generatie blijven uit.

## 1. Wat deze fase doet

HomeCheff Studio werkt als één productiestudio in dezelfde chat. De klant beschrijft een wens, krijgt alleen vragen waarvan het antwoord nog ontbreekt, ziet voorstelkaarten, een productieplan en HC, en start pas na expliciet akkoord.

Een chatbericht reserveert of verbruikt geen HC. `paidGenerationAllowed` blijft uit tot de klant daarna zelf de productiestart bevestigt.

## 2. Conversatie en kaarten

De Studio-home blijft het lege startscherm. Een nieuwe opdracht, hergebruik, vervolg of stijlwissel opent het voorstelgesprek. Daar staan:

- het chatverloop
- kaarten voor verhaal, stijl, personages, stemmen, storyboard, scènes, duur, beeld, HC, hergebruik, stijlvariant en kwaliteit
- Akkoord, Aanpassen en Afwijzen
- de bestaande tweestapsbevestiging: eerst **Dit voorstel aanhouden**, daarna **Start productie**

Bekende stijl wordt niet opnieuw gevraagd. Een fotorealistische video vanuit een foto vraagt alleen om de foto. Een nieuwe aflevering met genoemde personages hergebruikt die personages en stemmen.

## 3. Geheugen, hergebruik en stijlwissel

`GET /api/studio/director-memory` leest alleen gegevens van de ingelogde klant: personages, stemmen, huisstijl, producties en versietellingen. Private media-URL’s gaan niet mee.

Vervolgopdrachten onderscheiden lokale montage van nieuwe generatie. Muziek zachter, ondertiteling, logo, taalversie en één genoemde scène blijven lokale of begrensde wijzigingen. Bestaande masters blijven 0 HC. Eerdere versies blijven staan.

Een realistische of animatievariant van een personage bewaart identiteit en de oorspronkelijke versie. Cheff, Designer en Rasta blijven beschermde seriepersonages. Er wordt geen nieuwe betaalde variant gemaakt.

## 4. Kosten

De chat gebruikt uitsluitend `src/lib/studio-production-price-catalog.ts`.

Live catalogus, intro uit:

| Actie | Live HC |
|---|---:|
| Afbeelding | 12 |
| 5 seconden 720p | 80 |
| Talking avatar | 100 |
| 5 seconden 1080p | nog geen live klantprijs |
| Kale lipsync 5 seconden | nog geen live klantprijs |

Zolang 1080p en kale lipsync geen live prijs hebben, blijft het videototaal onbekend. Een ontbrekend tarief telt niet als nul en leidt niet tot een verborgen afschrijving.

## 5. Kwaliteit en AI-chatbudget

De regisseur toont kwaliteitsnotities vóór productie. Vastgestelde controles, vermoedens en handmatige controles blijven gescheiden. Herstelvoorstellen noemen HC. Er is geen automatische onbeperkte hergeneratie.

De Basisassistent blijft beschikbaar. Betaalde AI-chat blijft uit zolang `STUDIO_CUSTOMER_LLM=1` en een modelsleutel niet samen live staan. Deze fase gebruikt geïsoleerde tests en lokale fixtures.

## 6. Wat uit blijft

- Introductieprijzen
- Abonnementscheckout
- Betaalde AI-chat
- Betaalde generaties
- Echte betalingen
- Live affiliate-uitbetalingen
- Private media-afronding

Beschermde producties blijven: Alles uit eigen tuin, Onder de lampen, O Dennenboom, inclusief bestaande versies.

## 7. Tests

Studio: lint 0 errors, build geslaagd, 5928/5928 tests.

## 8. Wat live is, wat geïsoleerd is, wat een productieproef vraagt

Live in de Studio-chat, zonder betaalde start:

- natuurlijke opdracht naar voorstel
- gerichte vraag bij ontbrekende foto
- voorstelkaarten en tweestapsbevestiging
- HC-saldo en wachtend totaal bij onbekende 1080p-prijs
- lokale vervolgopdracht muziek zachter

Geïsoleerd getest met Steve-fixture, lokale database en zonder provider:

- fotorealistische video vanuit een foto tot bevestiging
- nieuwe aflevering met Cheff, Designer en Rasta
- productcommercial met huisstijl, stem, logo en ondertiteling
- accountisolatie van director-memory
- mobiele kaartweergave

Nog een echte productieproef nodig:

- uitvoerkwaliteit van beeld, lipsync, stem en montage
- automatische QC op echte frames en audio
- stijlwissel van een niet-beschermd personage na eigenaarsgoedkeuring
- betaalde AI-chat na budget-, limiet- en beveiligingsbewijs
