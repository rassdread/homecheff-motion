# Studio — realistische productieproef, fase 5.73B

Datum: 24 december 2026.  
Fase: 5.73B REAL PRODUCTION & AI DIRECTOR CERTIFICATION.  
Status: geïsoleerde betaalde proef uitgevoerd tot $5. Geen commit in deze ronde.

## 1. Wat deze ronde deed

Steve doorliep de bestaande Studio-klantflow lokaal: idee, voorstel, productie, kijken en downloaden. Daarna één vervolgopdracht in dezelfde chat.

De proef gebruikte de geïsoleerde certificatieomgeving. Er is geen HC van Steve afgeschreven. Het lokale Steve-saldo bleef 0 HC. De centrale Growth-wallet van productie-Steve bleef 2356 HC. Live catalogusprijzen bleven 12 / 80 / 100. 1080p en kale lipsync bleven zonder catalogusprijs. Intro, checkout en betaalde chat bleven uit.

De drie realistische varianten zijn nieuwe personagerecords. CHEFF, DESIGNER en Rasta blijven staan.

## 2. Uitkomst van de klantflow

Project: lokale certificatiecommercial, 15 seconden, 1080×1920. Versie 2 is de eerste eindmontage. Versie 4 is de eindmontage na de vervolgopdracht. Versies 1 en 3 zijn storyboards. Alle vier versies blijven bestaan. Projectstatus: `awaiting_final_approval`.

Eerste eindmontage, gecontroleerd op echte bestanden:

- 15,1 s, 24 fps, 1080×1920, met audio.
- Twee Nederlandse zinnen, ondertitels aanwezig.
- Audio: gemiddeld −23,8 dB, piek −1,5 dB.
- Whisper-1: “Dit komt vers uit eigen tuin. HomeChef brengt het naar jouw keuken.” Scène 1 is letterlijk goed. Scène 2 hoort “HomeChef” in plaats van “HomeCheff”.
- Lipsync: op de gesproken frames beweegt de mond. Een frame-nauwkeurige offsetmeting is niet gedaan.
- Eindkaart van versie 2: op 10,0 s is de mond dicht; op 13,5 s staat de mond open terwijl de scène stil hoorde te zijn; op 14,6 s is de mond weer dicht.
- Kleding wisselt: scène 1 koksmuts en schort, scène 2 zonder muts, eindkaart trui zonder muts.
- Het gegenereerde logo is een koksmuts plus HomeCheff-tekst, niet het officiële beeldmerk. Op de gecontroleerde versie-2-frames is de logotekst volledig zichtbaar.
- Download van versie 2 gaf eerder HTTP 200 en 5.102.499 bytes.

Vervolgopdracht: “Laat CHEFF op de eindkaart de mond dichthouden.”

- Scène 1 op 0,8 s is pixelgelijk tussen versie 2 en 4. De eerste 8 seconden audio zijn byte-gelijk.
- Scène 2 blijft visueel dezelfde shot. De montageframes verschillen licht door hercodering.
- Alleen scène 3 kreeg een nieuwe plaat en nieuwe beweging.
- Op 13,5 s en 14,6 s van versie 4 blijft de mond dicht.
- De nieuwe eindkaart wisselde opnieuw van kleding: koksmuts, schort en stropdas.
- De logotekst valt op de vervolgeindkaart af tot “HomeChe”.
- Download van versie 4 gaf HTTP 200 en 5.033.865 bytes.
- Lokale plaatbestanden gebruiken een vaste padnaam. De oude scène-3-plaat is daardoor op schijf overschreven. De oude montagebestanden bleven wel staan.

## 3. Werkelijke kosten en tijd

Bron kosten: lokale `ProviderCostEvent`-regels plus gemeten variantkosten. Vidu-regels bleven op `running`; de gebruikte bedragen zijn de creditraming, 1 credit = $0,005. Dit is geen factuur. Beeldregels staan op de catalogusraming $0,04.

| Post | USD | Toelichting |
|---|---:|---|
| CHEFF Realistisch | onbekend | Bestand stond al klaar; kosten niet gemeten, niet als 0 rekenen |
| DESIGNER Realistisch | 0,028397 | gemeten |
| Rasta Realistisch | 0,028417 | gemeten |
| Eerste mislukte project | 0,0422 | ledger |
| Certificatieproject tot eerste eindmontage | 1,3399 | ledger tot 18:07 UTC |
| Vervolg eindkaart | 0,3812 | ledger vanaf 18:07 UTC |
| Certificatieproject totaal | 1,7211 | inclusief Vidu-raming |
| **Bekend totaal** | **1,8201** | zonder CHEFF-variant |
| Goedgekeurd maximum | 5,00 | niet overschreden op bekende posten |

Providerverdeling van de projectledger: Vidu $1,50, OpenAI-beeld $0,20, ElevenLabs $0,0053, intern $0,058.

Kosten per bruikbare seconde van de eerste eindmontage: ongeveer $0,121 op het bekende totaal, zonder de onbekende CHEFF-variant. Alleen het certificatieproject tot versie 2 is ongeveer $0,089 per seconde.

Tijd:

- Eerste live start 17:22 UTC tot eerste eindmontage 18:03 UTC: ongeveer 41 minuten, inclusief QC- en montageherstel.
- Beweging en lipsync van de eerste eindmontage: ongeveer 5 minuten.
- Vervolgopdracht 18:07 UTC tot versie 4 18:09:56 UTC: ongeveer 3 minuten.

Klantinteracties: idee, voorstel aanhouden, productie starten, eerste goedkeuring, kijken/downloaden, vervolgzin, opnieuw aanhouden, opnieuw starten, opnieuw goedkeuren, opnieuw downloaden.

Hergebruik bij de vervolgopdracht: scène 1 en 2 bleven de bestaande shots. Dat is 2 van 3 scènes. Van de tien scènebestanden bleven acht de bestaande plaat, stem, beweging of lipsync. Dat is 80%.

## 4. Vlaggen

| Vlag | Stand |
|---|---|
| REALISTIC_CHARACTER_VARIANTS_VERIFIED | ja, aparte records; originelen bewaard |
| REALISTIC_VIDEO_QUALITY_VERIFIED | nee, fotorealistisch maar continuïteit, logo en eerste eindkaartmond falen |
| CUSTOMER_CHAT_TO_RENDER_VERIFIED | ja, met Studio-tekortkomingen |
| REAL_AUDIO_QUALITY_VERIFIED | deels, niveaus gemeten; uitspraak HomeCheff niet bewezen |
| LIPSYNC_QUALITY_VERIFIED | deels, mondbeweging gezien; offset niet gemeten |
| AUTOMATIC_QC_ON_REAL_MEDIA_VERIFIED | bestanden zijn geanalyseerd; Studio claimt geen automatische pass |
| FOLLOW_UP_WITHOUT_UNNECESSARY_REGENERATION_VERIFIED | ja voor scène 1 en 2; scène 3 opnieuw gemaakt |
| MANUAL_TECHNICAL_INTERVENTIONS_REQUIRED | ja |
| ACTUAL_PROVIDER_COST | $1,8201 bekend + onbekende CHEFF-variant |
| ACTUAL_PRODUCTION_TIME | ~41 min eerste eindmontage; ~3 min vervolg |
| CUSTOMER_SELF_SERVICE_PROVEN | deels |
| ORIGINAL_PRODUCTIONS_PRESERVED | ja: lokale originelen, montageversies 1–4, productie-episodes 8 / 11 / 32, centrale Steve-wallet 2356 HC |

## 5. Studio-tekortkomingen tijdens de proef

Deze punten vroegen technische tussenkomst. Ze tellen niet als volledig zelfbediening.

- Realistische varianten zijn buiten de klantchat gemaakt. De chat maakt die omzetting nog niet zelf.
- Voorstel-UI zegt nog “Nog geen personage gekozen”, “Beelden 0 · stemmen 1 · lipsync 1” en “je eigen stem”.
- Eerste goedkeuring werd eerst geblokkeerd door interne QC. Daarna gold de klantkijkcontrole als startsein voor beweging, zonder automatische pass.
- Na eerste goedkeuring stopte beweging opnieuw op `PLATE_QC_NEEDS_REVIEW`.
- Bevestigingsknoppen vielen buiten het zichtbare vlak.
- Eindgoedkeuring blijft geblokkeerd zolang interne QC niet op pass staat.
- Vervolg zonder `projectId` zou een nieuw project kunnen maken. De proef gaf het bestaande project mee.
- Review toont nog EP3-achtige tekst “22.37 s”.
- Lokale persist overschrijft een shotplaat met dezelfde padnaam.

## 6. Wat uit bleef

- HC-afschrijving van Steve
- Echte klantbetaling
- Live prijswijziging voor 1080p of lipsync
- Betaalde AI-chat, intro en checkout
- Overschrijven van originele CHEFF, DESIGNER en Rasta
- Publieke commerciële release
