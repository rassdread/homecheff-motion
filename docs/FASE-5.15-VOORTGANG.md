# Fase 5.15–5.30 voortgang

Studio-repo: `/Users/sergioarrias/HomeCheffProjects/homecheff video ai`  
Workspace `homecheff-motion` is een andere checkout.  
Productie: https://studio.homecheff.eu  
Git: `main` @ `2ebf228c`, lokale 5.14E- en 5.15-wijzigingen nog niet gecommit.  
Geen reset. Geen sociale publicatie. Geen betaalde stem- of lipsyncgeneratie in deze stap.

## Checkpoint 5.15A — officiële Rasta-stem

Denzel is via de actuele ElevenLabs-accountintegratie gecontroleerd.

- Voice ID: `dhwafD61uVd8h85wAZSE`
- Naam: `Denzel - Jamaican, Raspy, and Deep`
- Eerst niet in de accountbibliotheek; daarna toegevoegd zonder spraakgeneratie
- GET na toevoegen: HTTP 200, category `professional`
- Ondersteunde kwaliteitsmodellen: onder andere `eleven_multilingual_v2` en `eleven_v4`
- Geverifieerde taal: Engels / Jamaicaans (`en-JM`). Nederlands staat niet in `verified_languages`
- Lijstprijs multilingual v2: `$0.08` per 1.000 tekens
- `/v1/user` en `/v1/user/subscription` blijven 401 zonder `user_read`
- Commercieel publicatierecht: UNVERIFIED

De officiële koppeling is centraal en versieerbaar:

- Huidige officiële Rasta-stem: Denzel
- Historische officiële Rasta-stem: Donovan Wilson `GLpuYaUYNnusyOVvP3PM`
- Databasepersonage `cmxgs7euv001fkw08764lu15b` staat nu op `library:dhwafD61uVd8h85wAZSE`
- Stemgeschiedenis bevat de vorige Donovan-snapshot
- Andere 9 personages zijn niet gewijzigd
- Nieuwe HomeCheff-producties negeren een oude Rasta-bibliotheekstem
- Opgeslagen versies houden hun bestaande audio

RASTA_DENZEL_VOICE_ID_VERIFIED: PASS  
RASTA_GLOBAL_VOICE_UPDATED: PARTIAL  
De code- en databasekoppeling is lokaal bijgewerkt. Live productie draait nog de vorige deployment.  
RASTA_DUTCH_PRONUNCIATION_VERIFIED: NOT_RUN  
RASTA_BACKGROUND_NOISE_REMOVED: NOT_RUN  
Er is nog geen Denzel-proef gegenereerd.

## Checkpoint 5.15E — inventaris en kostenvoorstel

Huidige goedgekeurde Rasta-regels:

Aflevering 1, `Alles uit eigen tuin`, admin `cmxuxfaxb0001dhqqz66jiq5v`, Steve `cmxwnd2j000012jkshvl8ddgi`

- Kijk brother, alles zelf gekweekt! Helemaal biologisch. Kan dit ook op HomeCheff?
- Maar brother, het heet toch GROWN?
- Oké brother… tomaatjes dan!
- Mogelijk extra in de eindcut: Broer… kan jij niks doen?

Aflevering 2, `Onder de lampen`, admin `cmxuxflfu0005dhqq9e16he5i`, Steve `cmxwnd2m000052jks28mqu4tr`

- Serieus?! Hoeveel heb je er?
- TWINTIG?! Broer, ik heb er maar vijf!
- Ja maar dat doe ik ook!
- Dus als ik er ook zo'n strikje om doe… (waarschijnlijk buiten beeld)

Aflevering 3, V26, admin `cmxuxj6n50001dhoi31whf53v`, Steve `cmxwnd2ns00092jksgbjmam5l`

- M’n kerstballen, man. shot `ep3-rasta`, 2 s, lipsync
- Gisteren hingen er nog twintig… shot `ep3-rasta-twenty`, 3 s, lipsync

V26 blijft de basis voor een latere V27. Versie 27 bestaat nog niet. Steve-project 3 staat nog op geïmporteerde versie 4 / bron V24.

Tekens huidige goedgekeurde regels zonder de mogelijke extra ep1-zin: 320  
TTS multilingual v2: `$0.025600`  
Lipsync bij hergebruik van bestaande animatie: 8 shots × 20 credits = 160 credits = `$0.80`  
Verwachte providerkost zonder herstel: ongeveer `$0.83`  
Met de extra ep1-zin, 9 lipsync-shots en 50% herstelreserve: ongeveer `$1.39`  
Hard maximumvoorstel: `$2.00`

Eerst alleen de twee proefzinnen:

- 52 tekens
- TTS ongeveer `$0.004160`
- geen lipsync tot de eigenaar de proef heeft beoordeeld

Saldi:

- Vidu: 28.670 credits, gecontroleerd 2026-12-21
- Steve StudioWallet: 0
- Admin StudioWallet: 0
- Centrale Steve-wallet: UNVERIFIED in deze lokale omgeving, adapter niet gereed
- Restbudget 5.14E `$0.0666` is niet gebruikt
- 5.15-budget goedgekeurd tot `$2.00`

## 35,5 s in O DENNENBOOM

In de Studio-voice-over zonder muziek zit tussen `deze video` en `die maak je zelf` een korte extra energiepiek, plus in de V26-mix een smalle klik rond 35,5 s. Whisper hoort de bedoelde zin. Er is geen nieuwe betaalde voice-over gemaakt. Lokaal herstel is mogelijk na luistercontrole. Status: NEEDS_HUMAN_REVIEW.

## Overige vrije werkzaamheden

- Pre-lipsync audio-QC toegevoegd. Ruis, clipping, extra stem, muziek, uitspraak en stemidentiteit kunnen lipsync blokkeren of op menselijke controle zetten.
- Audio-offset blijft geen bewijs van juiste mondstanden.
- Bibliotheeknavigatie toont de gevraagde Mijn-ingangen.
- Muziekbibliotheek onderscheidt eigen uploads, gegenereerde muziek, favorieten en recent. Gedeelde kersttracks blijven dicht zolang rechten dat niet toestaan.
- Chat toont de gratis Basisassistent. Betaalde AI-chat blijft uit.
- `/studio/app` is noindex en staat in robots.txt. Live robots.txt is nog de vorige deployment.
- Privacy blijft onvolledig zolang publieke blob-URL’s zonder login spelen.

## Checkpoint 5.15B — Denzel-proef

Twee zinnen zijn één keer gegenereerd met `eleven_multilingual_v2`, `language_code=nl`, stability 0.42, similarity 0.82, style 0.45. Geen retry.

- M’n kerstballen, man. 1,486 s  
  https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmszybweq0000jl046b7qqvt5/fase515/denzel-trial-kerstballen.mp3
- Gisteren hingen er nog twintig. 2,090 s  
  https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmszybweq0000jl046b7qqvt5/fase515/denzel-trial-twintig.mp3

Beide URL’s geven HTTP 200, `audio/mpeg`, Content-Length en HTTP 206.

Meting zonder muziek of effecten:

- geen clipping
- ruisvloer `-65 dB` en `-81 dB`
- SNR `47 dB` en `61 dB`
- huidige Donovan-regel in V26 had op de eerste zin een hogere ruisvloer rond `-52 dB`

Whisper small met taal Nederlands hoort ongeveer de bedoelde zinnen. Automatische taalherkenning is onzeker: de eerste Denzel-zin werd geen Nederlands, de tweede werd als Duits gelezen. Dezelfde automatische herkenning faalde ook op de huidige Donovan-regels. Jamaicaans accent en Rasta-karakter zijn niet objectief vast te stellen zonder luisteroordeel.

RASTA_DUTCH_PRONUNCIATION_VERIFIED: NEEDS_HUMAN_REVIEW  
RASTA_BACKGROUND_NOISE_REMOVED: PARTIAL op de bronproef, nog niet in de films  
Kosten proef: header `$0.001600`, conservatief teksttarief `$0.004160`  
Resterend 5.15-budget bij conservatieve telling: `$1.995840`

De drie afleveringen zijn nog niet opnieuw gemaakt. Eerst luistert de eigenaar de proeven.

## 35,5 s herstelpoging

Een lokale `adeclick`-proef op een kopie van V26 zonder muziek veranderde de klikscore nauwelijks. Correlatie met het origineel bleef 0.9998. V26 is niet vervangen. Status blijft NEEDS_HUMAN_REVIEW.

## Rechten

ElevenLabs: betaalde plannen bevatten een commerciële licentie; gratis niet. `/v1/user/subscription` blijft 401. Exact plan, factuur en of de generatie onder een betaald plan viel: ontbreekt.  
Denzel notice period 180 dagen, sharing rate 1.0.  
Muziek B: rechten blijven PARTIAL. Exacte licentie, commercieel gebruik en hergebruik door anderen ontbreken.  
Publicatie blijft FAIL.

## Checkpoint 5.16–5.18 — Steve, downloads, privacy

Steve `cmszybweq0000jl046b7qqvt5` heeft 7 projecten en 4 personages. StudioWallet blijft 0. Centrale wallet blijft UNVERIFIED. Geen saldo gewijzigd.

De drie officiële afleveringen stonden eerder niet in Mijn producties, omdat de lijst elk project met `sourceProjectId` verborg. Geïmporteerde kopieën blijven nu zichtbaar.

O Dennenboom op Steve heeft versie 5 gekregen met de goedgekeurde V26-bestanden. Versies 1–4 blijven staan. Admin V26 is niet overschreven. Previewversie van de Steve-kopie is 26. Duur 41,333 s. Mobiel, HQ-master en zonder muziek zitten in de versie-snapshot.

Aflevering 1 en 2 blijven geïmporteerde masters. De adminprojecten hebben geen live shots, dus er is geen bewerkbare shotstaat om veilig te kopiëren.

Mijn producties toont nu speelbare preview, aflevering, versie, duur, datum en download via de geauthenticeerde mediaroute. Aparte pagina’s: series, afleveringen, downloads, versies.

Publieke blob-URL’s spelen nog zonder login. Privacy blijft FAIL/PARTIAL. Er is niets verwijderd.

## Checkpoint 5.19–5.28 — vrije productwerkzaamheden

Betaalde AI-chat blijft uit zonder apart chatbudget.  
Onzekere QC wordt niet automatisch PASS.  
Nieuwe abonnementsprijzen en checkout zijn niet geactiveerd.  
Conceptpagina `/ai-disclosure` toegevoegd. Privacy noemt de nog publieke blob-links.  
Sitemap bevat `/privacy`, `/terms`, `/cookies` en `/ai-disclosure`. `/studio/app` blijft noindex.  
`llms.txt` noemt de private Studio-app.

Gerichte tests: 37/37. Lokale pagina’s `/ai-disclosure`, `/privacy`, `/studio/app/projects`, `/studio/app/episodes` en `/studio/app/downloads` laden. Ingelogde Steve-bediening is in deze lokale sessie niet geopend: de lokale testlogin hoort bij een ander centraal Steve-id en is niet gebruikt.

## Checkpoint 5.15B — Denzel-stemfinetuning A–F

Denzel blijft de Rasta-stem. Er is geen lipsync gemaakt en geen aflevering vervangen. Het vaste Rasta-stemprofiel blijft unlocked tot de eigenaar kiest.

ElevenLabs V4 op dit account: `eleven_v4` ondersteunt Nederlands. Denzel ondersteunt V4. Geverifieerde taal blijft Engels/Jamaicaans. V4-instellingen die daadwerkelijk worden meegestuurd: `stability` en `similarity_boost`. Style, speed, speaker boost en SSML gaan niet mee. Expressie komt uit audio-tags, interpunctie en selectieve interne uitspraak. Opgeslagen dialoog houdt de oorspronkelijke spelling.

A hergebruikt de bestaande V2-proef. B en C zijn lokale formantbehoudende toonhoogtes van A, `+1` en `+2` halve tonen, met `rubberband-r3 -F`. D, E en F zijn nieuwe V4-generaties. E daarna `+1`, F daarna `+2`. D/E/F kregen binnen de zin tempomap en lichte toonhoogtekaart. Alle luisterbestanden zijn naar ongeveer `-16 LUFS` gebracht. Geen muziek of effecten.

Luisterlinks, HTTP 200, `audio/mpeg`, Range 206:

- A referentie: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmszybweq0000jl046b7qqvt5/fase515/denzel-variant-A.mp3
- B `+1`: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmszybweq0000jl046b7qqvt5/fase515/denzel-variant-B.mp3
- C `+2`: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmszybweq0000jl046b7qqvt5/fase515/denzel-variant-C.mp3
- D relaxed/speels: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmszybweq0000jl046b7qqvt5/fase515/denzel-variant-D.mp3
- E verbaasd, `+1`: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmszybweq0000jl046b7qqvt5/fase515/denzel-variant-E.mp3
- F Jamaicaanse timing, `+2`: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmszybweq0000jl046b7qqvt5/fase515/denzel-variant-F.mp3
- Vergelijking A–F: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmszybweq0000jl046b7qqvt5/fase515/denzel-vergelijking-A-F.mp3

Vergelijkingstijden: A 0.000–4.026, B 5.176–9.202, C 10.352–14.378, D 15.528–21.328, E 22.478–27.655, F 28.805–35.330. De browser speelde het vergelijkingsbestand af, duur 35,33 s.

Kosten conservatief teksttarief:

- A `$0.004160` hergebruikt, geen nieuwe generatie
- B `$0.000000` lokaal
- C `$0.000000` lokaal
- D `$0.006640`
- E `$0.005920`
- F `$0.009120`
- Extra deze ronde `$0.021680` van `$0.050000`
- Totaal 5.15 conservatief `$0.025840` van `$2.000000`

Whisper Nederlands hoort bij A/B/C de bedoelde zinnen. D en E eerste zin werden als `Een kerstballen, man` gelezen. F werd `Mijn kerstballen, man` en `Gisteren gingen er nog twintig`. Accent, leeftijd en speelstijl blijven NEEDS_HUMAN_REVIEW.

Spreekstijl is versieerbaar per personage en taal: stem, toonhoogte, tempo, tempovariatie, melodie, accent, woordverlenging, pauzes, emotie, komische timing, uitspraak en intensiteit. De regisseur gebruikt emotie, gesprekspartner en zinsbetekenis. Live productie blijft op V2 tot de eigenaar kiest.

Gerichte tests: 40/40.

## Checkpoint 5.15C — eigenaar kiest variant E

De eigenaar heeft Denzel variant E definitief gekozen.

Vast Rasta-profiel:

- Stem: Denzel `dhwafD61uVd8h85wAZSE`
- Model: `eleven_v4`
- Expressie: bestaande E-regie, licht verbaasd en verontwaardigd waar de zin dat vraagt
- Toonhoogte: `+1` halve toon, formantbehoudend
- Tempovariatie en spreekmelodie: dezelfde lokale intra-zinbewerking als de E-proef
- Similarity 0.78
- Stability per zin volgens de E-proef, rond 0.28–0.30

De twee goedgekeurde E-fragmenten voor O DENNENBOOM worden hergebruikt.  
Het Rasta-personage `cmxgs7euv001fkw08764lu15b` staat lokaal op dit vergrendelde E-profiel. Andere personages zijn niet gewijzigd.

Werkelijke kostenadministratie, niet het eerdere proefbedrag:

- Spraak conservatief: `$0.075360`
- Header/provider spraak: `$0.030000`
- Lipsync tot nu toe: zie `.local-media/fase515/lipsync-ledger.json`
- Gecombineerd plafond: `$2.000000`
- Het oude restant `$1.974160` gold alleen voor de A–F-proeven en is achterhaald

Eindcuts bevestigen alle Rasta-zinnen:

Aflevering 1, bron `prod-51f40/episode1/alles-uit-eigen-tuin-branded.mp4`, 35,73 s

- Opening, grown, tomaatjes en `Broer… kan jij niks doen?` zitten alle vier in de eindcut
- Schone eindpose: `phase4f9/film/4f17/parts/held.mp4`

Aflevering 2, bron `onder-de-lampen-branded-v73.mp4`, 46,21 s

- count, twenty, same en bow zitten alle vier in de eindcut
- Schone eindpose: `onder-de-lampen-clean-v73.mp4`

Aflevering 3, V26 blijft de basis voor V27

- `ep3-rasta` lipsync is hergebruikt, taak `1032690323509248000`, `$0.10`
- `ep3-rasta-twenty` volgt na broncontrole

Whisper Nederlands blijft onbetrouwbaar voor Jamaicaans-Nederlands. De goedgekeurde Donovan-tomaatjesregel faalt dezelfde controle (`2 matches done`). Daarom is die zin niet opnieuw gegenereerd.

Huisstijl: `HomeCheff Official Series Outro` versie 1. Zwarte tekstvlakken gaan eruit. Klantproducties krijgen dit officiële serie-einde niet automatisch.

Niets is live gedeployed. Niets is op sociale media gezet.

## Checkpoint 5.15D — drie films met Denzel E

De drie afleveringen zijn lokaal opnieuw gemonteerd met variant E, de officiële eindkaart en zonder zwarte tekstvlakken. Eerdere versies blijven staan.

Kosten deze ronde: conservatief `$1.175360` van `$2.000000`. Geen nieuwe betaalde generatie na de bestaande E-spraak en lipsync.

### Alles uit eigen tuin, 38,43 s, admin versie 2, Steve versie 2

- Volledig: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxfaxb0001dhqqz66jiq5v/fase515c-ep1-full.mp4
- Mobiel: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxfaxb0001dhqqz66jiq5v/fase515c-ep1-mobile.mp4
- Master: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxfaxb0001dhqqz66jiq5v/fase515c-ep1-master.mp4
- Laatste 10 s: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxfaxb0001dhqqz66jiq5v/fase515c-ep1-last10.mp4
- Eindpose: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxfaxb0001dhqqz66jiq5v/fase515c-ep1-end.jpg
- Steve: https://studio.homecheff.eu/studio/app/projects/cmxwnd2j000012jkshvl8ddgi

### Onder de lampen, 52,39 s, admin versie 2, Steve versie 2

- Volledig: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxflfu0005dhqq9e16he5i/fase515c-ep2-full.mp4
- Mobiel: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxflfu0005dhqq9e16he5i/fase515c-ep2-mobile.mp4
- Master: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxflfu0005dhqq9e16he5i/fase515c-ep2-master.mp4
- Laatste 10 s: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxflfu0005dhqq9e16he5i/fase515c-ep2-last10.mp4
- Eindpose: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxflfu0005dhqq9e16he5i/fase515c-ep2-end.jpg
- Steve: https://studio.homecheff.eu/studio/app/projects/cmxwnd2m000052jks28mqu4tr

### O DENNENBOOM V27, 41,33 s, admin versie 27, Steve versie 6

- Volledig: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxj6n50001dhoi31whf53v/fase515c-ep3-full.mp4
- Mobiel: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxj6n50001dhoi31whf53v/fase515c-ep3-mobile.mp4
- Master: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxj6n50001dhoi31whf53v/fase515c-ep3-master.mp4
- Laatste 10 s: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxj6n50001dhoi31whf53v/fase515c-ep3-last10.mp4
- Eindpose: https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxj6n50001dhoi31whf53v/fase515c-ep3-end.jpg
- Steve: https://studio.homecheff.eu/studio/app/projects/cmxwnd2ns00092jksgbjmam5l

QC eindkaart:

- OFFICIAL_LOGO_VERIFIED
- CATEGORY_ICONS_VERIFIED
- BLACK_TEXT_BACKGROUNDS_REMOVED
- TEXT_READABILITY_VERIFIED
- BRAND_CONSISTENCY_VERIFIED
- MOBILE_SAFE_AREAS_VERIFIED
- TEXT_OVERLAP_COUNT: 0
- VOICEOVER_OVERLAP_COUNT: 0
- OUTRO_TEMPLATE_IMPLEMENTED

Alle URL’s gaven HTTP 200 en Range 206. Privacy blijft PARTIAL zolang deze publieke blob-links zonder login spelen.

## Checkpoint 5.16–5.27 — product, Steve, kosten, SEO

Steve-account `cmszybweq0000jl046b7qqvt5` heeft de drie afleveringen. Centrale HC via Growth: 2356 beschikbaar. Lokale Studio-wallet blijft 0 en is niet de centrale bron.

- Aflevering 3 is een bewerkbare kopie met 16 shots.
- Aflevering 1 en 2 blijven geïmporteerde masters. De database heeft geen shotstaat. Bronfilms staan lokaal onder `.local-media/orders/approved-opening/` en de E-montage onder `/tmp/fase515c/`.
- Ingelogde Steve-UX is nog niet in de browser bevestigd: live Studio vraagt login, en het lokale testaccount is een ander centraal id.
- Klantafspelen gebruikt de geauthenticeerde mediaroute. Publieke blob-URL’s blijven bestaan tot een apart goedgekeurde migratie.

Kostenvoorstel: `docs/FASE-5.22-KOSTEN-EN-ABONNEMENTEN.md`. Geen nieuwe tarieven actief.
Rechten: `docs/FASE-5.26-RECHTEN-DENZEL-MUZIEK-B.md`. Commerciële publicatie blijft PARTIAL.

## Checkpoint 5.28–5.30 — live

Commit `b6c574a0`. Vercel-deploy `dpl_orgSY1CdQfq8LD5VTrUZxC6CrqBs`.  
Live gecontroleerd: `/ai-disclosure`, `/robots.txt` met `/studio/app/`, `/llms.txt`, `/hoe-werkt-studio`, `/pricing`, sitemap, officiële outro-assets, drie film-URL’s, login-poort op Mijn producties, 401 op media zonder login.

Worker blijft op `18a032d5`. De workerbestanden wijzigden niet. Health: ffmpeg, drawtext, subtitles, ass.

Ingelogde Steve-UX blijft open tot iemand met het echte Steve-account inlogt. Privacy blijft PARTIAL zolang publieke blob-URL’s zonder login spelen. Geen sociale publicatie. Geen nieuwe tarieven.
