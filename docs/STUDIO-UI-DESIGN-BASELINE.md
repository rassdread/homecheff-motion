# HomeCheff Studio UI design baseline

This is the approved customer-facing Studio home after the visual restoration. Later SEO, billing, and backend work must leave these interface choices intact.

## Home screen

Route: `/studio/app`

- The first question is **Wat wil je maken?**
- The chat composer is the primary action.
- Customers can attach media, characters, products, and brands from the same composer.
- Visual preset cards open the matching template. They never start a paid render.
- Navigation stays quiet: Studio, Mijn producties, Bibliotheek, Account.
- Light mode is the default. Dark mode remains available.

## Hidden until relevant

These controls stay available, but they do not occupy the empty home screen:

- Automatic quality control and repair
- Extended production direction
- Commercial voice-over, promotion, duration, and end-card settings
- Technical voice IDs

They appear under **Geavanceerde instellingen** after a production is selected.

## Account context

- HomeCheff series characters, voices, commercial closes, logos, and house style belong to the HomeCheff series accounts.
- A normal customer does not inherit those series settings unless they choose them or already have access.
- Steve and the HomeCheff owner accounts may use the official series context.

## Presets

- Keep the full catalog of 70 presets.
- Thumbnails use public category artwork under `/studio/presets/`.
- Private customer files are never used as public preset thumbnails.
- Opening a preset goes to the template, where the customer can add the required media.
- Paid AI generation is not used to create preset thumbnails.

## Chat

Keep the existing chat architecture:

1. Describe the idea
2. Receive clarifying questions
3. See a summary
4. Review a production proposal
5. See the cost overview
6. Confirm production
7. Give follow-up instructions

The paid AI-chat block stays active. A chat message never starts a paid video, image, or animation.

## Do not change in unrelated work

- Private media security and account isolation
- Authenticated media routes
- Worker integration
- SEO, sitemap, structured data, and robots.txt
- Orchestrator
- Wallet, subscription prices, and HC rates
- Commercial blocks
- Existing productions and versions
