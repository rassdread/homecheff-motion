# Studio — SEO en AI-vindbaarheid

Datum: 22 december 2026.

## Live vóór deze release

- Homepage 200, titel `HomeCheff Studio`, canonical aanwezig
- `/pricing` titel was dubbel: `Prijzen | HomeCheff Studio | HomeCheff Studio`
- `/faq` dezelfde dubbele merknaam
- `/terms` toonde `LEGAL_REVIEW_RECOMMENDED`, `AI_IP_COUNSEL_REVIEW_REQUIRED` en `monthlyCredits`
- `robots.txt` 200, OAI-SearchBot toegestaan
- `sitemap.xml` 200
- `/login` was niet in robots.txt uitgesloten

Lokale code herstelt dubbele titels, interne codes, login-noindex, landingspagina’s en llms.txt. Dat is pas LIVE_VERIFIED na deployment.

## Nieuwe publieke pagina’s

- `/abonnementen`
- `/ai-video-maken` en `/make-ai-video`
- `/video-van-fotos`
- `/kosten-ai-video`
- `/gratis-video-fotos-muziek`
- `/voorbeelden` zonder openbare films

Bestaande gidsen blijven de long-tail. Er zijn geen tientallen gekopieerde zoekwoordpagina’s gemaakt.

## Taal

De site kiest taal via locale, niet via aparte `/en`-bomen voor alle bestaande pagina’s. Nieuwe AI-videopagina’s hebben wel een NL- en EN-URL met wederzijdse hreflang. Volledige tweetalige URL-architectuur voor de hele site is niet in deze ronde omgezet.

## Structured data

Organization, WebSite, SoftwareApplication en pricing FAQ blijven. Offer-prijzen volgen de catalogus. Er zijn geen fictieve reviews of gebruikersaantallen toegevoegd. VideoObject is niet gebruikt, omdat geen aflevering openbaar is vrijgegeven.

## Crawlers

Zoekcrawlers blijven welkom op publieke pagina’s. Modeltrainingskeuzes zijn niet automatisch gewijzigd. `llms.txt` is bijgewerkt als aanvulling, niet als vervanging van HTML.

## Core Web Vitals

In deze ronde niet opnieuw in het veld gemeten. Geen PASS.
