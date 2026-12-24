# Studio — fase 5.73D END-TO-END CHARACTER CONTINUITY & PRODUCTION QUALITY VALIDATION

Datum: 24 december 2026.  
Uitgangspunt: fase 5.73C, commit `39116310`.  
Geen nieuwe betaalde AI-generatie in deze fase.

## 1. Oorzaken die nog openstonden

5.73C zette de centrale lock op de live route. Andere routes bleven de lock omzeilen of lazen personages nog op naam.

Bewezen gaten:

1. Live productie zocht personages op naam. `CHEFF Realistisch` kon de oorspronkelijke ID missen.
2. Varianten hadden geen stabiele parent-ID. Alleen een naamachtervoegsel.
3. Storyboard-UPC stuurde `assembledPrompt` zonder de centrale lock.
4. De orchestrator zette alleen `defaultClothing` in de identiteitstekst.
5. Look-order, scèneplaten en comedyplaten stuurden hun eigen prompt.
6. Continuïteit hergebruikte de vorige plaat, ook als die was afgekeurd.
7. Stemkeuze liep via sprekersnaam, niet via character-ID.
8. Onbekende providerkosten werden in de live som als `$0` behandeld.
9. Lipsync-offset bleef ongemeten.
10. Versies 2 en 4 van 5.73B blijven foute pixels.

## 2. Wat is hergebruikt

- `StudioCharacter`-velden: kleding, accessoires, appearance, continuityNotes, identityStrength, voiceLock, referenceNotes.
- Centrale lock uit 5.73C: `studio-character-production-lock.ts`.
- Bestaande wardrobe, identity prompt, officiële stemmen, speaker binding, officiële logo-overlay.
- Bestaande QC: `studio-real-media-qc.ts`, 5.73B-fixtures v2/v4.
- Geen parallel character-systeem. Parent-ID staat in bestaande velden: `[identity:parent:<id>]` en `variant-lock:<id>`.

## 3. Wat is aangesloten

- Centrale resolver: ID eerst, daarna naam. Variant erft locks van de parent.
- Live productie matcht shots via de resolver, stuurt canonieke portretten eerst, en gebruikt alleen goedgekeurde of reeds afgeronde platen als continuïteit.
- Storyboard-UPC, orchestrator, look-order, scèneplaten, comedyplaten en gated herstel krijgen dezelfde lockprompt.
- Nieuwe stijlvarianten slaan de parent-ID op. Het origineel blijft staan.
- Officiële stemmen volgen parent- of character-ID.
- Cinematic transformation plant dezelfde lock en start geen betaalde film.
- Coverage-contract en regressietests dwingen nieuwe routes om de resolver of lock te importeren.
- QC onderscheidt software, prompt, providerrequest en media. Een softwarepass is geen mediapass.

## 4. Providerbeperkingen

- `gpt-image-2` krijgt portretbytes plus lockprompt. `input_fidelity` bestaat niet.
- Vidu img2video krijgt alleen de invoerplaat.
- Vidu lipsync krijgt een gezichtsuitsnede, geen garderobe.
- Extra identiteitsbeelden naar Vidu zijn niet geïmplementeerd, omdat de provider die parameters niet accepteert.

## 5. Productieroute coverage

| Route | Resolver | Verificatie |
|---|---|---|
| Live klantproductie | ID-resolver + lock | SOFTWARE_VERIFIED |
| Generieke planner | lockprompt | PROMPT_VERIFIED |
| Storyboard scènebeeld | lock op UPC en fallback | SOFTWARE_VERIFIED |
| UPC-orchestrator | lock in identity | PROMPT_VERIFIED |
| Preset / foto-naar-video | motion lock | PROMPT_VERIFIED |
| Variantrecord | parent-ID + inherited locks | SOFTWARE_VERIFIED |
| Look-order | lock op KEEP-prompt | SOFTWARE_VERIFIED |
| Scèneplaten | series lock | SOFTWARE_VERIFIED |
| Comedyplaten | geladen CHEFF/Rasta-lock | SOFTWARE_VERIFIED |
| Plaatherstel | lockprompt | SOFTWARE_VERIFIED |
| Cinematic plan | lockprompt, unpaid | SOFTWARE_VERIFIED |
| Stem / lipsync | ID-stem; offset ongemeten | UNMEASURED |
| Montage / eindkaart | officiële overlay | MANUAL_REVIEW_REQUIRED |
| Vervolgchat | hergebruik, geen beeldregen | SOFTWARE_VERIFIED |

## 6. Productieproefplan — nog niet starten

Personage: bestaande CHEFF en bestaande `CHEFF Realistisch`. Geen nieuwe variantconversie.

| Onderdeel | Aantal | Raming |
|---|---:|---:|
| Scènes | 3 | — |
| Duur | 15 s, 9:16 | — |
| Nieuwe platen | 3 | $0,12 |
| Nieuwe videoclips | 3 × 5 s 1080p | $0,975 |
| Stemcalls | 2 | ~$0,01 |
| Lipsync | 2 | in Vidu-raming, 5.73B-project ~$1,50 Vidu totaal |
| Vision-QC | 3 | $0,036 |
| Vervolg: muziek zachter | 0 nieuwe generatie | $0 |
| Verwacht totaal | — | ~$1,40 tot $1,80 |
| Voorgesteld hard plafond | — | **$2,50** |

Acceptatie: zelfde gezicht, kleding en accessoires in alle scènes; consistente stem; sprekende mond alleen bij de spreker; stille eindkaart met dichte mond; officiële eindkaart zonder getekend logo; downloadbare montage; vervolg hergebruikt beeld.

Stop: kostenplafond, QC-fail op identiteit of kleding, ontbrekende referentie, onbekende kost, of providerfout.

De betaalde proef start pas na expliciete toestemming.

## 7. Vlaggen

| Vlag | Stand |
|---|---|
| EXISTING_CHARACTER_ARCHITECTURE_REUSED | ja |
| HISTORICAL_CHARACTER_IMPLEMENTATIONS_AUDITED | ja |
| ALL_PRODUCTION_ENTRYPOINTS_INVENTORIED | ja |
| CENTRAL_CHARACTER_RESOLVER_ENFORCED | ja, software |
| CHARACTER_LOCK_BYPASS_PREVENTED | ja voor de geïnventariseerde routes |
| CHARACTER_VARIANT_INHERITANCE_VERIFIED | ja, software en parent-ID |
| ALL_PRODUCTION_ROUTES_CONNECTED | ja voor de matrix; geen nieuwe pixels |
| PROVIDER_REQUESTS_VERIFIED | codepad ja; geen nieuwe live providercall |
| PROVIDER_LIMITATIONS_DOCUMENTED | ja |
| APPROVED_MEDIA_REFERENCE_REUSE_VERIFIED | software |
| SCENE_TO_SCENE_CONTINUITY_CONNECTED | software |
| CUMULATIVE_IDENTITY_DRIFT_PROTECTION | canoniek portret blijft eerst |
| MULTI_CHARACTER_CONTINUITY_VERIFIED | software, speaker binding |
| VOICE_LOCK_CONTINUITY_VERIFIED | software, ID-stem |
| LIPSYNC_MEASUREMENT_STATUS | UNMEASURED |
| SILENT_SCENE_BEHAVIOR_VERIFIED | prompt/QC ja; v2 blijft proven fail |
| ORIGINAL_LOGO_COMPOSITING_VERIFIED | montagepad ja; geen nieuwe productie |
| CLEAN_ENDCARD_MEDIA_VERIFIED | nee |
| REAL_MEDIA_QC_VERIFIED | fixtures v2/v4 blijven proven fail |
| FOLLOW_UP_MEDIA_REUSE_VERIFIED | software |
| JOB_RECOVERY_CONTINUITY_VERIFIED | stale-job 90 s, bestaande persist |
| PRIVATE_MEDIA_ACCESS_PRESERVED | ja |
| HC_DOUBLE_CHARGE_PROTECTION_VERIFIED | bestaande reuse; geen nieuwe afschrijving |
| COMPLETE_PROVIDER_COST_TRACKING | onbekend blijft null, niet $0 |
| FRONTEND_DEPLOYED | ja, `0b63dd40`, `dpl_2bVkMEA1rorVbpLyB3Cs1e77V28r` |
| WORKER_DEPLOYED | nee, geen Render-credentials; worker blijft `58040c9f` |
| LIVE_VERSION_CONSISTENCY_VERIFIED | nee, frontend en worker verschillen |
| LIVE_SMOKE_TESTS_PASSED | health en homepage HTTP 200; geen betaalde flow |
| REAL_PIXEL_CONTINUITY_VERIFIED | nee |
| CONTROLLED_PRODUCTION_TEST_READY | plan klaar |
| CONTROLLED_PRODUCTION_TEST_EXECUTED | nee |
| CINEMATIC_TRANSFORMATION_READY | plan klaar, film niet gemaakt |
| TESTS_PASSED | 5962/5962 |
| TESTS_FAILED | 0 |
| TOTAL_ADDITIONAL_PROVIDER_COST | $0 |
| PROPOSED_NEXT_TEST_COST_CAP | $2.50 |
| READY_FOR_PAID_VALIDATION_APPROVAL | plan klaar; wacht op toestemming |
