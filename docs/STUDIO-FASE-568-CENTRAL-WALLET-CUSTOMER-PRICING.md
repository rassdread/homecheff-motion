# Studio — centrale wallet en klantprijsintegratie

Datum: 24 december 2026.  
Fase: 5.68.  
Status: architectuurcorrecties klaar voor publicatie. Introductieprijzen, abonnementscheckout en commerciële productiestart blijven uit.

## 1. Wat deze fase doet

HomeCheff, Growth en Studio blijven één centrale wallet gebruiken. 1 HC blijft €0,01 nominale waarde.

Studio toont de centrale abonnementsrechten: Creator 900 HC, Pro 1.800 HC, Studio 5.000 HC per maand in de centrale wallet. De lokale Studio-grantvlag blijft uit, zodat deze app geen tweede maandlot mint.

De in 5.67D geteste jaaraffiliatecorrectie gaat mee in de centrale Growth-release. Maand blijft één maandelijkse HC-toekenning. Jaar gebruikt jaar-cash, twaalf maandelijkse HC-toekenningen en één jaarlijkse Stripe-fee. Direct 50% en MAIN10_SUB40 40/10 blijven. Historische uitbetalingen blijven onaangeroerd.

## 2. Eén prijsbron

`src/lib/studio-production-price-catalog.ts` is de server-side prijsbron voor chat, presets, bevestiging en afschrijving.

Zolang `STUDIO_INTRO_PRICING_V567C` uit staat, blijft de live catalogus actief:

| Actie | Live HC |
|---|---:|
| Afbeelding | 12 |
| 5 seconden 720p | 80 |
| Talking avatar | 100 |
| 5 seconden 1080p | nog geen live klantprijs |
| Kale lipsync 5 seconden | nog geen live klantprijs |

Voorbereide introductiereferentie, nog inactief:

| Actie | Intro HC |
|---|---:|
| Afbeelding | 8 |
| 5 seconden 720p | 75 |
| 5 seconden 1080p | 82 |
| Kale lipsync 5 seconden | 20 |
| Talking avatar | 118 |

Alle 70 presets hebben een voorbereide bundelprijs. `business-series-guest` blijft geblokkeerd.

## 3. Chat en goedkeuring

De Studio-chat toont een compacte prijskaart: plan, scènes, duur, resolutie, stijl, beelden, stemmen, lipsync, hergebruik, benodigde HC, saldo en resterend saldo.

Een chatbericht reserveert of verbruikt geen HC. Productie start pas na expliciete bevestiging.

Lokale vervolgopdrachten zoals muziek zachter, ondertiteling, eindkaart en taalversie blijven 0 HC. Presetbundels tellen onderliggende acties niet dubbel. Hergebruik van bestaande masters blijft 0 HC.

Zolang 1080p en kale lipsync geen live klantprijs hebben, blijft het videototaal onbekend. De kaart zegt dat het totaal wacht. Dat is de huidige catalogus, geen nieuw tarief.

## 4. Wat uit blijft

- Introductieprijzen
- Abonnementscheckout
- Betaalde AI-generaties
- Echte betalingen
- Live affiliate-uitbetalingen
- Private media-afronding

Beschermde producties blijven: Alles uit eigen tuin, Onder de lampen, O Dennenboom, inclusief bestaande versies.

## 5. Tests

Studio: lint 0 errors, build geslaagd, 5920/5920 tests.  
Growth: centrale billing 143/143, geïsoleerde wallet/refund 63/63, MAIN10 6/6, build geslaagd.  
Marketplace: affiliate/MAIN10 16/16.

Productie, alleen-lezen: admin 0 HC, Steve 2356 HC. Episodes aanwezig met 8, 11 en 32 versies.
