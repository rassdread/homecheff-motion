# Mijn media

Datum van deze notitie: 15 december 2026.

De klantbibliotheek blijft één bibliotheek. `Mijn media` is de categorie `media` op `/studio/app/library/media`. Upload gaat via `POST /api/studio/library/media` en `ingestCustomerMedia`. Er is geen tweede bibliotheek, geen tweede Motion-route en geen tweede video-editor.

## Wat al bestond

| Onderdeel | Staat |
| --- | --- |
| Bibliotheek, favorieten, collecties, eigenaar | Bestaand en aangesloten |
| Foto- en video-upload in de oudere photo-video-editor | Bestaand, apart van een bibliotheekbestand |
| Tekstlagen, ondertiteling, stem, muziek, export | Bestaand in Publish en photo-video, niet geopend vanuit een bibliotheekvideo |
| FFmpeg, FFprobe, lokale scènehelderheid | Bestaand, nu gebruikt bij inname |
| Beeldanalyse, Fusion, RT-DETR | Bestaand in andere routes, niet gestart bij deze upload |
| Vidu-beeld-naar-video en referentie-naar-video | Bestaand voor nieuwe scènes. Referentie-naar-video blijft uit. Geen video-analyse en geen bewegingsoverdracht in onze route |

## Inname

JPG, PNG, WEBP en GIF worden op de bestandskop gecontroleerd. MP4, MOV en WEBM ook. HEIC en AVIF worden geweigerd. Een lege of beschadigde foto wordt geweigerd. Foto's boven 10 MB en video's boven 50 MB worden door onze controle geweigerd. De Next-bodygrens staat op 52 MB zodat een geldige video de bestaande 50 MB-grens kan halen.

Het origineel blijft staan. Een vierkant, een beeld op 0,4 seconde, de eerste seconde of los geluid wordt een nieuw bestand met `parentAssetId`. Dezelfde hash bij dezelfde klant wordt niet nog eens opgeslagen.

FFprobe leest duur, afmeting, codecs, audio en ondertitelsporen. Bij een video van hooguit 30 seconden zoekt FFmpeg helderheidsovergangen. Dat dekt de tijdslijn als technische sneden. Het is geen storyboard, geen dialoog en geen personage.

MOV-weergave in de browser is niet bewezen. MP4 en WEBM zijn waarschijnlijk afspeelbaar. Een lokale testclip van 3 seconden, H.264 en AAC, speelde met geluid.

## Drie niveaus

1. Technisch, lokaal, 0 HC. Geen provider.
2. Inhoudelijke analyse. Geen tarief. Start niet vanzelf. `Analyse niet starten` bewaart `cancelled` en `chargedHc: 0`. Dezelfde hash krijgt dezelfde `reuseKey`.
3. Nieuwe productie gebruikt de bestaande route: 12 HC per nieuw beeld en 80 HC per beweging van vijf seconden. Een goedgekeurde scène slaat de 12 HC over.

## Providers, geraadpleegd op 15 december 2026

Bronnen:

- https://platform.vidu.com/docs/overview/pricing
- https://ai.google.dev/gemini-api/docs/pricing

Vidu rekent 0,005 dollar per credit. De pagina noemt beeld-naar-video, referentie-naar-video, Motion Sync en Video Replication. Er staat geen video-analyse-API op die pagina. Motion Sync en Video Replication zijn niet aangesloten en niet op ons account gecontroleerd.

Officiële lijstprijzen, niet uitgevoerd:

- Motion Sync V1, 720p: 10 credits per seconde, dus 0,05 dollar per seconde.
- Video Replication 720p: 16 credits per seconde, dus 0,08 dollar per seconde.
- Q2-turbo beeld-naar-video 720p, vijf seconden: 48 credits, dus 0,24 dollar. Dat sluit aan op de bestaande bewegingsprijs.

Gemini Transcribe 1 noemt een geschatte 0,0032 dollar per minuut audio. Dat is transcriptie, geen beeld. Een volledige semantische videoanalyse in dollar is niet berekend: de prijzenpagina geeft voor de gewone multimodale modellen geen token-per-seconde voor een videobestand. Die prijs blijft onbekend. Er is geen analyse gestart.

## Reconstructie van 30 seconden, niet uitgevoerd

Zes nieuwe scènes van vijf seconden via de bestaande route: 6 × (12 + 80) = 552 HC. Beweging alleen, als elke scène Q2-turbo 720p vijf seconden zou zijn: 6 × 0,24 = 1,44 dollar. De dollarkosten van de beeldbewerking zijn onbekend. Eén scène vervangen is 92 HC en ongeveer 0,24 dollar beweging, plus onbekende beeldkosten. Hergebruik van een goedgekeurde scène slaat 12 HC over.

## Editor

De bestaande photo-video-editor en Publish-lagen zijn niet nagebouwd. Vanuit Mijn media zijn vier lokale acties actief. Tekstlagen, handmatige ondertiteling, stem, muziek, tijdlijn en export blijven in de oudere editor en openen nog geen bibliotheekvideo. Handmatige tekst en ondertiteling kosten daar geen providerverzoek. Automatische transcriptie, een nieuwe stem en nieuwe muziek wel. Die zijn niet gestart.

## Rechten en opslag

Een upload blijft van de eigenaar. Een andere klant krijgt 404. De vrije opslag blijft 1 GB. Lokale creatieve bestanden zonder gemeten grootte blokkeerden nieuwe uploads; de echte bestandsgroottes zijn voor de lokale testklant vastgelegd, zonder de limiet te verhogen. Verwijderen van een ongebruikt afgeleid bestand laat het origineel staan. Er is geen downloader en geen verwijdering van watermerken.

## Nog niet

Semantische videoanalyse, storyboard uit een bestaande video, bewegingsoverdracht, persoonvervanging, video-naar-video, en de volledige editor aan een bibliotheekvideo koppelen.
