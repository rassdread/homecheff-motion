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
- `robots.txt` 200, `/login/` en `/admin/` uitgesloten, OAI-SearchBot toegestaan
- `sitemap.xml` 200, 314 URL’s, geen `/login`, geen `/studio/app`, geen blob-URL’s
- OAI-SearchBot, GPTBot en Googlebot kregen 200 op de homepage
- `/voorbeelden` noemt de drie afleveringen zonder video-URL

## Wat nog niet volledig is

- De hele site heeft geen aparte `/en`-boom. Taal volgt locale, behalve de nieuwe EN-landingspagina.
- `/pricing` heeft nog twee h1’s en een Engels tussenblok op de Nederlandse pagina.
- De sitemap bevat bestaande gids-, locatie- en alternatievenpagina’s. Die zijn niet in deze ronde herschreven.
- FAQ bevat nog enkele technische termen zoals `failed_generation_refund`.
- Core Web Vitals zijn niet in het veld gemeten.

## Structured data

Organization, WebSite, SoftwareApplication en pricing FAQ zijn live aanwezig. Er zijn geen fictieve reviews of gebruikersaantallen. VideoObject is niet gebruikt.

## Crawlers

Zoekcrawlers blijven welkom. Modeltrainingskeuzes zijn niet automatisch gewijzigd. `llms.txt` is een aanvulling, geen vervanging van HTML.
