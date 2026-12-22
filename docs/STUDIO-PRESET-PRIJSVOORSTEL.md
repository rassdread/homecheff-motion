# Studio — presetprijsvoorstel

Datum: 22 december 2026.  
Bestand: `docs/STUDIO-PRESET-PRIJSVOORSTEL.csv`.  
Vlag: `STUDIO_COMMERCIAL_QUOTE_V545` blijft uit. Alle 70 rijen zijn `active=false`.

## Inventaris

- 67 motionpresets
- 3 businesskaarten
- totaal 70, gelijk aan de eerdere telling

Een klik opent `/studio/app/templates/[id]` met uploadvelden. De klik start geen betaalde render en toont niet alleen “Bewaard”.

## Kostenprofiel

Elke motionpreset krijgt scènes, duur, gegenereerde beelden, animatie, eventuele lipsync en stem uit de bestaande presetcontext. Businesskaarten hergebruiken uploads en starten geen animatie in dit voorstel.

Lokale businessmontage: realistisch $0,036, voorstel 23 HC.  
Typische motionpreset: mediaan $1,281 realistisch, 261 HC.  
`business-series-guest` blijft 0 HC omdat die route niet publiek actief is.

## Wat de klant ziet

Op de templatepagina:

- inbegrepen lokale bewerkingen
- voorgestelde HC, nog niet actief als tarief
- bandbreedte realistisch tot conservatief
- saldo indien ingelogd
- verwacht resterend saldo
- mislukte generatie en geen tweede poging bij onbekende providerstatus

Beheerpreview: `/admin/preset-prices`.

Live tarieven blijven de bestaande catalogus tot financiële goedkeuring.
