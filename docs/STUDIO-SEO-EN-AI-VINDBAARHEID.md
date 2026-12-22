# Studio — SEO en AI-vindbaarheid

Datum: 22 december 2026.  
Live gecontroleerd op `https://studio.homecheff.eu` zonder login.

## Live resultaat

- Homepage 200, titel `HomeCheff Studio`, canonical `https://studio.homecheff.eu`, hreflang nl / nl-NL / en / x-default
- `/pricing` titel `Prijzen | HomeCheff Studio`
- `/faq` titel `FAQ | HomeCheff Studio`
- `/help` titel `Kenniscentrum | HomeCheff Studio`
- `/about`, `/terms`, `/privacy`, `/cookies`, `/ai-disclosure` hebben een eigen canonical
- `/login` noindex, nofollow, canonical `/login`
- `/make-ai-video` heeft `lang=en` en wederzijdse hreflang met `/ai-video-maken`
- `/hoe-het-werkt`, `/hoe-werkt-studio`, `/studio/examples` en `/studio/examples/comedy` hebben een eigen titel en canonical
- `/pricing` heeft één h1 en Nederlandse uitleg over inbegrepen lokale bewerkingen
- FAQ, prijzen, abonnementen, landings, help en about zijn live leesbaar
- `robots.txt` 200, `/login/` en `/admin/` uitgesloten, OAI-SearchBot toegestaan
- `sitemap.xml` 200, 315 URL’s, geen `/login`, geen `/studio/app`, geen blob-URL’s
- OAI-SearchBot, GPTBot en Googlebot kregen 200 op de homepage
- `/voorbeelden` noemt de drie afleveringen zonder video-URL

## Extra herstel, live gecontroleerd op `3deb0739`

- `/pricing` heeft `og:locale=nl_NL` en Nederlandse Open Graph-tekst
- `/ai-video-maken`, `/make-ai-video`, `/abonnementen` en `/voorbeelden` hebben een eigen Open Graph-URL
- Homepage-Twitterbeschrijving is Nederlands
- `/login` heeft een Nederlandse metabeschrijving en blijft noindex
- Pricing FAQ-schema is Nederlands; Product-schema noemt HC-pakketten
- `/animate/instant` geeft 200 zonder login; `/animate/instant/progress` blijft achter login
- Motion-layout gebruikt geen VideoObject

## Wat nog niet volledig is

- De hele site heeft geen aparte `/en`-boom. Taal volgt locale, behalve de nieuwe EN-landingspagina.
- Bestaande gidsen, use-cases en workflows blijven grotendeels Engels, met `lang=nl`.
- Er zijn geen aparte Nederlandse landings voor elk zoekonderwerp uit de opdracht. Wel `/ai-video-maken`, `/video-van-fotos`, `/kosten-ai-video` en `/gratis-video-fotos-muziek`, plus bestaande gidsen.
- Core Web Vitals zijn niet in het veld gemeten.

## Structured data

Organization, WebSite, SoftwareApplication en pricing FAQ zijn live aanwezig. Er zijn geen fictieve reviews of gebruikersaantallen. VideoObject is niet gebruikt.

## Crawlers

Zoekcrawlers blijven welkom. Modeltrainingskeuzes zijn niet automatisch gewijzigd. `llms.txt` is een aanvulling, geen vervanging van HTML.
