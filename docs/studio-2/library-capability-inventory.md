# Studio 2 bibliotheek — wat er al is

Onderzoek op `main` na commit `826200eb`. Geen nieuwe bibliotheek gebouwd. Een datamodel is geen klantfunctie.

## Huidige klantingang

`src/app/studio/app/library/page.tsx` toont vijf kaarten naar bestaande schermen:

| Kaart | Route | Status |
|---|---|---|
| Personages | `/studio/characters` | Bestaand scherm, oudere schil |
| Media | `/studio/assets` | Bestaand scherm |
| Presets | `/studio/app/presets` | Studio 2, catalogus via `getAllMotionActionPresets()` |
| Locaties | `/studio/locations` | Bestaand scherm |
| Foto naar video | `/studio/photo-video` | Bestaand scherm |

Werelden (`/studio/worlds`), props (`/studio/props`), brand kits en de library-API zitten niet op dit scherm.

## API die al bestaat

Onder `src/app/api/studio/library/`:

- `assets`, `assets/[assetId]`, `versions`, `usage`, `delete`
- `search`, `collections`, `favorites`, `relations`, `prompt-presets`, `brand-kits`, `sync`

Eigenaar is `ownerId` op `StudioLibraryAsset`, `StudioCreativeProject`, `StudioCharacter`, `StudioLocation`, `StudioProp`, `StudioWorldProfile`, `StudioBrandKit`, `StudioFavorite`. Admin ziet in `listStudioCharacters` alle personages; een gewone klant alleen de eigen rijen.

## Catalogi, herteld

| Bron | Aantal in code | Betekenis |
|---|---|---|
| `src/lib/studio-prompt-matrix/experience-ids.ts` | 25 ids | Canonieke ervaringen, geen 67 |
| `motion-action-presets.ts` | 36 `id:`-regels plus spread van het uitgebreide bestand | Klantcatalogus is `PRESETS` |
| `motion-action-presets-expanded.ts` | 96 `id:`-regels | Extra definities, niet automatisch een apart scherm |
| `src/data/free-music/registry.json` | 55 tracks | Zie het audiobestand |

Een eerdere telling van 226 presets en 67 ervaringen komt niet overeen met deze bronnen.

## Classificatie per groep

| Groep | Oordeel |
|---|---|
| Personages | EXISTING, REQUIRES_UI_MIGRATION. Route en Prisma-model bestaan. |
| Foto's en video | PARTIALLY_REUSABLE. Uploads, storyboardbeelden, animation projects en library-assets bestaan naast elkaar. |
| Stemmen | PARTIALLY_CONNECTED. ElevenLabs-code en voice-routes bestaan. De providerregistry zet `elevenlabs` op `planned`. |
| Muziek | EXISTING als registry, HIDDEN tot de catalogusvlag aan staat. Zie licentiebestand. |
| Geluidseffecten | REQUIRES_INTEGRATION. Freesound en Artlist staan in de registry als `planned`. |
| Werelden en locaties | EXISTING, HIDDEN_IN_LEGACY_UI. Werelden ontbreken op de Studio 2-bibliotheek. |
| Props en producten | EXISTING, HIDDEN_IN_LEGACY_UI. |
| Merk | EXISTING als API `brand-kits`, MISSING op het Studio 2-scherm. |
| Presets | EXISTING in Studio 2. Favorieten in de browser zijn apparaatgebonden en worden gewist bij een andere klant. Serverfavorieten bestaan via `/api/studio/library/favorites`. |
| Scripts en storyboards | EXISTING op `/studio/storyboards`, niet in de Studio 2-bibliotheek. |

## Opslag en geld

`StudioStorageObject` hoort bij `StudioAccount`. Verwijderen van een library-asset gaat via de delete-route, niet via een nieuw systeem. Financiële mutaties horen bij de bestaande HC-acties (`music_generation`, `sfx_generation`, `voice_generation`) in `studio-action-cost-mapping.ts`. Gefactureerde providerkosten staan daar niet als betaalde factuur.
