# Studio 2 bibliotheek — indeling en volgorde

Nog niet bouwen. Dit is het plan na de inventaris.

## Zes groepen

De voorgestelde groepen passen op wat er al is. Dieper dan één laag is niet nodig op de telefoon.

1. **Personages** — bestaand `/studio/characters`. Detail: uiterlijk, kleding, stem. Uitdrukkingen pas als er echte varianten zijn.
2. **Mijn media** — foto, video, upload. Bestaand `/studio/assets` en library-API. Geen aparte technische families op het eerste scherm.
3. **Muziek en geluid** — CC0-registry als die aan staat, plus eigen audio. Stemmen blijven bij het personage, niet als een tweede hoofdgroep.
4. **Locaties en objecten** — `/studio/locations`, `/studio/worlds`, `/studio/props`. Werelden en props staan nu niet op de Studio 2-bibliotheek.
5. **Mijn merk** — API `brand-kits`. Nog geen Studio 2-scherm.
6. **Presets** — bestaand `/studio/app/presets`. Favorieten op de server gebruiken, niet alleen `localStorage`.

Het eerste scherm blijft de zes kaarten. Zoeken, afspelen en uploaden komen op het detail, niet op een lijst van alle databasetypes.

## Vanuit een creatie

| Voorbeeld | Nu | Nog nodig |
|---|---|---|
| Rode loper, bestaand personage | De ervaring vraagt nog een foto. Personage en preset zijn niet gekoppeld. | Portret van het eigen personage kiezen. Geen tweede upload als de verwijzing bruikbaar is. Geen nieuwe generatie voor die keuze. |
| Zelf scoren, personage plus stadion | Twee rollen bestaan als losse modellen. | De keuze mag geen start- en eindbeeld van een transformatie worden. |
| Comedy met vaste figuren en een tuin | Geen vaste CHEFF/Rasta-rijen in deze audit. Locaties bestaan als model. | Eerst eigen of systeempersonage, dan locatie. Stem alleen als die al op het personage staat. |
| Zakelijke video | Brand-kit-API bestaat, niet in de creatiestroom. | Merk, presentator en muziek als drie keuzes. Muziek alleen uit toegestane bron. |
| Dagelijks hergebruik | Preset opent de ervaring. Serverfavoriet is niet het Studio 2-favoriet. | Een preset bewaart verwijzingen, geen kopie van andermans bestand. |

Offertes blijven de bestaande prijsacties. Een keuze uit de bibliotheek start geen generatie.

## Volgorde

| Stap | Bestaand hergebruiken | Echt nieuw | Schema | Geld |
|---|---|---|---|---|
| 4F.2A Navigatie en keuze | Library-pagina, search-API, owner-filter | Studio 2-lijst en detail, geen nieuwe database | Nee | Geen |
| 4F.2B Personages | Character-service en route | Koppeling naar rode loper en andere presets | Nee, tenzij een preset een characterId moet bewaren | Alleen als de klant later een beeld laat maken |
| 4F.2C Media | Assets-API en storage | Eén mediascherm in plaats van losse legacy-pagina's | Nee | Geen voor tonen |
| 4F.2D Audio | CC0-registry, voice-velden op het personage | Pilot pas na bestandscontrole. Freesound/Artlist niet aanzetten | Nee | Een nieuwe generatie blijft de bestaande HC-actie |
| 4F.2E Locatie, prop, merk | Bestaande routes en brand-kit-API | Zichtbaar maken in Studio 2 | Nee | Geen |
| 4F.2F Hergebruik en dedup | `ownerId`, projectversies, muziekhashes | Hash op library-assets, zonder andermans bestand te tonen | Ja, later, apart besluit | Besparing is het vermijden van een tweede providerverzoek. Factuurbedrag is UNKNOWN. |

## Besparing, zonder verzonnen bedragen

Een opgeslagen track, portret of locatie voorkomt een nieuwe `music_generation`, `sfx_generation` of beeldactie. De mapping bevat schattingen in USD en geen gefactureerde kosten. Bij 10, 100 of 1.000 producties is de vermeden provideropdracht het mechanisme. Opslag, worker en licentie blijven kosten en zijn hier UNKNOWN. Promotietegoed is geen omzet.

## 4F.2A vastgezet

De Studio 2-bibliotheek staat op `/studio/app/library`. Zes groepen lezen de bestaande APIs. Een keuze bewaart `{ kind, id, role }` en maakt geen nieuw bestand. De offertelogica is ongewijzigd. Een bibliotheekverwijzing start geen productie en reserveert geen HC. Deduplicatie en personagevoorbereiding blijven latere fasen. De CC0-catalogus blijft uit.

## Acceptatie voor 4F.2A, later

- Zes groepen op 390 px, zonder horizontale scroll.
- Alleen eigen assets, gecontroleerd met de twee lokale testklanten.
- Geen providerverzoek bij openen of kiezen.
- Thema en taal blijven apparaatvoorkeuren.
