# Personage voorbereiden — huidige stand

Model: `StudioCharacter` in `prisma/schema.prisma`. Service: `src/server/studio/studio-character-service.ts`. Klantroute: `/studio/characters`. API: `/api/studio/characters`.

## Wat één keer opgeslagen kan worden

Deze velden bestaan al. Invullen is metadata of een eigen upload, zonder nieuwe provideropdracht:

| Onderdeel | Veld | Kosten in deze audit |
|---|---|---|
| Naam, rol, beschrijving | `name`, `role`, `description` | Geen HC |
| Portretverwijzing | `referenceImageUrl`, `referenceStorageKey` | Geen HC voor het veld. Een gegenereerd portret is een aparte betaalde actie. |
| Kleding en accessoires | `defaultClothing`, `defaultAccessories` | Geen HC |
| Uiterlijk en continuïteit | `appearanceMemory`, `identityStrength`, `continuityStrength` | Geen HC |
| Stemkoppeling | `voiceProvider`, `voiceProfile`, `voiceLanguage`, `voiceLock` | Geen HC tot er echt een stem wordt gemaakt |
| Uitspraak en notities | `voiceNotes`, `performanceNotes` | Geen HC |
| Mondposities | `mouthClosedAssetUrl` en small/medium/wide | Velden bestaan. Leeg betekent niet dat een vorm is gemaakt. |
| Systeemfiguur | `isSystemCharacter` | Alleen voor gereserveerde HomeCheff-figuren, niet voor klantdata |

Een lokaal testpersonage in `homecheff_phase4d1` gebruikt `/favicon.ico` als verwijzing. Dat is geen echt portret en geen generatie.

## Wat nog niet klaarstaat

- Geen automatische betaalde voorbereiding bij opslaan.
- Geen uitgevoerde viseme- of mondpakketprijs. Een eerder genoemd pakket van 84 HC is een voorstel voor één pose, geen catalogusprijs voor elk personage.
- `src/server/facial/` staat ongecommit en hoort niet bij deze fase. Later aansluiten kan op het bestaande personagemodel, zonder een tweede bibliotheek.
- De providerregistry markeert ElevenLabs als `planned`, terwijl er wel voice-routes in de app staan. Productieverbinding is hier niet gecontroleerd.
- CHEFF, Rasta, DESIGNER en andere vaste figuren zijn geen rijen die deze audit heeft aangemaakt of gegenereerd.

## Wat een klant later zonder ontwikkelaar zou doen

1. Personage aanmaken op het bestaande scherm.
2. Eigen foto of goedgekeurd portret koppelen.
3. Kleding, stemtaal en notities opslaan.
4. Mondvormen pas starten als een losse, bevestigde betaalactie bestaat.

Tot die actie bestaat, blijft voorbereiding beperkt tot metadata en bestanden die de klant al heeft.
