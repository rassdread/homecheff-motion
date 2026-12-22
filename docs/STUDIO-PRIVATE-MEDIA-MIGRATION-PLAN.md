# Studio — migratieplan private media

Datum: 22 december 2026.  
Dit plan voert geen grootschalige historische migratie uit. Intrekken van beschermde productiebestanden vereist aparte eigenaarsgoedkeuring.

## Huidige stand

- Publieke store `homecheff-app-blob` blijft bestaan.
- Private store `homecheff-studio-private` is aangemaakt en verbonden met prefix `PRIVATE_BLOB`.
- Canary met onschuldige testbestanden is geslaagd.
- Dry-run: 1157 publieke projectverwijzingen, 253 dubbele verwijzingen, 858 unieke bestanden, 3.7781 GB.
- Fase 5.66C vond 410 extra database-blobverwijzingen. Uitvoerbare migratieset: 1239 kandidaten, 3.8694 GB.
- 1876 `studio/`-bestanden zonder databaseverwijzing blijven in review. Die zijn niet automatisch openbaar.
- Beschermde afleveringen blijven onaangeroerd.

## Wat openbaar moet blijven

De publieke store is gedeeld met HomeCheff-app assets. Niet migreren:

- free-music catalogus (`music/`)
- marketplace- en appfoto's (`workplace-photos/`, `recipe-photos/`, `profile-photos/`, `garden-photos/`, `products/`, `avatars/`)
- expliciet openbare showcase- en marketingassets

Wel kandidaat voor private migratie: de 1239 gereconcilieerde databaseverwijzingen, inclusief 467 bestanden van de beschermde producties. Die beschermde bestanden gaan als laatste, na playbackcontrole. Het uitvoerbare manifest staat in `docs/fase566c-migration-manifest.json`.

## Gecontroleerde stappen per bestand

1. Lees de huidige publieke URL server-side. Print de URL niet.
2. Kopieer naar de private store onder een nieuw pad.
3. Vergelijk grootte en checksum.
4. Werk database- en JSON-verwijzingen pas bij na geslaagde verificatie.
5. Controleer eigenaarstoegang, anonieme weigering, playback, download en Range.
6. Laat de oude publieke blob staan tot een aparte intrekkingsstap.
7. Trek de oude publieke URL pas in na goedkeuring en geslaagde controle.
8. Bij fout: sla het bestand over, laat de publieke bron staan, ga door met het volgende bestand.

## Volgorde

1. Eerst niet-beschermde test- en restproducties.
2. Daarna overige klantmedia per account.
3. Beschermde afleveringen als laatste: Alles uit eigen tuin, Onder de lampen, O Dennenboom.
4. Intrekken van oude publieke URL's pas na aparte toestemming.

## Eisen

- Hervatbaar en idempotent.
- Rollback: oude publieke objecten blijven staan tot intrekking.
- Gedeeltelijk mislukte kopieën niet omschakelen.
- Project- en versie-ID's blijven gelijk.
- Geen AI-generatie, geen HC, geen productieverwijdering.

## Kostenraming

- Migratie van 1239 bestanden / 3.8694 GB: ongeveer $0.21.
- Extra opslag tijdens dubbele bewaring: ongeveer $0.09 per maand.
- Private delivery is duurder dan directe publieke download door Function-transfer.

## Eigenaarsbesluiten

1. Render-worker voorzien van `PRIVATE_BLOB_READ_WRITE_TOKEN` en de nieuwe workercode.
2. Frontend deployen nadat de worker private media kan lezen en schrijven.
3. Historische migratie van de 1239 bestanden goedkeuren.
4. Intrekken van oude publieke URL's, inclusief beschermde producties, apart goedkeuren.
5. Unreferenced `studio/`-bestanden eerst classificeren; niet automatisch openbaar laten.
