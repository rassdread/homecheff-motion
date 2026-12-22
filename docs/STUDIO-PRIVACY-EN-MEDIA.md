# Studio — privacy en media

Datum: 22 december 2026.

## Cookies

Live staat een banner. Noodzakelijke sessiecookies blijven. Optionele campagnecookies vragen toestemming. Weigeren is live geklikt. Intrekken op `/cookies` zette de banner terug.

## Media

Nieuwe exportuploads gaan nog via de bestaande publieke blob-put. Een auth-route bestaat voor uitlezen. Anonieme `/api/studio/private-media` gaf 401. Oude publieke privéblobs zijn niet verwijderd. Er is geen migratie uitgevoerd, omdat dat bestaande productielinks kan breken.

De 5.52-bestanden van de drie afleveringen bleven bereikbaar via hun bestaande blob-URL’s. Die URL’s zijn niet in de sitemap of op `/voorbeelden` gezet.

Robots.txt en noindex zijn geen toegangsbeveiliging. Anonieme `/admin` en `/admin/preset-prices` gaan live naar login.

## Providers

Een betaalde generatie kan materiaal naar de provider sturen die voor die handeling nodig is. Exacte bewaartermijnen per provider zijn in deze ronde niet opnieuw uit de contracten gehaald.

## Tests

Geen toegang tot gegevens van andere echte klanten. Accountisolatie is niet opnieuw met een Steve-login bewezen. De database toonde wel dat de drie Steve-projecten nog bestaan met versies 8, 11 en 11.
