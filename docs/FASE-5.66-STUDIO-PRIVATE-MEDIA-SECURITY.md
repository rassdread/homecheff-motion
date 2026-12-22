# Fase 5.66 — Studio private media en accountbeveiliging

Datum: 22 december 2026.  
Repo: `/Users/sergioarrias/HomeCheffProjects/homecheff video ai` op `main`.  
Beschermde producties zijn niet opnieuw gerenderd, niet overschreven, niet verwijderd en niet extra openbaar gemaakt.

## Uitgangspunt

De live blob-store is een publieke store. `@vercel/blob` 2.3.3 ondersteunt `access: "private"`, maar de huidige store weigert dat met: private access is niet toegestaan op een public store. Nieuwe uploads kunnen daarom nog niet standaard privé worden opgeslagen zonder een aparte private store.

Anonieme Studio-media-API’s gaven al 401. Een historische publieke blob van een beschermde aflevering gaf anoniem nog HTTP 200 en Range 206. Dat blijft een open beveiligingsrisico.

## Inventaris, alleen aantallen

| Bron | Aantal |
|---|---|
| Projecten | 60 |
| Projecten met blobverwijzing | 56 |
| Eigenaren met blobmedia | 5 |
| Publieke blobverwijzingen in projecten | 1157 |
| Private blobverwijzingen | 0 |
| Dubbele blobverwijzingen | 253 |
| Library-assets | 36 |
| Library-assets met blob-URL | 27 |
| Personages | 10 |
| Personage-referenties met blob-URL | 9 |

Opslag: Vercel Blob, lokale library-bestanden, externe preview-URL’s. Onbekende URL’s zijn niet als openbaar behandeld.

Classificatie:

1. Openbare website-assets: landings, sitemap, robots, metadata.
2. Openbare marketingmedia: alleen expliciet goedgekeurde voorbeelden; de drie afleveringen horen daar niet bij.
3. Privémedia van gebruikers: projectvideo’s, uploads, bibliotheek, personages, audio, exports.
4. Tijdelijke interne productieassets: worker-temp, callbacks.
5. Onbekend: niet automatisch openbaar.

## Wat in code is gezet

- Centrale classificatie en URL-vervanging voor klantresponses.
- Geauthenticeerde route `/api/studio/owned-media` met eigenaarscontrole, HEAD en Range.
- Motion-projectdetail, galerij, status, taalversies en renderversies geven bekende blob-URL’s niet meer terug.
- Library-serialisatie wijst blob-previews naar `/api/studio/library/media/[assetId]`.
- Klantprojectlookup is eigenaar-only. Admin-cross-account blijft voor expliciete adminroutes.
- Worker- en serverdownloads weigeren lokale, private en metadata-hosts.
- Exportcallbacks weigeren onveilige output-URL’s.
- Dry-run script `scripts/fase566-private-media-dry-run.ts` is read-only en print geen URL’s.

Nieuwe uploads blijven publiek op de huidige store. De browser krijgt bij de aangepaste klantroutes wel een beveiligde mediareferentie in plaats van de blob-URL. Fase 5.66B heeft daarna een private store aangesloten; zie `docs/FASE-5.66B-PRIVATE-STORAGE-ACTIVATION.md`.

## Wat niet is gedaan

- Geen grootschalige migratie.
- Geen intrekking of verwijdering van historische publieke blobs.
- Geen Steve-browsersessie.
- Geen provider-generatie, geen HC, geen betaling.

De private store is later in fase 5.66B aangemaakt. Zie `docs/FASE-5.66B-PRIVATE-STORAGE-ACTIVATION.md`.

## Beschermde versies, opnieuw gelezen

| Productie | Admin | Steve |
|---|---|---|
| Alles uit eigen tuin | 8 | 8 |
| Onder de lampen | 11 | 11 |
| O Dennenboom | 32 | 11 |

## Lokale kwaliteit

- prisma validate/generate: PASS
- lint: 0 errors, 588 warnings
- typecheck: PASS
- productiebuild: PASS
- tests: 5881/5881
- dry-run: PASS, geen mutatie
- extra providerkost: 0
- extra HC: 0

Niet gedeployed. Historische blobs blijven anoniem bereikbaar, en playback van de nieuwe mediareferenties is niet met een Steve-sessie bewezen.

## Commerciële blokkades

Nieuwe abonnementscheckout blijft gepauzeerd. Nieuwe presetprijzen blijven uit. Betaalde AI-chat blijft uit. Automatische HC-toekenning blijft uit.

## Resterend risico

Historische privémedia op publieke blob-URL’s zijn nog anoniem bereikbaar. HomeCheff Studio is daardoor niet privacy-ready voor commerciële gebruikers.

Zie `docs/STUDIO-PRIVATE-MEDIA-MIGRATION-PLAN.md`.
