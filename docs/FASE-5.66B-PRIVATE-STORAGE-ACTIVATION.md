# Fase 5.66B — Private storage activation en migratiecanary

Datum: 22 december 2026.  
Repo: `/Users/sergioarrias/HomeCheffProjects/homecheff video ai` op `main`.  
Fase 5.67 is niet gestart.

## Inventaris

Officiële documentatie: private storage vereist een private Blob-store, `@vercel/blob` >= 2.3 en CLI >= 50.20.0.

| Item | Stand |
|---|---|
| Team | Sergio 's projects, Pro |
| CLI | 69.7.0, ingelogd |
| SDK | `@vercel/blob` 2.3.3 |
| Project | `homecheff-motion` |
| Publieke store | `homecheff-app-blob`, `store_IT3xT8Um5UQZPebe`, fra1, Public, 7.302 files, 6.22GB |
| Private store | `homecheff-studio-private`, `store_byc4P0WHnuGPKagH`, fra1, Private |
| Verbinding | prefix `PRIVATE_BLOB`, static read-write token, Production/Preview/Development |
| Ongewijzigd | `BLOB_READ_WRITE_TOKEN` bleef 241 dagen oud; publieke store bleef Public |

Kosten: store aanmaken is 1 Advanced Operation. Geen nieuw abonnement. Blob blijft usage-based: opslag $0.023/GB-maand, transfer $0.05/GB. Private delivery voegt Function-transfer toe.

`homecheff-receipt-vault` is niet gebruikt. Die store hoort bij `homecheff-app`.

## Integratie

- Publieke store blijft voor expliciet openbare assets: showcase en free-music catalogus.
- Nieuwe klantmedia gaat via `uploadCustomerMediaBlob` naar de private store.
- Ontbreekt `PRIVATE_BLOB_READ_WRITE_TOKEN`, dan faalt de upload. Er is geen publieke fallback.
- `fetchStudioBlob` leest private URL's met het private token.
- Worker-download van private URL's gebruikt het private token.
- Merge-upload zonder private token valt niet terug op de publieke store.
- Tokens blijven server-side. `NEXT_PUBLIC_VERCEL_BLOB_READ_WRITE_TOKEN` wordt in `src` niet gebruikt.

## Canary

Onschuldige testbestanden, geen AI-generatie:

- afbeelding, audio, video, mobiele video, thumbnail
- upload naar private storage
- anonieme directe toegang geweigerd
- geautoriseerde read en Range
- worker-achtige geautoriseerde read
- checksum gelijk
- aparte publieke test-URL na intrekking niet meer anoniem 200

Resultaat: 29/29 checks geslaagd. Beschermde producties zijn niet gemuteerd.

Accountisolatie op applicatieniveau blijft eigenaar-only. Live Steve-sessie is in deze ronde niet beschikbaar.

## Historische inventaris, alleen aantallen

| Maat | Waarde |
|---|---|
| Publieke project-blobverwijzingen | 1157 |
| Dubbele verwijzingen | 253 |
| Unieke bestanden | 858 |
| Gemeten bestanden | 855 |
| Totale omvang unieke bestanden | 3.7781 GB |
| Accounts met media | 5 met bestanden, 1 zonder unieke blob |
| Bestanden per account | 477, 319, 270, 13, 4 |
| Producties met media | 56 |
| Bestanden in beschermde producties | 467 |
| Publieke store totaal | 7.302 files, 6.22GB |

De publieke store is gedeeld. Buiten de 858 Studio-verwijzingen blijven onder meer `music` (110), marketplacefoto's en andere app-assets openbaar.

Geschatte migratiekosten voor de 858 bestanden: ongeveer $0.20.  
Geschatte extra maandelijkse opslag tijdens de dubbele bewaarperiode: ongeveer $0.09.  
Geschatte maandelijkse private delivery bij één volledige uitlezing: ongeveer $0.38.

## Beschermde producties

| Productie | Admin | Steve |
|---|---|---|
| Alles uit eigen tuin | 8 | 8 |
| Onder de lampen | 11 | 11 |
| O Dennenboom | 32 | 11 |

Geen nieuwe renders, geen overschrijvingen, geen verwijderingen, geen HC, geen providerkosten.

## Kwaliteit

- prisma validate/generate: PASS
- lint: 0 errors, 590 warnings
- typecheck: PASS
- build: PASS
- tests: 5886/5886
- canary: 29/29
- extra HC: 0
- extra AI-providerkost: 0

## Deployment

Niet gedeployed. De Render-worker staat nog op `3deb0739` en auto-deploy staat uit. Zonder `PRIVATE_BLOB_READ_WRITE_TOKEN` en de nieuwe workercode zou een frontend-deploy nieuwe private media voor de worker onleesbaar maken. Rollbackpunt blijft de huidige live frontend `495917f4` en worker `3deb0739`.

Handmatige eigenaarsactie nodig:

1. Zet `PRIVATE_BLOB_READ_WRITE_TOKEN` op de Render-worker.
2. Deploy de worker handmatig naar de 5.66B-commit.
3. Daarna frontend deployen.
4. Pas na goedkeuring de historische migratie starten.

## Status

- PRIVATE_BLOB_STORE_CREATED: yes
- PRIVATE_BLOB_STORE_CONNECTED: yes
- NEW_UPLOADS_PRIVATE_BY_DEFAULT: yes, in code; live pas na deploy
- PUBLIC_FALLBACK_DISABLED: yes, in code
- PRIVATE_STORAGE_CANARY_PASSED: yes
- ANONYMOUS_DIRECT_ACCESS_BLOCKED: yes, voor canarybestanden
- CROSS_ACCOUNT_ACCESS_BLOCKED: yes, in code en canary direct-blob check
- WORKER_PRIVATE_MEDIA_VERIFIED: yes, lokaal met private token; productieworker nog niet bijgewerkt
- LEGACY_UNIQUE_FILES_COUNT: 858
- LEGACY_TOTAL_STORAGE_GB: 3.7781
- ESTIMATED_MIGRATION_COST: 0.20 USD
- ESTIMATED_MONTHLY_STORAGE_COST: 0.09 USD extra tijdens dubbele bewaring
- ALL_THREE_EPISODES_PRESERVED: yes
- TESTS_PASSED: 5886
- TESTS_FAILED: 0
- FRONTEND_DEPLOYED: no
- WORKER_DEPLOYED: no
- TOTAL_HC_CONSUMED: 0
- TOTAL_ADDITIONAL_AI_PROVIDER_COST: 0
- HISTORICAL_MIGRATION_READY_FOR_APPROVAL: yes

## Commerciële blokkades

Nieuwe abonnementscheckout blijft gepauzeerd. Nieuwe presetprijzen blijven uit. Betaalde AI-chat blijft uit. Automatische HC-toekenning blijft uit.
