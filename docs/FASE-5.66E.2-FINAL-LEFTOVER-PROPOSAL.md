# Definitief restvoorstel na fase 5.66E.2

Dit is het enige resterende media-voorstel. Er is geen nieuwe volledige inventarisatiefase nodig. Niets in dit voorstel is ingetrokken of verwijderd.

## Al afgerond

- 1.233 geverifieerde publieke duplicaten uit 5.66E blijven ingetrokken.
- 364 nieuw bevestigde privébestanden hebben een private kopie met gelijke grootte en SHA-256.
- Onbekende bestanden zijn niet verwijderd.
- De drie gedeelde bestanden hebben geen extra projectrechten gekregen.
- De drie ontbrekende motion-bestanden zijn niet opnieuw gerenderd.

## Wacht op eigenaarsgoedkeuring

Intrekkingsmanifest: `docs/fase566e2-revocation-manifest.json`.

| Groep | Aantal | Voorwaarde vóór intrekking |
|---|---:|---|
| Bevestigde leftover privé- en afgeleide bestanden | 315 | Private kopie 364/364 aanwezig; geen actieve leftover-verwijzing; eigenaarsgoedkeuring |
| Gerefereerde bestanden buiten het register met één eigenaar | 47 | Eerst productieverwijzingen omschakelen naar de private kopie, daarna intrekken |
| Quarantaine zonder actuele eigenaar | 2 | Geen klanttoegang; alleen intrekken na expliciete goedkeuring |
| Gedeelde thumbnails | 3 | Eerst eigendom tussen `legacy-owner` en `cmoez6kkh0000lb04f9emsa5f` vastleggen; geen kunstmatige rechten |

## Laten staan tot eigenaar bekend is

| Groep | Aantal | Regel |
|---|---:|---|
| Onbekende leftover-kandidaten | 2842 | Niet als openbaar behandelen, niet automatisch kopiëren of verwijderen |
| Eerdere onbekende restklasse | 29 | Zelfde regel |
| Gerefereerde bestanden zonder eigenaar | 51 | Eerst eigenaar of projectkoppeling vaststellen |
| Tijdelijke bestanden | 50 | Pas opruimen na bevestiging dat geen certificering ze nog nodig heeft |
| Aantoonbaar openbaar | 2730 | Behouden |

Voor bewezen privérest zonder actuele eigenaar blijft de quarantaineroute `quarantine/fase566e2/{id}` beschikbaar. Die route geeft geen automatische klanttoegang.

## Ontbrekende bestanden

De projectrecords blijven ongewijzigd. Herstel, als later gewenst, gebruikt alleen bestaande versies of exports:

- `cmpwj6err0001l404vonqmj5x`: versie 1 en export zijn byte-identiek beschikbaar.
- `cmper1j0i0001i1042shpmgkw`: export is byte-identiek aan een sibling publiek final-bestand.
- `cmpe427ru0001jv04wro9bjed`: alleen de private export is beschikbaar; de sibling final is een ander bestand.

Geen nieuwe renders.

## Wat niet doen

- Geen intrekking van het 5.66E.2-manifest zonder eigenaarsgoedkeuring.
- Geen automatische verwijdering van onbekende, tijdelijke of gedeelde bestanden.
- Geen extra account- of projectrechten om een migratie te forceren.
- Fase 5.67 niet starten vanuit dit voorstel.
