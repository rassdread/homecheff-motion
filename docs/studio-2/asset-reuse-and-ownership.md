# Hergebruik en eigendom

Geen nieuwe opslagarchitectuur. Dit bestand beschrijft de huidige grenzen.

## Vier scopes

| Scope | Wat erin hoort | Huidige steun |
|---|---|---|
| Systeem, gedeeld | Alleen materiaal met vastgelegde rechten voor platformopslag en herdistributie | 55 CC0-tracks in de muziekregistry, catalogus standaard uit |
| Klant, privé | Uploads, personages, stemmen, merk, concepten | `ownerId` op de studiomodellen |
| Project | Productie en versies | `AnimationProject.ownerId`, `StudioCreativeProject.ownerId`, `sourceProjectId` voor een conceptkopie |
| Onbekende rechten | Provideroutput, marketplace-producten, uploads zonder licentierecord | Nooit automatisch gedeeld |

Een technisch gelijk bestand mag nooit het bestand van een andere klant tonen. De isolatietest op `homecheff_phase4d1` bevestigde dat: klant B kreeg `NOT_FOUND` op het project van klant A en zag alleen het eigen personage.

## Wat hergebruik vandaag wel en niet doet

| Mechanisme | Staat |
|---|---|
| Zelfde klant, bestaand project openen | Ja, op `/studio/app/projects/[id]` |
| Ander account, zelfde project-URL | Geweigerd: “Dit project hoort niet bij dit account.” |
| Library-zoeken en favorieten op de server | API bestaat, Studio 2-scherm gebruikt die nog niet |
| Prompt- of audiogelijkenis als automatisch hergebruik | Nee. Zelfde tekst is geen vervangbare stem. Zelfde prompt is geen vervangbaar beeld. |
| Content-hash op `StudioLibraryAsset` | Geen veld in `schema.prisma` |
| Hash op de muziekregistry | `sourceFileHash` en `storedMasterHash` staan op de 55 tracks |
| Browserresten bij accountwissel | `clearStudioIdentityBoundClientResidue` wist wizard, editor, foto-video-concepten, presetfavorieten en `hc-draft-name-*` |
| Thema en taal | Blijven op het apparaat. Dat is geen klantdata. |

## Verwijderen en quota

Een klantverwijdert een library-asset via de bestaande delete-route. Gedeelde systeembestanden mogen niet verdwijnen omdat één klant ze niet meer gebruikt. Quota hoort bij `StudioStorageObject` van die klant, niet bij een bestand dat het platform zelf bezit.

Verlopen media-URL's en herstel zijn niet opnieuw gebouwd. Ontbrekende blobs blijven een gat tot de bestaande storagelaag ze terugvindt.

## Wat later mag, zonder nieuw grootboek

1. Studio 2 laat de bestaande library-API zien, gefilterd op `ownerId`.
2. Gedeelde muziek alleen als de registryrechten en het echte bestand kloppen, en de catalogusvlag bewust aan gaat.
3. Deduplicatie pas met een hash die eigendom en licentie meeneemt. Zelfde bytes van twee klanten blijven twee privéverwijzingen, tenzij het recht op delen vaststaat.
