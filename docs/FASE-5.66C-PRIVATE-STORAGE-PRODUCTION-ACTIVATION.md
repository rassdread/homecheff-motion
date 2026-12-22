# Fase 5.66C — Private storage production activation

Datum: 22 december 2026.  
Repo: `/Users/sergioarrias/HomeCheffProjects/homecheff video ai`.  
Releasebranch: `release/fase-5.66c-private-storage`.  
Fase 5.67 is niet gestart.

## Release

| Item | Stand |
|---|---|
| Releasecommit | `ce71f3a675e85eca184cf838690406b8e5c20d34` |
| Productiefrontend | `495917f4e8b5d32249aea5ffb017893e2efa5bf4` op `main` |
| Productieworker | `3deb07395ace7101e4078cd48078c31b209c077c` |
| Vercel production branch | `main` |
| Render branch | `main` |
| Render auto-deploy | Off |
| Rollback frontend | `495917f4` |
| Rollback worker | `3deb0739` |

De release staat op een aparte branch, zodat `main` de frontend niet automatisch live zet.

## Workerblokkade

Render-service `homecheff-motion` heeft `BLOB_READ_WRITE_TOKEN`.  
`PRIVATE_BLOB_READ_WRITE_TOKEN` ontbreekt.

De frontend mag niet live voordat:

1. de eigenaar `PRIVATE_BLOB_READ_WRITE_TOKEN` van `homecheff-studio-private` op Render zet;
2. de worker naar de 5.66C-commit is gedeployed;
3. private read, upload, Range en FFmpeg op die worker slagen.

## Inventaris, gereconcilieerd

| Maat | Waarde |
|---|---|
| Publieke projectverwijzingen | 1157 |
| Dubbele projectverwijzingen | 253 |
| Unieke kandidaten uit 5.66B | 858 |
| Extra database-blobverwijzingen | 410 |
| Uitgebreide unieke database-blobs | 1268 |
| Migratiekandidaten | 1239 |
| Eerst beoordelen vóór openbaar houden | 28 |
| Bewust openbaar in databasescan | 1 |
| Bestanden in meerdere projecten | 264 |
| Bestanden in meerdere accounts | 225 |
| Niet meetbaar | 3, alle `motion/`, ontbreken in de publieke store |
| Beschermde productiebestanden | 467 |
| `studio/` totaal | 2597 |
| `studio/` met databaseverwijzing | 721 |
| `studio/` zonder databaseverwijzing | 1876 / 1.0953 GB |

De 3 niet-meetbare bestanden blijven overgeslagen tot hun bron is teruggevonden.  
Unreferenced `studio/`, `motion/`, `uploads/` en `videos/` blijven geen automatische openbare assets.

Manifest: `docs/fase566c-migration-manifest.json`. Geen URL’s, geen tokens.

## Beschermde producties

| Productie | Admin | Steve | Blobbestanden bereikbaar |
|---|---|---|---|
| Alles uit eigen tuin | 8 | 8 | 41 + 39, HEAD en Range geslaagd |
| Onder de lampen | 11 | 11 | 57 + 55, HEAD en Range geslaagd |
| O Dennenboom | 32 | 11 | 369 + 126, HEAD en Range geslaagd |

Historische URL’s blijven publiek tot een aparte intrekkingsgoedkeuring.

## Kosten

- Private store: 1 Advanced Operation, geen nieuw abonnement.
- Canary: 6 kleine private objecten, 10.96KB.
- Historische migratie van 1239 kandidaten / 3.8694 GB: ongeveer $0.21.
- Extra opslag tijdens dubbele bewaring: ongeveer $0.09 per maand.
- Private delivery voegt Blob-transfer plus Function-transfer toe.
- AI-providerkost deze fase: 0.
- HC deze fase: 0.

## Eigenaarsactie voor het Render-token

1. Open Vercel → project `homecheff-motion` → Settings → Environment Variables.
2. Kopieer de Production-waarde van `PRIVATE_BLOB_READ_WRITE_TOKEN`. Plak die niet in de chat.
3. Open Render → `homecheff-motion` → Environment → Edit.
4. Voeg key `PRIVATE_BLOB_READ_WRITE_TOKEN` toe.
5. Laat `BLOB_READ_WRITE_TOKEN` ongewijzigd.
6. Sla eerst op met Save only, zonder deploy.
7. Meld daarna dat de variabele is opgeslagen. De workerdeploy volgt op commit `ce71f3a6` of de latere releasebranch-SHA.

## Status

- RELEASE_COMMIT_SHA: `ce71f3a675e85eca184cf838690406b8e5c20d34`
- PRIVATE_BLOB_STORE_CONNECTED: yes, op Vercel
- RENDER_PRIVATE_TOKEN_CONFIGURED: no
- WORKER_DEPLOYED: no
- WORKER_PRODUCTION_SHA: `3deb07395ace7101e4078cd48078c31b209c077c`
- WORKER_PRIVATE_MEDIA_VERIFIED: no
- FRONTEND_DEPLOYED: no
- FRONTEND_PRODUCTION_SHA: `495917f4e8b5d32249aea5ffb017893e2efa5bf4`
- NEW_UPLOADS_PRIVATE_BY_DEFAULT_LIVE: no
- PUBLIC_FALLBACK_DISABLED_LIVE: no
- ANONYMOUS_PRIVATE_ACCESS_BLOCKED_LIVE: BLOCKED, frontend niet live
- CROSS_ACCOUNT_ACCESS_BLOCKED_LIVE: BLOCKED
- STEVE_ACCOUNT_VERIFIED: BLOCKED
- MOBILE_PLAYBACK_VERIFIED: BLOCKED
- MOBILE_DOWNLOAD_VERIFIED: BLOCKED
- ALL_THREE_EPISODES_PRESERVED: yes
- ALL_EXISTING_VERSIONS_PRESERVED: yes
- LEGACY_MEDIA_INVENTORY_RECONCILED: yes
- HISTORICAL_MIGRATION_READY: yes, manifest klaar, uitvoering wacht op goedkeuring
- HISTORICAL_PUBLIC_URLS_REMAINING: yes
- PUBLIC_SEO_PAGES_PRESERVED: yes
- TESTS_PASSED: 5886
- TESTS_FAILED: 0
- TOTAL_ADDITIONAL_AI_PROVIDER_COST: 0
- TOTAL_HC_CONSUMED: 0
- INFRASTRUCTURE_COST: store + canary + previewbuild; geen productiedeploy
- OWNER_APPROVAL_REQUIRED: yes
- STUDIO_PRIVACY_READY_FOR_COMMERCIAL_USERS: no
