# Studio — werkelijke kostprijzen

Datum: 22 december 2026.  
Valuta: ECB-referentie 21 december 2026, 1 EUR = 1,0707 USD.  
Status: analyse. Geen nieuwe tarieven geactiveerd.

De drie HomeCheff-afleveringen zijn een eerste praktijkbenchmark. Ze zijn geen statistisch bewezen gemiddelde voor toekomstige klanten.

## Wat de productiedatabase wel en niet meet

`ProviderCostEvent` bevat 741 rijen.

| Productie | Kosten-events | Bedrag | Soort |
|---|---|---|---|
| Aflevering 1 – Alles uit eigen tuin | 0 | onbekend | geen ledgerkoppeling |
| Aflevering 2 – Onder de lampen | 0 | onbekend | geen ledgerkoppeling |
| Aflevering 3 – O DENNENBOOM adminproject | 95 | $8,3883 geschat | alle rijen `isEstimated: true` |
| waarvan nog `running` | 25 Vidu-renders | $3,95 | niet als afgeronde kost behandelen |
| waarvan `completed` | 70 | $4,4383 | geschat, niet providerfactuur |

Aflevering 1 en 2: **ACTUAL_EPISODE_1_COST = onbekend**, **ACTUAL_EPISODE_2_COST = onbekend**.  
Aflevering 3: **ACTUAL_EPISODE_3_COST = onbekend als werkelijke providerkost**. Het enige gemeten ledgerbedrag is $8,3883 geschat, inclusief $3,95 nog `running`. Zonder die openstaande rijen resteert $4,4383 geschat.

Er is geen `AVERAGE_NORMAL_PRODUCTION_COST` berekend. Drie films zonder complete werkelijke meting zijn daarvoor te dun.

## Uitsplitsing aflevering 3, geschat

| Provider / handeling | Aantal | USD | Status |
|---|---|---|---|
| Vidu-render completed | 28 | 3,765 | geschat |
| Vidu-render running | 25 | 3,950 | geschat, niet afgerond |
| OpenAI-scènebeeld | 15 | 0,600 | geschat |
| ElevenLabs TTS | 4 | 0,0098 | geschat |
| Interne vision | 14 | 0,0252 | geschat |
| Interne merge | 6 | 0,0023 | geschat |
| Video-export | 3 | 0,036 | geschat |

Niet dubbel tellen: Vidu-credits en Vidu-dollars zijn dezelfde productiekost, geen twee posten.

## Overige ledger, niet aan de drie films gekoppeld

576 events zonder `projectId`, samen $10,6495, waarvan 566 geschat. Daaronder 243 karakteranalyses ($2,916), 214 vision ($2,670) en 98 scènebeelden ($4,760). Die posten kunnen bij eerdere experimenten horen. Ze zijn niet aan aflevering 1 of 2 toegerekend.

Andere projecten met events: onder meer Nederlandse comedy, 50 geschatte events, $4,9707.

## Kostensoorten

1. Werkelijke providerkosten: alleen niet-geschatte rijen. In de huidige ledger zijn dat 10 rijen zonder project plus enkele oudere projecten. Niet de drie films.
2. Geschatte providerkosten: het grootste deel van de ledger, inclusief aflevering 3.
3. Ontwikkel- en experimenteerkosten: niet gescheiden in de ledger. Onbekend.
4. Normale productiekosten: onbekend zonder complete werkelijke meting.
5. Herstelkosten: fase 5.15 noemde 1 extra lipsyncshot. Dat is een eerdere steekproef, geen nieuwe meting in deze ronde.
6. Technische fouten: niet apart gelabeld in `ProviderCostEvent`.
7. Creatieve eigenaarswijzigingen: niet apart gelabeld.
8. Hergebruikte assets: lokale montage, outro en follow-CTA van 5.48–5.52 voegden geen nieuwe providerkost toe in deze ronde. Er is geen nieuwe render gedaan.

## Eenheidskosten uit bestaande observatie, niet opnieuw gemeten

Bron: `studio-production-pricing-observed.ts` en `studio-commercial-quote.ts`. Dit zijn observaties of cataloguswaarden, geen nieuwe facturen.

| Handeling | Waarde | Status |
|---|---|---|
| Afbeelding genereren | $0,04 | catalogus/observatie |
| Afbeelding wijzigen | onbekend als apart live tarief | `image_edit` heeft geen klantprijs |
| Productfoto / achtergrond / outfit / consistentie | onbekend als aparte ledgerklasse | niet splitsbaar uit huidige events |
| Animatie per scène | $0,15 | observatie 1080p uploadpad |
| Lipsync per shot | $0,10 | eerdere 5.15-telling |
| Voice-over per teken | $0,08 / 1000 | catalogus in quotemodule |
| Muziekgeneratie | $0,105 in quote; 1 ledgerrij $0,08 | geschat |
| AI-chat per bericht | onbekend voor live betaalde chat | betaalde chat staat uit |
| Beeldanalyse | $0,015 vision-observatie | deels geschat in ledger |
| Videoanalyse | onbekend als aparte werkelijke meting | |
| Ondertiteling / transcriptie | STT $0,22 per minuut observatie | 3 STT-events, $0,06 geschat |
| Lokale rendering | intern, klein | export $0,02 observatie |
| Cloud-rendering | Vidu | zie boven |
| Opslag | $0,001 per productie observatie | geen nieuwe factuur |
| Dataverkeer | onbekend | |
| Betaaltransacties | 1,5% + €0,25 schatting in quotemodule | geen Stripe-factuurexport in deze ronde |
| Licenties | onbekend | |

Inbegrepen providerquota zijn niet als kostprijs nul behandeld. Er is in deze ronde geen nieuwe quotafactuur opgehaald. Ontbrekende quota blijven onbekend.

## HC-waarde per verkooproute

Btw 21%. Pakketprijzen uit de catalogus. Stripe-pack 250 HC / €4,99 is live gecontroleerd. Overige pack-IDs zijn in deze ronde niet allemaal opnieuw uitgelezen na een time-out.

| Route | Bruto | HC | € per HC bruto | € per HC excl. btw |
|---|---|---|---|---|
| Pakket 250 | €4,99 | 250 | 0,01996 | 0,01650 |
| Pakket 500 | €9,99 | 500 | 0,01998 | 0,01651 |
| Pakket 1000 | €19,99 | 1000 | 0,01999 | 0,01652 |
| Pakket 2500 | €49,99 | 2500 | 0,02000 | 0,01653 |
| Creator catalogus, als 900 HC geleverd zou worden | €15 | 900 | 0,01667 | 0,01377 |
| Pro catalogus, als 1800 HC geleverd zou worden | €29 | 1800 | 0,01611 | 0,01331 |
| Studio catalogus, als 5000 HC geleverd zou worden | €79 | 5000 | 0,01580 | 0,01306 |

Maandelijkse HC wordt nu niet geleverd. De goedkoopste werkelijk leverbare HC is dus het pakket, niet het abonnement.

Jaarabonnementen: catalogus 10× maandprijs. Live Stripe-jaarprijzen zijn de oude lijst, niet de catalogus.

Promotionele credits: geen nieuwe promo geactiveerd. Affiliatie: geen nieuw percentage vastgesteld in deze ronde.

## Voorgestelde presetprijzen

70 presets geprijsd in `docs/STUDIO-PRESET-PRIJSVOORSTEL.csv`. Alle rijen `active=false`.

- realistische providerkost mediaan $1,281
- advies-HC mediaan 261
- geen preset is verliesgevend op de Studio-catalogus-HC in deze rekenregel
- `business-series-guest` blijft 0 omdat die preset niet publiek actief is

Deze HC-bedragen gebruiken de bestaande 65%-regel en een conservatieve FX van 0,92 in de quotemodule. Ze zijn een voorstel, geen live tarief.

## Scenario’s

Zonder complete werkelijke filmkosten zijn regeneratiescenario’s alleen op de quotemodule toegepast:

- geen regeneratie: `baseUsd`
- realistisch beeldherstel: 14 extra op 16 gebruikte platen uit één HomeCheff-steekproef
- 10 / 25 / 50 procent herstel: niet als nieuwe meting ingevuld
- volledige extra poging: conservatieve kolom in de CSV
- meerdere herstelpogingen: alleen binnen een later goed te keuren maximum

## Besluit

Nieuwe commerciële tarieven blijven uit. Eerst werkelijke episodekosten, Stripe-catalogusgelijkheid en maandelijkse HC-levering vaststellen.
