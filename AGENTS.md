<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## Releasevolgorde “Riedel” (projectconventie)

Vóór commit/push, **in deze volgorde**:

1. **`git pull`**
2. **Prisma** — `npx prisma validate` → `npx prisma generate` (migratie alleen bij schema/migratie-wijziging)
3. **Quality** — `npm run lint` → `npm run build` → `npm run test`
4. **Verify** — tests groen; geen onbedoelde schema/migratie pending; bedoelde bestanden in commit
5. **Git** — `git status` → `git add .` → `git commit` → `git push`
6. **Return** — commit hash, files changed, build/test/push status

Zie `.cursor/rules/riedel.mdc` voor details.

## Studio AI-regisseur — universeel functiecontract

Nieuwe klantfunctionaliteit in HomeCheff Studio wordt aangesloten via `src/lib/studio-universal-capability-registry.ts`.

- Registreer functie-ID, invoer, uitvoer, providerbeperkingen, goedkeuring, uitvoerder en chat-aansluiting.
- Haal HC uitsluitend uit de bestaande centrale prijsbron (`activeActionHc` / `classifyCustomerAction`). Maak geen tweede prijscatalogus.
- De AI-regisseur ontdekt, plant en stuurt alleen geregistreerde, beschikbare en geautoriseerde functies aan.
- Een chatbericht start geen betaalde mediageneratie. Toon eerst het voorstel en de HC-kosten; start pas na expliciete klantgoedkeuring.
- Onbekende API-routes zijn geen ontdekte functies.
- Voeg of behoud de regressietest die voorkomt dat een bereikbare klantactie buiten het register of de centrale prijsarchitectuur valt.
- Een functie is pas volledig chataangesloten wanneer de klant de handeling in hetzelfde gesprek kan goedkeuren, laten uitvoeren en het resultaat daar kan ontvangen.
- Stemhergebruik behoudt de bestaande voice-ID; scènevervanging toont vooraf de volledige kosten van beeld, motion, audio en lipsync.
