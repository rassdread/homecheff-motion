# Studio — abonnementen en rechten

Datum: 22 december 2026.  
Bron voor klanttekst: `src/lib/studio-plan-entitlements.ts`.

## Publieke catalogus

| Plan | Maand | Jaar | Catalogus-HC | Geleverd nu | Opslag |
|---|---|---|---|---|---|
| Gratis | €0 | €0 | 0 | 0 | 1 GB |
| Creator | €15 | €150 | 900 | 0 | 5 GB |
| Pro | €29 | €290 | 1800 | 0 | 25 GB |
| Studio | €79 | €790 | 5000 | 0 | 100 GB |

## Oorzaak van de HC-tegenstrijdigheid

De publieke catalogus toonde 900 / 1.800 / 5.000 HC.  
`STUDIO_PLANS.monthlyCredits` staat op 0.  
`invoice.paid` zette alleen `billingStatus` en schreef geen HC bij.  
De FAQ beloofde toekenning en ontkende tegelijk een maandquotum.

Oplossing aan de bron:

- klanttekst zegt dat de catalogus die aantallen noemt en dat automatische bijschrijving niet actief is
- grant-pad bestaat, standaard uit via `STUDIO_SUBSCRIPTION_HC_GRANT_ENABLED`
- ook met vlag aan mint deze repo geen tweede wallet; de centrale wallet blijft gezaghebbend en er is geen goedgekeurd maandelijks grant-endpoint
- geen migratie van oude saldi, geen handmatige verhoging, geen belasting van Steve of andere gebruikers

## Stripe

Live Price IDs, gecontroleerd op 22 december 2026:

| Plan | Stripe maand | Stripe jaar | Catalogus maand | Catalogus jaar |
|---|---|---|---|---|
| Creator | €7,99 | €79,90 | €15 | €150 |
| Pro | €24,99 | €249,00 | €29 | €290 |
| Studio | €79,90 | €799,90 | €79 | €790 |

Checkout zonder promo gebruikt die Price IDs. Daarom is nieuwe abonnementscheckout gepauzeerd tot de bedragen gelijk zijn. Pack 250 HC / €4,99 kwam overeen met de catalogus. Overige packs zijn niet allemaal opnieuw uitgelezen na een Stripe-time-out.

Database: 2 creator-accounts `active`, 1 creator `canceled`, 16 free. Geen nieuwe betaling gestart.

## Rechten

Gratis of lokaal, binnen opslag en fair-use:

- tekst op bestaande foto of video
- bestaande teksten, lettertype, positie, kleur
- bestaande ondertiteling aanpassen of verplaatsen
- muziekvolume, eigen toegestane muziek, gratis bibliotheek
- lokale overgangen, volgorde, eindkaart, opnieuw downloaden
- Basisassistent

Kost HC:

- nieuwe AI-beelden, animatie, voice-over, muziek, lipsync
- nieuwe personages of AI-achtergronden
- betaalde hergeneratie

Nog niet beschikbaar:

- betaalde AI-Studioassistent

Opslag na opzegging: bestaande projecten blijven volgens het bestaande annuleringsbeleid; dit is niet opnieuw live getest met een echte opzegging.

Gekochte credits blijven. Inbegrepen maandcredits bestaan technisch nog niet.

## Wat per plan nu echt geleverd wordt

Creator, Pro en Studio kunnen opslag en packkorting leveren volgens bestaande planrecords. Maandelijkse HC wordt niet geleverd. Daarom worden die HC-voordelen niet als geleverd verkocht.
