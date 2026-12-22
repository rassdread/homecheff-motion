# Studio — privacy en media

Datum: 22 december 2026.

## Cookies

Live staat een banner. Noodzakelijke sessiecookies blijven. Optionele campagnecookies vragen toestemming. Weigeren is live geklikt. Intrekken op `/cookies` zette de banner terug.

## Media

Er is een aparte private store `homecheff-studio-private`. Nieuwe klantmedia hoort daar standaard naartoe. Ontbreekt de private token, dan faalt de upload. De bestaande publieke store blijft voor openbare assets. Historische privéblobs op de publieke store zijn nog niet gemigreerd.

Klanttoegang hoort via geauthenticeerde routes te lopen:

- `/api/studio/private-media`
- `/api/studio/creative-production/media`
- `/api/studio/owned-media`
- `/api/studio/library/media/[assetId]`

Anonieme aanroep van de bestaande live routes gaf 401. `/api/studio/owned-media` staat in deze fase in code en is nog niet als live geverifieerd.

Oude publieke privéblobs zijn niet verwijderd en niet gemigreerd. Een historische blob van een beschermde aflevering bleef anoniem bereikbaar. Robots.txt en noindex zijn geen toegangsbeveiliging.

De drie afleveringen staan niet in de sitemap of op `/voorbeelden`.

Onbekende media wordt niet als openbaar behandeld.

## Accountisolatie

Klantprojectlookup is eigenaar-only. Een project-ID, media-ID of blob-URL is geen bewijs van eigendom. Admin-cross-account hoort alleen via expliciete adminroutes.

Accountisolatie is niet opnieuw met een Steve-login bewezen.

## Providers

Een betaalde generatie kan materiaal naar de provider sturen die voor die handeling nodig is. Exacte bewaartermijnen per provider zijn in deze ronde niet opnieuw uit de contracten gehaald.

Workers gebruiken een gedeeld geheim. Downloads weigeren lokale en private hosts. Tokens horen niet in frontendbundles of rapporten.

## Migratie

Zie `docs/STUDIO-PRIVATE-MEDIA-MIGRATION-PLAN.md`. Geen historische intrekking zonder eigenaarsgoedkeuring.

## Tests

Nieuwe securitytests dekken classificatie, URL-vervanging, SSRF-weigering, HEAD-routes, private-default uploads en de read-only dry-run. Live Steve-acceptatie blijft open zolang geen geautoriseerde sessie beschikbaar is.
