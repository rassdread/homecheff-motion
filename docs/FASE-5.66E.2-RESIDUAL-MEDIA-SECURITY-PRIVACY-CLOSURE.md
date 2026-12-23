# Fase 5.66E.2 — Residual media security & privacy closure

Datum: 23 december 2026.  
Repo: `/Users/sergioarrias/HomeCheffProjects/homecheff video ai`.  
Frontend live: `42948ef0496a9d0fb678b54e89562e423f741258`.  
Worker live: `58040c9f69bcd743fa3fc6f766db785feed7dec5`.  
Fase 5.67 is niet gestart.

Dit document bevat geen URL’s, tokens of accountgeheimen. Nieuw geïdentificeerde publieke privébestanden staan als interne ID’s in `docs/fase566e2-revocation-manifest.json`. Intrekking daarvan wacht op eigenaarsgoedkeuring.

De geslaagde migratie en intrekking van 1.233 bestanden is niet opnieuw uitgevoerd.

## Restinventaris

Publieke store: 6069. Private store na deze fase: 1607.  
Niet-gerefereerde restbestanden: 5968.

De eerdere 3240 historische kandidaten zijn 3159 unieke bestanden geworden, omdat 81 bestanden inmiddels als productieverwijzing buiten het 5.66D-register herkenbaar zijn.

| Categorie | Uniek | Bytes | Herkomst | Eigenaarschap | Afhankelijkheid | Publiek | Privacyrisico | Afhandeling |
|---|---:|---:|---|---|---|---|---|---|
| Historische privémedia-kandidaat | 3159 | 1.755.663.234 | `studio/`, `motion/`, `uploads/`, `videos/`, `production/`, `editor/` | 315 bevestigd, 2 zonder actuele eigenaar, 2842 onbekend | Geen huidige register- of DB-URL | Ja | Hoog tot onbekend | Bevestigde privébestanden gekopieerd; rest laten staan |
| Onbekend eigenaarschap, eerdere restklasse | 29 | 95.828.084 | Root- en `affiliate-media`-bestanden, testbeelden | Geen eigenaar in pad of register | Geen productieverwijzing | Ja | Onbekend | Niet verwijderen, niet als openbaar behandelen |
| Tijdelijk | 50 | 70.189.556 | `staging-proof`, `px4a-export`, `full-studio-cert`, `test` | Geen klanteigenaar | Geen huidige leftover-verwijzing; 28 `staging-proof`-bestanden elders nog wel gerefereerd | Ja | Laag tot middel | Laten staan tot aparte opruimgoedkeuring |
| Gedeeld geblokkeerd | 3 | 89.821 | Motion-thumbnails | `legacy-owner` en `cmoez6kkh0000lb04f9emsa5f` | Twee afgeronde projecten | GET 200 | Hoog | Geen extra rechten; laten staan |
| Ontbrekend motion | 3 | 0 in store | Oude publieke final-URL’s | `cmoez6kkh0000lb04f9emsa5f` | Projectrecord verwijst nog naar 404 | 404 | Integriteit, geen nieuw lek | Versies/exports bewaard; geen nieuwe render |

## Definitieve splitsing van de 3159 kandidaten

| Klasse | Aantal | Toelichting |
|---|---:|---|
| Aantoonbaar privé | 268 | Eén levende eigenaar via pad, project, personage of storage key |
| Afgeleide media | 47 | Thumbnail, preview, poster of vergelijkbare afgeleide van een bevestigde eigenaar |
| Verweesd historisch | 2 | Alleen `legacy-owner`, geen bruikbare actuele klanttoegang |
| Onbekend eigenaarschap | 2842 | Geen eenduidige levende eigenaar; 42 bestanden met niet-herleidbare pad-ID’s horen hierbij |
| Tijdelijk binnen kandidaten | 0 | Tijdelijke prefixes blijven een aparte klasse |
| Aantoonbaar openbaar binnen kandidaten | 0 | Openbare prefixes blijven een aparte klasse |

Bevestigde eigenaren van de 315 leftover-bestanden: admin-sessie, Steve, `cmoez6kkh0000lb04f9emsa5f`, `cmqj9b4rt0000lb04otsiu32e`, `cmsl44gjp0000l304fzp0fuhn`.

Aantoonbaar openbaar blijft 2730: workplace-, recipe-, profile-, garden-, delivery-, product-, avatar- en muziekbestanden.

## Private kopieën

364 bestanden zijn naar private opslag gekopieerd en gecontroleerd op grootte, SHA-256, anonieme weigering, geautoriseerde read en Range:

- 315 bevestigde leftover privé- en afgeleide bestanden → `migrated/fase566e2/{id}`
- 47 gerefereerde bestanden buiten het register met één levende eigenaar → dezelfde private migratieroute
- 2 bestanden zonder actuele eigenaar → `quarantine/fase566e2/{id}` zonder klantroute

Resultaat: 364/364. Publieke bronnen zijn blijven staan. Productieverwijzingen zijn niet omgeschakeld. Er is geen automatische klanttoegang tot de quarantainekopieën.

Onbekende bestanden zijn niet gekopieerd en niet verwijderd.

## Gedeelde bestanden

De drie ID’s `7bb6aaefc3169161`, `9affec0f9fd2afc6` en `30d1bff04241fa00` zijn motion-thumbnails. Ze horen bij project `cmpd4kb0s000dju04bt678wkk` van `cmoez6kkh0000lb04f9emsa5f` en project `cmpd5i3hg00012js1cj2zcrjy` van `legacy-owner`. Beide projecten bestaan en zijn afgerond. Beide accounts bestaan. Er zijn geen extra projectrechten verleend. De bestanden blijven publiek bereikbaar en geblokkeerd voor migratie.

## Ontbrekende bestanden

| ID | Project | Oude URL | Beschikbare vervanging |
|---|---|---|---|
| `64ab1f667034bfcb` | `cmpwj6err0001l404vonqmj5x` | 404 | Versie 1 en export, SHA-256 gelijk, private Range 206. Een sibling publiek final-bestand heeft dezelfde hash. |
| `88495d277e7dad4c` | `cmpe427ru0001jv04wro9bjed` | 404 | Alleen de private export, Range 206. Geen versie. Sibling final is een ander bestand. |
| `41d323b88918c1df` | `cmper1j0i0001i1042shpmgkw` | 404 | Private export en sibling publiek final, SHA-256 gelijk. |

Er is geen lokale backup van de ontbrekende ID’s. Projectrecords zijn niet herschreven. Er zijn geen nieuwe renders gemaakt.

## Downloadfix

Twee Steve-bibliotheekitems gaven HTTP 500 door een em-dash in de titel. De gedeelde helper zet nu een ASCII-fallback plus `filename*=UTF-8''…` volgens RFC 6266. Gecontroleerd: em-dash, accenten, aanhalingstekens, emoji, Nederlandse en internationale tekens, padtekens en header-injectie.

Live na deploy, Steve-sessie:

- `cmxgyrnt60001dh8wtvwc7vql`: GET 200, download 200, Range 206
- `cmxgyrnuk0003dh8wlcgybdql`: GET 200, download 200, Range 206
- Content-Disposition bevat `filename*` en blijft ByteString-veilig
- Resterende 500-fouten: 0

## Live controle

- Admin en Steve: home `Wat wil je maken?`, geen QC op lege home
- Drie beschermde afleveringen: 200, versies 8/11/32
- Officiële portretten admin 4/4, Steve 4/4
- Cross-account Steve-bibliotheek via admin: 404
- Anonieme bibliotheekmedia: 401
- UI-baseline van het Studio-hoofdscherm behouden

## Wat open blijft

Studio is niet privacy-ready voor commerciële gebruikers. Publieke privébestanden, onbekende restbestanden, drie gedeelde bestanden en drie kapotte historische verwijzingen blijven open. Het definitieve restvoorstel staat in `docs/FASE-5.66E.2-FINAL-LEFTOVER-PROPOSAL.md`.

## Statusvelden

- RESIDUAL_MEDIA_INVENTORY_COMPLETE: yes
- CONFIRMED_PRIVATE_FILES: 315 leftover + 47 gerefereerd buiten register
- CONFIRMED_PUBLIC_FILES: 2730
- UNKNOWN_OWNERSHIP_FILES: 2871 leftover + 51 gerefereerd zonder eigenaar
- TEMPORARY_FILES: 50
- PRIVATE_ARCHIVE_FILES: 364
- REMAINING_PUBLIC_PRIVATE_FILES: 3339 niet-aantoonbaar-openbare publieke restanten, inclusief 3 gedeelde bestanden
- BLOCKED_SHARED_FILES: 3
- MISSING_FILES: 3
- CONTENT_DISPOSITION_FIXED: yes
- STEVE_DOWNLOAD_ERRORS_REMAINING: 0
- FINAL_REVOCATION_MANIFEST_READY: yes
- OWNER_APPROVAL_REQUIRED: yes
- ALL_THREE_EPISODES_PRESERVED: yes, versies 8/11/32
- UI_BASELINE_PRESERVED: yes
- TESTS_PASSED: 5903
- TESTS_FAILED: 0
- FRONTEND_DEPLOYED: yes
- PRODUCTION_SHA: `42948ef0496a9d0fb678b54e89562e423f741258`
- INFRASTRUCTURE_COST: bestaande blob list/get/put voor 364 private kopieën; geen nieuwe renders
- TOTAL_HC_CONSUMED: 0
- TOTAL_ADDITIONAL_AI_PROVIDER_COST: 0
- STUDIO_PRIVACY_READY_FOR_COMMERCIAL_USERS: no
