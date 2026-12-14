# Phase 4B preset priorities

Phase 4A restored propagation. It did not rewrite the 65 prompts and it did not generate video. Offline request construction is not visual acceptance.

## Current result

- 65 presets: `EXECUTION_PATH_VERIFIED_OFFLINE` for the constructed Vidu start-end body.
- 20 have an explicit intelligence profile. 45 still rely on `promptTemplate` plus `motionSettings.movement`.
- 7 have a hand-written storyboard: moonwalk, penalty_kick, goal_celebration, red_carpet_moment, podcast_clip, product_launch, mascot_commercial.
- The thin one-image fixture still trips `qualityValidation.blockRender` for every preset. That gate stays.

## Missing production dependencies

- `score_goal`: no preset. Requests return a missing capability and do not generate.
- `free_kick`: no preset.
- `reference2video`: identity plus a place or product cannot be one generation yet.
- Personalized crowd voice: recorded, not sent, not charged.
- Television frame extraction: not started.
- Vidu start-end has no negative field. Constraints are prompt text only.

## Recommended order

1. Write the missing scoring preset only after a separate production specification. Do not alias it to celebration.
2. Tighten the 45 template-only prompts, starting with football and red carpet neighbours: stadium_entrance, championship_celebration, goalkeeper_save, team_celebration, dance_challenge, fashion_runway, luxury_entrance, fans_recognize_me.
3. Add hand-written storyboards for those same presets. The generic beat is gone; the five-scene fallback is still generic in structure.
4. Phase 5 reference combinations: person in a stadium, character presenting a product. Do not activate an unimplemented provider route.
5. One paid generation test per representative preset, only after a confirmed quote. Suggested first set: red_carpet_moment, goal_celebration, penalty_kick, dance_challenge, product_showcase. Visual acceptance requires watching the output.

## All 65

| Preset | Title | Category | Creative completeness | Execution |
| --- | --- | --- | --- | --- |
| `goal_celebration` | Doelpunt vieren | sports | explicit intelligence | offline body verified |
| `stadium_entrance` | Stadionopkomst | sports | template and movement | offline body verified |
| `championship_celebration` | Kampioen vieren | sports | template and movement | offline body verified |
| `basketball_dunk_celebration` | Dunk vieren | sports | template and movement | offline body verified |
| `snowboard_jump` | Snowboard sprong | sports | template and movement | offline body verified |
| `skateboard_trick` | Skate trick | sports | template and movement | offline body verified |
| `cycling_finish` | Wielren finish | sports | template and movement | offline body verified |
| `moonwalk` | Moonwalk | dance | explicit intelligence | offline body verified |
| `stage_performance` | Podium optreden | dance | template and movement | offline body verified |
| `fashion_runway` | Catwalk lopen | dance | template and movement | offline body verified |
| `fans_recognize_me` | Fans herkennen mij | comedy | template and movement | offline body verified |
| `red_carpet_moment` | Rode loper moment | comedy | explicit intelligence | offline body verified |
| `street_interview` | Straatinterview | comedy | template and movement | offline body verified |
| `beach_comedy_scene` | Strand comedy scene | comedy | template and movement | offline body verified |
| `hero_entrance` | Hero entrance | adventure | template and movement | offline body verified |
| `sports_car_arrival` | Uit sportwagen stappen | adventure | template and movement | offline body verified |
| `mountain_summit` | Bergtop bereiken | adventure | template and movement | offline body verified |
| `city_sprint` | Sprint door de stad | adventure | template and movement | offline body verified |
| `penalty_kick` | Penalty nemen | sports | explicit intelligence | offline body verified |
| `goalkeeper_save` | Keeper redding | sports | template and movement | offline body verified |
| `team_celebration` | Teamviering | sports | template and movement | offline body verified |
| `high_five` | High five | sports | template and movement | offline body verified |
| `handshake` | Hand geven | business | template and movement | offline body verified |
| `group_photo` | Groepsfoto | social | template and movement | offline body verified |
| `award_ceremony` | Award ceremony | comedy | explicit intelligence | offline body verified |
| `press_conference` | Persconferentie | business | template and movement | offline body verified |
| `podcast_clip` | Podcast clip | social | explicit intelligence | offline body verified |
| `concert_moment` | Concert moment | dance | template and movement | offline body verified |
| `cooking_tutorial` | Kookshow | lifestyle | explicit intelligence | offline body verified |
| `restaurant_service` | Restaurant service | lifestyle | explicit intelligence | offline body verified |
| `gardening_activity` | Tuinieren | lifestyle | explicit intelligence | offline body verified |
| `market_vendor` | Marktkraam | lifestyle | template and movement | offline body verified |
| `shopping_trip` | Shopping trip | lifestyle | template and movement | offline body verified |
| `walking_city` | Door de stad lopen | lifestyle | template and movement | offline body verified |
| `influencer_reel` | Influencer reel | social | explicit intelligence | offline body verified |
| `vlog_intro` | Vlog intro | social | template and movement | offline body verified |
| `creator_intro` | Creator intro | social | template and movement | offline body verified |
| `product_unboxing` | Product uitpakken | business | template and movement | offline body verified |
| `product_launch` | Product launch | business | explicit intelligence | offline body verified |
| `product_showcase` | Product showcase | business | explicit intelligence | offline body verified |
| `brand_reveal` | Brand reveal | business | explicit intelligence | offline body verified |
| `business_presentation` | Presentatie | business | explicit intelligence | offline body verified |
| `startup_pitch` | Startup pitch | business | template and movement | offline body verified |
| `conference_speaker` | Conference speaker | business | explicit intelligence | offline body verified |
| `networking_event` | Networking event | business | template and movement | offline body verified |
| `mascot_introduction` | Mascotte introductie | mascots | template and movement | offline body verified |
| `mascot_greeting` | Mascotte begroeting | mascots | explicit intelligence | offline body verified |
| `mascot_celebration` | Mascotte viering | mascots | template and movement | offline body verified |
| `mascot_presentation` | Mascotte presentatie | mascots | template and movement | offline body verified |
| `mascot_commercial` | Mascotte commercial | mascots | explicit intelligence | offline body verified |
| `superhero_landing` | Superheld landing | adventure | template and movement | offline body verified |
| `festival_appearance` | Festival optreden | adventure | template and movement | offline body verified |
| `travel_vlog` | Reisvlog | adventure | explicit intelligence | offline body verified |
| `airport_arrival` | Luchthaven aankomst | adventure | template and movement | offline body verified |
| `luxury_entrance` | Luxe entree | adventure | template and movement | offline body verified |
| `photoshoot` | Fotoshoot | social | template and movement | offline body verified |
| `wedding_entrance` | Bruiloft entree | social | template and movement | offline body verified |
| `birthday_celebration` | Verjaardag vieren | social | template and movement | offline body verified |
| `graduation_moment` | Diploma-uitreiking | social | template and movement | offline body verified |
| `fitness_workout` | Fitness workout | sports | template and movement | offline body verified |
| `running_challenge` | Hardloop challenge | sports | template and movement | offline body verified |
| `boxing_entrance` | Boks entree | sports | explicit intelligence | offline body verified |
| `training_montage` | Training montage | sports | explicit intelligence | offline body verified |
| `dance_challenge` | Dans challenge | dance | template and movement | offline body verified |
| `tiktok_trend` | TikTok trend | social | template and movement | offline body verified |

## Suggested future generation tests

Do not run these until a quote is confirmed. Each test needs a real reviewed frame, not this fixture.

- Red carpet with a black suit, one identity photo.
- Goal celebration in a stadium, celebration only.
- Penalty kick, distinct from celebration and from scoring.
- Dance challenge, body movement rather than a camera zoom.
- Product showcase, product reference kept beside the person.

## Still open from Phase 3B

- 35 untested prototype journeys
- real video and audio playback
- local media import
- v7 mobile layout on a physical phone
- remaining public SEO routes
- legal content review
- web app readiness
- technical settings reconciliation

Rerun the preset execution regression with:

```bash
npx tsx --test src/lib/preset-execution-propagation.test.ts
```
