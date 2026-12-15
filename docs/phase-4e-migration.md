# Phase 4E — Studio 2.0 in the Next.js app

The customer workspace now uses the approved Studio 2.0 shell. The public website keeps its header, footer and comparison content.

## Routes

| Route | Status |
| --- | --- |
| `/studio/app` | MIGRATED_AND_CONNECTED. Home, real creative projects, wallet label from `/api/me/hc-wallet`. Unknown balance shows Onbekend. |
| `/studio/app/presets` | MIGRATED_AND_CONNECTED. 67 catalog presets. Glamour includes Rode loper. Empty business group is labeled, not invented. |
| `/studio/creative` | MIGRATED_AND_CONNECTED. Red carpet copy, file input, server quote, confirm through `/api/studio/creative-production`. |
| `/studio/app/projects` | MIGRATED_AND_CONNECTED. Owner projects only. |
| `/studio/app/projects/[id]` | MIGRATED_AND_CONNECTED. Playback, earlier versions, name, music and volume changes. |
| `/studio/app/library` | MIGRATED_PRESENTATION_ONLY. Links to existing character, media and location routes. |
| `/studio/app/account` | MIGRATED_PRESENTATION_ONLY. Links to existing account, credits, pricing, help and legal pages. |
| `/`, `/pricing`, `/studio`, `/help`, `/privacy`, `/terms`, `/cookies` | PUBLIC_WEBSITE. Unchanged URLs. |
| `/studio/characters`, `/studio/assets`, `/studio/locations`, `/studio/storyboards`, `/studio/photo-video`, `/videos`, `/login`, `/account` | LEGACY_LAYOUT_REMAINING. Still functional in the previous website chrome. |
| Admin routes | ADMINISTRATION. Unchanged. |

Public URLs were not removed. No sitemap or canonical changes were published.

## Local proof on the isolated database

Customer role `user`, email `phase4d1-customer@localhost.test`.

- Quote for a portrait plus the name Sergio: 100 HC (image 12, motion 80, voice 8).
- Confirm completed project `cmxo6fj220001dh68lxhgdmgb`. Media version 1 is `video/mp4`, duration 5.000s.
- Name change completed project `cmxo6fv9h000bdh68n8ph2bqu` at 8 HC. Motion file is the original `motion.mp4`.
- Duplicate confirm returned the same project.
- Volume change completed project `cmxo6g8bl000hdh6897vdvslm` at 0 HC. Balance stayed 200 before music.
- Music change completed project `cmxo6gdb5000ndh68o7soc8ru` at 22 HC.
- Ledger after these steps: 178 HC. This is the local fixture ledger, not the production wallet.

The file picker is a real `input type="file"`. This run sent the photo through the same confirm API. A browser click on the picker was not completed.

## Not done

- Physical phone.
- IDE browser session (the browser tool timed out). Headless screenshots are in the snapshot folder.
- Worker restart and failed-montage recovery were not repeated.
- Real providers stay off. Confirm still returns 409 without `HC_LOCAL_CREATIVE_FIXTURE=1`.
