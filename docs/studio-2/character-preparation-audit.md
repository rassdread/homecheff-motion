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

## 4F.2B vastgezet

De Studio 2-pagina `/studio/app/library/personages` gebruikt het bestaande `StudioCharacter`-record. Een personage bewaart één hoofdportret, kledingtekst, een optionele extra foto in `referenceNotes`, een bestaand stemprofiel en een uitspraakregel `uitspraak: geschreven = gesproken`. De geschreven regel blijft de zichtbare tekst. Er is geen aparte variantentabel: een andere look voor één video blijft in de sessie, en alleen een bewuste actie wijzigt de standaardkleding.

Een opgeslagen lokaal portret kan de bestaande creatieve testketen in als bronbeeld. Een omgeving of een tweede personage start die keten niet, zodat een stadion geen personage wordt. De offerte blijft de bestaande prijs. Bevestigen op deze machine gebruikt de lokale fixture-ledger en de lokale worker, geen echte provider. Mondvormen blijven velden. Vier gevulde URL's betekenen niet dat lipsync is goedgekeurd. Het pakket van 84 HC blijft uit.

## 4F.2B.1 vastgezet

Varianten staan in `appearanceMemory` achter `[identity:looks]`. Referenties gebruiken het bestaande bundel `[identity:refs]` met rollen `face`, `outfit` en `style`. Kapsel en accessoire delen de rol `style` en blijven uit elkaar door hun label. Een variant hoort bij hetzelfde personage.

De historische functie `characterGenerationReferences` blijft de bron. `buildViduImageToVideoRequestBody` stuurt één plaat. Een kleding- of kapsel-URL komt in de instructie en niet als tweede Vidu-beeld. `reference2video` blijft uit. Een promptregel is een opgeslagen voorkeur, geen gemeten gelijkenis.

De identiteitslock uit `motion-identity-lock.ts` en de comedy-plaat uit `comedy-plate-sources.ts` blijven bestaan. De comedy-plaat stuurt referenties naar de beeldbouwer, niet naar Vidu. Die route is niet opnieuw aangeroepen.
