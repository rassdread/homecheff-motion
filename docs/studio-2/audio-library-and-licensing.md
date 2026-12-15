# Audio, muziek en licenties

Geen tracks gedownload, geen accounts aangemaakt, geen previews gegenereerd.

## Muziekregistry

Bron: `src/data/free-music/registry.json`.

| Meting | Waarde |
|---|---|
| Tracks | 55 |
| Licentieklasse | CC0, “CC0 1.0 Universal”, alle 55 |
| Commercieel gebruik in de registry | `commercialUseAllowed: true`, alle 55 |
| Bewerken | `modificationAllowed: true`, alle 55 |
| Zelfstandig herverdelen | `standaloneRedistributionAllowed: true`, alle 55 |
| Share-alike | `false`, alle 55 |
| Preview-sleutel en hash | Gezet op alle 55 |
| Duur ingevuld | 5 van 55 |
| Stemming | Alleen `neutral` |
| CC-BY | `ccByDecision: DEFER` |

De catalogus is standaard uit: `isStudioFreeMusicCatalogEnabled()` en de pilotvlag in `src/lib/free-music/flag.ts` vallen terug op `false`. Een klant ziet deze tracks dus niet zomaar. De registry bewijst de rechtenclaim in data, niet dat elk audiobestand lokaal is afgespeeld.

## Providers

| Bron | Code | Registry-status | Oordeel |
|---|---|---|---|
| ElevenLabs stem, muziek, sfx | Routes en `studio-action-cost-mapping.ts` | `planned` | PARTIALLY_CONNECTED. Live gebruik niet gecontroleerd. |
| Interne CC0-registry | `free-music` | Catalogus uit | CONNECTED als data, UNAVAILABLE voor de klant tot de vlag bewust aan gaat. |
| Freesound | `studio-provider-registry.ts` | `planned` | PLANNED |
| Artlist | zelfde registry | `planned` | PLANNED |
| Suno, Udio | zelfde registry | `planned` | PLANNED |

## Wat privé blijft

Eigen opnamen, gekloonde stemmen, uitgesproken namen en geüploade muziek zonder een licentierecord. Die horen bij `ownerId`. Ze worden niet platformbreed hergebruikt.

## Wat onbekend blijft

- Of de 55 previewbestanden echt op schijf of in blob staan voor elke track.
- Elke ElevenLabs- of andere provideroutput. Commercieel gebruik in een video is niet hetzelfde als ruwe herdistributie.
- CC-BY-materiaal, zolang `ccByDecision` op DEFER staat.
- Freesound- en Artlist-voorwaarden, want er is geen gekoppelde collectie.

## Latere aankoop, zonder nu iets te kopen

1. Eerst de 55 CC0-tracks controleren op echt bestand en duur, en pas daarna de catalogusvlag voor een pilot aanzetten.
2. Nieuwe muziek of sfx alleen inkopen als het contract opslag, commercieel gebruik in klanvideo's en het verbod of de toestemming op ruwe download dekt.
3. Gegenereerde stemmen bewaren per personage van die klant, niet in een gedeelde stemmenkast.
