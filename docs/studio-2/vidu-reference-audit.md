# Vidu-referenties, route en prijs (fase 4F.2B.2)

Gecontroleerd op 15 december 2026. Geen providerverzoek is uitgevoerd. Accounttoegang is niet getest.

## Historische reconstructie

Er is geen commit die een Vidu-body met `subjects` of `POST /ent/v2/reference2video` verstuurt. `git log -S subject_reference` is leeg. `git log -S reference2video` noemt alleen documentatie en planners: `9f264d5a`, `e6f640dd`, `983d0c72`, `c11269b9`, `5054a456`, `8b370f34`, `5db6d21e`.

De uitgevoerde comedy-beweging staat in `runCheffPerformanceMotion` (`src/server/studio/comedy-performance-trial.ts`). Die post `POST /ent/v2/img2video` met model `viduq4-preview` en precies één URL: het voorbereide plaatje. Identiteit staat in de prompttekst. Kleding- en kapsel-URL's zitten daar niet als extra beelden.

`characterGenerationReferences` (`src/lib/studio-character-generation-refs.ts`, commit `999123dc`) stuurt beelden naar de scène-voorbereiding, niet naar Vidu. De eerdere status `HISTORICALLY_IMPLEMENTED` voor een Vidu-subjectverzoek was te sterk. De juiste status is: voorbereiding stuurde referenties naar de beeldmaker; Vidu kreeg daarna één plaatje.

## Vier identiteitsbouwers

| Functie | Bestand | Aanroepers | Status |
|---|---|---|---|
| `buildMotionIdentityLock` | `src/lib/motion-identity-lock.ts` | Motion-presetpad | Actief daar, niet op de creatieve bevestiging |
| `describeCharacterGenerationReferences` | `src/lib/studio-character-generation-refs.ts` | Comedyplaat en `characterMotionInstruction` | Actief als tekst |
| `buildCharacterIdentityDriftPromptLines` | `src/lib/studio-character-identity-prompt.ts` | Tijdlijn en tests | Actief op de tijdlijn |
| `buildCharacterConsistencyRenderInstructions` | `src/lib/character-consistency-rule-engine.ts` | `editor-fusion-render-payload.ts` | Actief in de editor, niet op Vidu-img2video |

Geen van de vier is een dode Vidu-subjectbouwer. Geen van de vier is opnieuw aangesloten op een ander pad, omdat ze een andere taak hebben.

## Officiële API (publiek, 15 december 2026)

| Methode | Endpoint | Model in huidig gebruik of docs | Beelden | Status |
|---|---|---|---|---|
| Image-to-video | `POST /ent/v2/img2video` | `viduq2-turbo` in `buildViduImageToVideoRequestBody`; comedy gebruikte `viduq4-preview` | 1 | Geïmplementeerd, lokaal alleen fixture |
| Start-end | `POST /ent/v2/start-end2video` | `viduq2-turbo` | 2, start en eind | Geïmplementeerd, niet live in deze fase |
| Multiframe | `POST /ent/v2/multiframe` | `viduq2-turbo` of `viduq2-pro` | Meerdere keyframes | Geïmplementeerd, niet live |
| Reference-to-video | `POST /ent/v2/reference2video` | Docs: `viduq2` 1–7 beelden; `viduq3` 1–7; `viduq4-preview` 1–15, zonder subject-aanroep | Vlakke `images` plus `@1` in de prompt | Gedocumenteerd. Offline body in `buildViduReferenceToVideoRequest`. Live staat uit |
| Lipsync | `POST /ent/v2/lip-sync` | Bestaande comedyjob | Video, geen personagefoto's | Bestaand, niet aangeroepen |

Bronnen:

- https://platform.vidu.com/docs/api-reference/video-models/vidu-q2/reference-to-video
- https://platform.vidu.com/docs/api-reference/video-models/vidu-q2/image-to-video
- https://platform.vidu.com/docs/api-reference/video-models/vidu-q3/reference-to-video
- https://platform.vidu.com/docs/overview/pricing

Er is geen gedocumenteerd apart veld voor kleding, kapsel, gezicht of accessoire. Die rollen blijven labels in de prompt. Een URL in de prompt is geen beeldinvoer.

## Prijs, niet gewijzigd

Bestaande HC: beeld 12, beweging 5s 80 (`STUDIO_NL_HC_ACTION_TARGETS`).

Gedocumenteerde credits, 720p, $0,005 per credit:

| Methode | 5 seconden | USD |
|---|---|---|
| Q2-turbo img2video en start-end | 48 credits (8 + 10 + 10 + 10 + 10) | $0,24 |
| Q2 reference-to-video | 45 credits (25 + 4 × 5) | $0,225 |

Q2-turbo accepteert 1–10 seconden per verzoek. 30 seconden is minstens 3 verzoeken. 60 seconden is minstens 6. Dat is geen één aanvraag. Q3- en Q4-creditprijzen zijn niet in deze vergelijking gezet; de prijstabel op de site is langer dan de Q2-regels die hier zijn nagerekend. Werkelijke factuur: onbekend. Accounttoegang: onbekend.

Tien producties van voorbereiding plus 5s-beweging: 920 HC. Honderd: 9200 HC. Duizend: 92000 HC. Alleen beweging op een hergebruikt plaatje: 80, 800, 8000, 80000 HC. Een afgewezen voorbereiding voorkomt de 80 HC beweging. De 12 HC voorbereiding is dan al gemaakt als die stap echt is uitgevoerd. Deze fase heeft die stap niet uitgevoerd.

## Route

`routeStudioGeneration` in `src/lib/studio-motion-route.ts` roept `selectMotionEngine` aan.

| Situatie | Methode | HC |
|---|---|---|
| Eén foto tot leven | img2video | 80 |
| Rode loper, scoren, twee personages, product in een scène | prepare_then_img2video | 92 |
| Goedgekeurd plaatje hergebruiken | img2video | 80 |
| Opstaan en door de kamer lopen met start- en eindbeeld | start_end | 80 |
| Drie of meer beelden | multiframe | 80 |

`execute` is altijd false. De creatieve bevestiging weigert een personage plus omgeving nog steeds met 409. De route is het advies, niet een tweede live pad.

## Beoordeling vóór beweging

Op `/studio/creative` verschijnt "Controleer je scène" wanneer de prijs een beeldstap bevat. Maken blijft uit tot "Goed zo, doorgaan". "Niet gebruiken" wist de prijs en roept geen bevestiging aan. Er is geen automatische terugbetaling beloofd.

## Referenties en reference-to-video (fase 4F.2B.4)

De limiet van vier extra beelden staat in de applicatie (`APPLICATION_ADDITIONAL_IMAGE_CAP`), in de creatieve route en in de oudere scene-provider. Het is geen nagetrokken providermaximum. gpt-image-1 accepteert meerdere beelden. Het officiële maximum is in deze fase niet opnieuw bij de provider nagevraagd, dus de limiet blijft vier. Verplichte identiteiten gaan voor optionele details. Wat niet past, blijft als `unsupported` zichtbaar.

`rankCharacterReferences` kiest echte beeldbestanden: het portret blijft het eerste beeld. Gezicht, kleding, kapsel, lichaam en accessoire volgen zolang het model extra beelden aanvaardt. De grens in de voorbereiding is vier extra beelden, dezelfde grens als de bestaande gpt-image-1-edit. Wat er niet in past, staat als `unsupported` in de trace en wordt niet stilletjes het portret.

`ViduVideoProvider.createReferenceToVideoJob` bouwt `POST /ent/v2/reference2video` en voert die alleen uit als de live-schakelaar aan staat. Die schakelaar staat uit. Met het lokale fixture-vlaggetje komt er een taak terug zonder netwerk. De klantroute kiest deze methode niet.

Een bibliotheekfoto met een lokaal pad zoals `/icon-192.png` wordt nu als echt extra beeld gelezen, samen met het portret. Een externe URL blijft geweigerd. De lokale test van een doelpunt met een stadion stuurde twee beelden naar de bestaande gpt-image-1-voorbereiding: portret en locatie. De trace houdt die rollen apart.

De voorbereide scène in de lokale fixture is `public/fixtures/phase4f2b4-scene.png`, geen pixel van één bij één. Een correctie maakt pas een nieuwe scène na een nieuwe bevestiging van 12 HC. Een afgewezen scène start geen beweging. Een goedgekeurde scène kan bij een volgend bezoek de beeldstap overslaan.

De $0,24 uit de vorige fase is alleen Q2-turbo-beweging van 5 seconden. De beeldvoorbereiding via gpt-image-1 heeft geen nagetrokken dollarprijs in deze fase. Het gecombineerde providerbedrag is daarom onbekend, niet $0,24.

## Klantroute (fase 4F.2B.3)

`planCustomerProduction` in `src/lib/studio-2-customer-plan.ts` is de enige prijs- en routekeuze voor de creatieve bevestiging. De pagina toont die prijs. Een aanvraag met een beeldstap kan niet meteen door naar beweging: de server antwoordt `APPROVAL_REQUIRED`.

`POST` stage `prepare` maakt alleen het lokale testbeeld en zet `motionAllowed` op false. De klant ziet dat beeld op `/api/studio/creative-production/media?projectId=…&scene=prepared`, alleen als het project van hem is. `reject` laat de al gemaakte voorbereiding staan en start geen beweging. `approve` zet de vlag aan. `resume` weigert zolang de vlag uit staat of de vingerafdruk niet meer klopt.

Een goedgekeurde scène die via `reuseSceneProjectId` van dezelfde eigenaar komt, slaat de beeldprijs over. De clientvlag `reusePreparedPlate` wordt genegeerd.

Extra personages, een omgeving en een product gaan als extra beelden mee in het bestaande OpenAI-editformulier wanneer het model `gpt-image-1` is. Vidu krijgt daarna nog steeds één plaat. reference-to-video blijft offline en uit. Q3- en Q4-creditbedragen blijven onbekend; de Q2-cijfers hierboven zijn niet veranderd.

## Eerste proef, niet uitgevoerd

Stap 1 kost 0 HC: vergelijk bestaande comedyplaten met het resultaat. Er is in deze werkkopie geen lokaal comedy-mp4 gevonden, dus die vergelijking is hier niet gedaan. Stap 2 is één voorbereid beeld voor 12 HC, daarna pas één beweging van 80 HC. Native reference-to-video blijft uit tot account, factuur en beeldkwaliteit apart zijn gezien.
