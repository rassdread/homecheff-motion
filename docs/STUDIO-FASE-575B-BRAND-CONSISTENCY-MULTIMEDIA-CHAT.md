# Studio — fase 5.75B BRAND CONSISTENCY & MULTIMEDIA CHAT

Datum: 25 december 2026.  
Project: `cmy2u04av0007l208etwgblpc`.  
Account: Steve.  
Geen nieuwe betaalde AI-generatie in deze fase.

## 1. Merkcorrectie

De startplaat toont de herkenbare CHEFF-mascotte. Op het schort staat **HomeCheff** en **CHEF**.

Oorzaak:

1. De geautoriseerde portretten van originele CHEFF en CHEFF Realistisch tonen zelf HomeCheff/HomeChef en CHEF.
2. De kledingregel en de oude QC eisten CHEFF.
3. De openingsprompt vroeg om geen leesbare merktekst, terwijl de referentie wel merktekst bevat.
4. De generator volgde de referentie. Hij heeft de merknaam niet zelfstandig tot een goedgekeurde CHEFF-tekening gemaakt.
5. Lokaal herstel voor schort/CHEF zat niet in de eerste herstelroute, daarom stopte de productie hard op `PLATE_QC_FAILED`.

Wat lokaal kan:

- De bestaande startplaat blijft het uitgangspunt.
- Officiële HomeCheff-letters en portretletters kunnen als grafische laag worden geplaatst.
- Een beeldgenerator mag de merknaam niet opnieuw ontwerpen.
- CHEFF-letters staan niet op de geautoriseerde portretten. Die letters tekenen zonder nieuw geautoriseerd asset zou de merknaam opnieuw ontwerpen.

De controle blijft aan. Als de plaat de geautoriseerde portretten volgt en die CHEF tonen, blijft het een menselijke merkcontrole. Een afwijking van een CHEFF-referentie blijft een fout. Een verkeerd gespeld HomeCheff-woordmerk blijft een fout.

Voor beweging is logo op bewegende kleding niet betrouwbaar. Voorstel: neutrale kleding plus correcte HomeCheff-branding als aparte grafische laag.

CHEFF Realistisch toont op het portret **HomeChef**. De eindplaat is nog niet gemaakt. Na een latere betaalde eindplaat moet het woordmerk lokaal met het officiële HomeCheff-asset worden gezet.

## 2. Start- en eindplaat

| Onderdeel | Stand |
|---|---|
| Startplaat | aanwezig, privé, volgt geautoriseerde CHEFF-portretten |
| Lokale merklaag | software klaar, live plaat niet overschreven met een proefcomposite |
| Eindplaat | niet gemaakt |
| Transformatieclip | niet gemaakt |
| QC | niet uitgeschakeld |

## 3. Kostenraming eerste transformatieclip

Vorige bekende providerkost: **$0,165123**.  
Startplaat hergebruiken: ja.  
Eindplaatplafond: $0,25.  
Vision: $0,012.  
Start-end 5s 1080p: $0,325.  
Worst case: **$0,587**.  
1080p catalogus: ongeprijsd, geen nul.  
HC-afschrijving: 0.  
Betaalde generatie start pas na nieuwe eigenaarsgoedkeuring. Geen automatische retries.

## 4. Chat-herstel

Bij een merk- of schortfout legt Studio in dezelfde chat uit wat er mis is, of lokaal herstel kan, dat lokaal herstel 0 HC is, en dat betaalde hergeneratie alleen na toestemming start. Een kleine tekstfout legt de productie niet stil zonder herstelvoorstel.

De filmduur van ongeveer 45 seconden blijft staan naast een openingsfragment van 5 seconden. Bevestiging in de bestaande chat blijft nodig vóór een volledige productie.

## 5. Multimedia in de chat

Wat ontbrak in de nieuwe chatinterface:

- Alleen **Foto's toevoegen**.
- Geen video, audio, personages, bibliotheek of merkassets in dezelfde composer.
- Geen thumbnails, duur, voortgang of verwijderen.
- Geen videoanalyse in de chat.
- Geen lokale montageopdracht vanuit de chat.

Wat is hersteld, zonder tweede editor:

- Menu **Toevoegen** met foto's, video's, audio, personages, bibliotheek, producten en merkassets.
- Meerdere bestanden, thumbnails, type, videoduur, voortgang, verwijderen.
- Lokale videoanalyse: duur, verhouding, scènes, audio, ondertitelsporen, lokale labels. 0 HC.
- Lokale montage van eigen fragmenten plus bestaande audio. 0 HC. Export via private bibliotheekroute.
- Op Vercel gaat dezelfde chatmontage naar de bestaande reuse-media worker, omdat de Next-host geen FFmpeg heeft.
- Uploads blijven privé. Ongeautoriseerde media gaf 401.

Praktische lokale regressie met geautoriseerde fixtures:

- Video toevoegen: geslaagd.
- Video analyseren: 1,0 s, 16:9, 0 HC, 0 providercalls.
- Twee fragmenten samenvoegen met bestaande audio: geslaagd, download 200 `video/mp4`.
- Desktop- en mobiel menu gecontroleerd.

Niet live uitgevoerd in deze fase: betaalde eindplaat, transformatieclip, inhoudelijke AI-videoanalyse, volledige 45s-film.

## 6. Verificatie

| Controle | Uitslag |
|---|---|
| Tests | 5999/5999 |
| Lint | 0 errors, 602 warnings |
| Build | geslaagd |
| SOFTWARE_VERIFIED | ja |
| LIVE_VERIFIED | UI live; chatmontage via worker volgt na deze push |
| MEDIA_VERIFIED | lokale fixturemontage; affiliate-eindplaat niet gemaakt |
| BLOCKED | betaalde transformatie wacht op eigenaarsgoedkeuring |
