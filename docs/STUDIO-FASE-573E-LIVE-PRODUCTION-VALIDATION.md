# Studio — fase 5.73E WORKER DEPLOYMENT RECOVERY & CONTROLLED PRODUCTION VALIDATION

Datum: 24 december 2026.  
Uitgangspunt: fase 5.73D, functionele commit `0b63dd40`, frontend `edc7ccf3`, worker `58040c9f`.  
Betaalde generatie in deze fase: **niet gestart**. Aanvullende providerkosten: **$0**.

## 1. Workerdeployment — oorzaak en herstel

Eerdere succesvolle workerdeploys van 11 december 2026 waren geen automatische Git-deploys.

| Commit | Trigger | Duur | Wanneer |
|---|---|---:|---|
| `9bb461e` | Manual | circa 5 min 15 s | 11 december 2026 |
| `7d1ac9b` | Manual | circa 5 min 40 s | eerder |
| `58040c9` | Manual | circa 3 min 16 s | 23 december 2026 |
| `fdf96b0` | Manual | 3 min 20 s | 24 december 2026, `dep-dcmo38avcj2c73b4rq40` |
| `d340ba9` | Manual | circa 2 min 11 s | 24 december 2026, `dep-dcmobjl6e07s73deg9tg` |

Root cause: Render-service `srv-d86eafndl75s73ae7vi0` heeft **Auto-Deploy Off**. Vercel deployt `main` wel automatisch. Daardoor liep de frontend vooruit terwijl de worker op de laatste handmatige SHA bleef staan.

Geïnventariseerd, zonder geheimen te tonen:

- Geen GitHub Actions in deze repo.
- `render.yaml` beschrijft Docker; productie is native Node: build `npm ci && npm run build:worker`, start `npm run worker`, branch `main`.
- Render CLI ontbreekt lokaal. Render API-sleutel ontbreekt lokaal.
- Deploy hook bestaat op de bestaande service. De hookwaarde is niet gebruikt en niet gerapporteerd.
- Herstelpad: bestaande dashboardactie **Manual Deploy → Deploy latest commit** op dezelfde service. Geen nieuwe Render-service.

5.73D concludeerde te snel dat ontbrekende CLI/API-sleutel het herstel blokkeerde. De bestaande geautoriseerde dashboardroute werkte al eerder en werkt opnieuw.

## 2. Structurele deploymentbescherming

Aangesloten in `fdf96b0b`:

- Zichtbare frontendversie: `/api/meta/build`.
- Zichtbare workerversie: `/health` en `/health/video`.
- Gedeeld contract: character resolver, job payload, media pipeline, QC, provider adapter, database.
- Live poort: `/api/meta/compatibility`.
- Productie weigert een job als het workercontract ontbreekt of afwijkt. HTTP 200 alleen is geen compatibiliteitsbewijs.
- Verschillende Git-SHA’s blijven toegestaan als alle contractversies gelijk zijn.

Huidige live stand na de serienaamreparatie:

| Onderdeel | Waarde |
|---|---|
| Frontend | `d340ba9ef73d84e28c9a107bc456bf0b443c6a90`, `dpl_2LJyJXQyp2Bf11CBgrfkXyFmgsov` |
| Worker | `d340ba9ef73d84e28c9a107bc456bf0b443c6a90` |
| Compatibility | `ok: true`, `shaMatch: true`, `contractMatch: true` |
| Character resolver | `573d-central-resolver-v1` |
| Job payload | `live-production-job-v1` |
| Media pipeline | `private-blob-live-montage-v1` |
| QC | `real-media-qc-v1` |
| Provider adapter | `openai-gpt-image-2-vidu-q3-elevenlabs-v1` |
| Database | `prisma-studio-live-v1` |

Tijdens de korte periode waarin de frontend al `d340ba9e` was en de worker nog `fdf96b0b`, bleef compatibility groen omdat de contractversies gelijk waren. De serienaamreparatie zat toen alleen op de frontend. Daarna is de worker handmatig bijgewerkt.

## 3. Extra live reparatie

Productie-CHEFF heet `HomeCheff - The Journey - CHEFF`. De resolver vond het record wel, maar de canonieke naam bleef de lange serienaam. Daardoor ontbraken wardrobe-identiteit en gelegenheidskleding.

Commit `d340ba9e` laat serienamen eindigend op CHEFF, DESIGNER, Rasta of Sergio terugvallen op de officiële korte naam. `HomeCheff` zelf blijft `HomeCheff`. Na deze release geeft de productiebibliotheek voor query `CHEFF`:

- canonieke naam `CHEFF`
- outfit `cheff-work`
- permanente identiteitsprompt aanwezig
- stemlock aanwezig
- query `CHEFF Realistisch`: **geen record**

## 4. Kosteloze live verificatie

| Controle | Resultaat |
|---|---|
| Homepage | HTTP 200 |
| Frontend build | `d340ba9e` |
| Worker health / video | ok, ffmpeg, drawtext, subtitles, ass |
| Worker vision | HTTP 200, object detector `READY` |
| Compatibility | HTTP 200, SHA en contract gelijk |
| Officiële logo’s en eindkaart | HTTP 200 |
| Private media zonder login | HTTP 401 |
| Canoniek CHEFF-portret zonder login | HTTP 403 |
| Authenticated portretlezing vanaf deze laptop | niet uitgevoerd: lokale private blob-token ontbreekt |
| Workerlog | private blob-token aanwezig |
| Job recovery | stale lock 90 s, bestaande queue |
| Kostenbewaking | onbekend blijft `null`, hard plafond `$2,50` |
| Steve centrale wallet | 2356 HC vóór en na deze fase |
| Steve Studio-wallet | 0 HC, ongewijzigd |

`gpt-image-2` blijft 1024×1536. Vidu img2video krijgt alleen de invoerplaat.

## 5. Kostenraming gereconcilieerd

5.73D telde `$0,12 + $0,975 + $0,01 + $0,036 = $1,141`. Lipsync stond als “inbegrepen in de Vidu-raming”, maar de `$0,975` is alleen 3 × 5 s Q3 Turbo 1080p.

Werkelijke catalogusregels:

| Post | Berekening | USD |
|---|---|---:|
| 3 platen 1024×1536 | 3 × $0,04 | 0,12 |
| 3 clips 5 s 1080p | 3 × 65 credits × $0,005 | 0,975 |
| 2 lipsyncblokken van 5 s | 2 × 20 credits × $0,005 | 0,20 |
| 2 stemcalls | catalogusraming | ~0,01 |
| 3 vision-QC | 3 × $0,012 | 0,036 |
| Vervolg muziek zachter | geen nieuwe generatie | 0 |
| **Gereconcilieerd** | | **1,341** |

Het eerdere bereik `$1,40–$1,80` komt uit 5.73B: Vidu-ledger circa `$1,50`, project tot eerste montage `$1,3399`, projecttotaal `$1,7211`. Dat is historie, geen som van de 5.73D-posten.

De volledige proef inclusief QC past in `$2,50` op deze catalogusraming. Onbekende kosten blijven geblokkeerd. Er is geen betaalde call gestart, dus factuurverschil is er niet.

## 6. Preflight-gate — STOP

De betaalde proef is **niet** gestart.

| Voorwaarde | Stand |
|---|---|
| Worker op compatibele release | ja, `d340ba9e` |
| Frontend en worker functioneel compatibel | ja |
| Centrale character resolver actief | ja, software en live health |
| Character locks beschikbaar | deels: productie-CHEFF heeft kleding, accessoires, stemlock, portret; wardrobe werkt na `d340ba9e` |
| CHEFF Realistisch op productie | **nee** |
| Canonieke referentiebeelden toegankelijk | portret bestaat en is privé; authenticated live read hier niet bewezen |
| Officiële stemlocks | ja, CHEFF-ID `cmxgs7c7h000xkw08txg58duk` |
| Officiële logo-assets | ja |
| Private media access | unauth geweigerd |
| Providerprijzen bekend | catalogusraming ja, factuur nee |
| Kostenregistratie | software ja |
| Hard budget enforcement | software ja, `$2,50` |
| Geen dubbele HC-afschrijving | geen productie gestart; wallet ongewijzigd |
| Geen kritieke productiefouten | paid flags uit; worker mist OpenAI/ElevenLabs |
| Regressietests | 5969/5969 |

Harde blockers:

1. Productie heeft geen `CHEFF Realistisch`. Het bestaande lokale record `cmy1tpn0f00012j15czoyx3t1` staat alleen op de certificatie-database en heeft geen parent-ID-stempel.
2. Vercel en Render hebben geen `STUDIO_PAID_PHASE_A` of `STUDIO_PAID_LIVE_MOTION`. Betaalde generatie blijft dicht.
3. Render-worker heeft 14 omgevingsnamen. `OPENAI_API_KEY` en `ELEVENLABS_API_KEY` ontbreken. De worker-poller zet live jobs voort; Vercel heeft die sleutels wel.
4. Live 1080p en lipsync hebben `catalogHc: null`. Steve is serie-eigenaar, geen HomeCheff-eigenaar. Klantstart eindigt op `PRICE_REQUIRED`. Technische HC voor 3 × 5 s motion + 2 × 5 s lipsync: 153 + 32. Dat is geen catalogusprijs.
5. Studio-klantflow vereist login. `/studio/app` geeft HTTP 307. De echte chatflow is niet doorlopen.

Nodige handmatige acties, zonder nieuwe credentials te verzinnen:

1. Zet het bestaande lokale `CHEFF Realistisch`-record op de productiebibliotheek van Steve, met parent-ID van productie-CHEFF, zonder nieuwe betaalde variantgeneratie als het bestaande portret kopieerbaar is.
2. Zet op de bestaande Render-worker dezelfde `OPENAI_API_KEY` en `ELEVENLABS_API_KEY` als op Vercel.
3. Open alleen voor deze ene proef `STUDIO_PAID_PHASE_A=1` en `STUDIO_PAID_LIVE_MOTION=1` op Vercel en Render. Laat abonnementen, checkout en betaalde chat dicht.
4. Kies voor de klantflow: of Steve mag tijdelijk via een bestaande eigenaar/testpoort zonder HC-afschrijving, of 1080p krijgt eerst een catalogusprijs. Deze fase heeft geen prijzen gewijzigd.

## 7. Productieproef, media en klantflow

Niet uitgevoerd. Geen platen, clips, stem, lipsync of montage. Geen visueel vergelijkingsoverzicht van nieuwe pixels. Versies 2 en 4 blijven `PROVEN_FAIL`. Lipsync blijft `UNMEASURED`.

Vervolgopdracht “Maak de achtergrondmuziek iets zachter.” is softwarematig herkend als volumewijziging zonder nieuwe generatie. Live mediahergebruik is niet bewezen.

Doorlooptijden van intake tot download zijn niet gemeten, omdat de proef stopte bij de preflight.

## 8. Kosten en wallet

| Post | Waarde |
|---|---|
| Totale aanvullende providerkosten | $0 |
| Gereserveerd / nog niet gefactureerd | $0 |
| Resterend budget | $2,50 |
| Normale klantprijs in HC | geen catalogusprijs; start geblokkeerd |
| Werkelijke HC-afschrijving | 0 |
| Wallet vóór | 2356 HC centraal |
| Wallet na | 2356 HC centraal |
| Kosten vervolgopdracht | niet uitgevoerd |

## 9. Tests

- Prisma validate/generate: geslaagd, geen schemawijziging.
- Lint: 0 errors, 601 bestaande warnings.
- Build: geslaagd.
- Tests: **5969/5969**.

## 10. Vlaggen

| Vlag | Status |
|---|---|
| HISTORICAL_RENDER_DEPLOYMENT_RECOVERED | ja, bestaande Manual Deploy |
| WORKER_DEPLOYMENT_ROOT_CAUSE_IDENTIFIED | ja, Auto-Deploy Off |
| WORKER_DEPLOYMENT_FIXED | ja, worker `d340ba9e` |
| FRONTEND_DEPLOYED | ja, `d340ba9e`, `dpl_2LJyJXQyp2Bf11CBgrfkXyFmgsov` |
| WORKER_DEPLOYED | ja, `d340ba9e` |
| LIVE_VERSION_CONSISTENCY_VERIFIED | ja, SHA en contract gelijk |
| DEPLOYMENT_REGRESSION_PROTECTION_ADDED | ja, contractpoort; Auto-Deploy blijft Off |
| LIVE_PREFLIGHT_PASSED | nee, BLOCKED |
| HARD_PROVIDER_BUDGET_ENFORCED | SOFTWARE_VERIFIED, `$2,50`; geen live call |
| PROVIDER_COST_ESTIMATE_RECONCILED | ja, `$1,341` versus `$1,141` |
| CENTRAL_CHARACTER_RESOLVER_LIVE_VERIFIED | SOFTWARE_VERIFIED; live query `CHEFF` vindt productie-CHEFF |
| CHARACTER_LOCKS_REACH_PROVIDER | BLOCKED, geen providerrequest |
| CANONICAL_REFERENCES_REACH_PROVIDER | BLOCKED, geen providerrequest |
| APPROVED_MEDIA_REFERENCES_REUSED | BLOCKED |
| REALISTIC_VARIANT_CONTINUITY_VERIFIED | BLOCKED, variant ontbreekt op productie |
| REAL_PIXEL_CONTINUITY_VERIFIED | nee |
| FACE_CONTINUITY_MEDIA_VERIFIED | nee |
| WARDROBE_CONTINUITY_MEDIA_VERIFIED | nee |
| ACCESSORY_CONTINUITY_MEDIA_VERIFIED | nee |
| VIDEO_IDENTITY_DRIFT_QC_PASSED | nee |
| VOICE_CONTINUITY_MEDIA_VERIFIED | nee |
| LIPSYNC_MEASUREMENT_STATUS | UNMEASURED |
| LIPSYNC_OFFSET_MEASURED_MS | UNMEASURED |
| SILENT_SCENE_BEHAVIOR_MEDIA_VERIFIED | nee |
| ORIGINAL_LOGO_COMPOSITING_VERIFIED | assets HTTP 200; geen nieuwe montage |
| CLEAN_ENDCARD_MEDIA_VERIFIED | nee |
| REAL_MEDIA_QC_PASSED | nee |
| CUSTOMER_CHAT_FLOW_VERIFIED | BLOCKED, login vereist |
| CUSTOMER_HC_QUOTE_VERIFIED | BLOCKED, `PRICE_REQUIRED` |
| CUSTOMER_APPROVAL_FLOW_VERIFIED | BLOCKED |
| CUSTOMER_PRODUCTION_PROGRESS_VERIFIED | BLOCKED |
| CUSTOMER_PLAYBACK_VERIFIED | BLOCKED |
| CUSTOMER_DOWNLOAD_VERIFIED | BLOCKED |
| CUSTOMER_FOLLOW_UP_VERIFIED | SOFTWARE_VERIFIED, live niet uitgevoerd |
| FOLLOW_UP_MEDIA_REUSE_VERIFIED | SOFTWARE_VERIFIED |
| FOLLOW_UP_NEW_GENERATION_COUNT | 0, proef niet gestart |
| FOLLOW_UP_ADDITIONAL_PROVIDER_COST | $0 |
| PRIVATE_MEDIA_ACCESS_PRESERVED | ja, unauth 401/403 |
| WALLET_INTEGRITY_VERIFIED | ja, 2356 HC ongewijzigd |
| HC_DOUBLE_CHARGE_PROTECTION_VERIFIED | geen afschrijving in deze fase |
| COMPLETE_PROVIDER_COST_TRACKING | SOFTWARE_VERIFIED |
| CONTROLLED_PRODUCTION_TEST_EXECUTED | nee |
| CONTROLLED_PRODUCTION_TEST_PASSED | nee |
| FIRST_FINAL_VIDEO_DURATION | niet gemaakt |
| TOTAL_PRODUCTION_TIME | niet gestart |
| TOTAL_FOLLOW_UP_TIME | niet gestart |
| CUSTOMER_HC_PRICE | geen catalogusprijs |
| ACTUAL_HC_DEDUCTED | 0 |
| TOTAL_ADDITIONAL_PROVIDER_COST | $0 |
| PENDING_OR_RESERVED_PROVIDER_COST | $0 |
| REMAINING_PROVIDER_BUDGET | $2,50 |
| TESTS_PASSED | 5969 |
| TESTS_FAILED | 0 |
| CINEMATIC_TRANSFORMATION_READY | nee |
| READY_FOR_NEXT_PHASE | nee |

## 11. Advies volgende fase

Eerst de vier blockers sluiten. Daarna dezelfde 15 s CHEFF-proef binnen `$2,50`, via de echte klantflow, met gates A–F. Geen cinematografische film tot die reguliere productie mediaal is beoordeeld. Auto-Deploy op Render blijft een operationeel risico zolang Vercel wel automatisch deployt; de contractpoort voorkomt stille incompatibele jobs, maar niet dat de worker achterblijft.
