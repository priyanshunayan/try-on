# Swish v1 build plan

A free, phone-first web app. It answers: What should I wear today? What goes with this shirt? How would this look on me? Should I buy this?

Read first: `shared/types.ts`, `server/contracts.ts`, `docs/copy.md`, `docs/design/*.png`. The mockup code in `docs/design/*.js|css` shows exact sizes and spacing; copy its look, not its code.

## Rules for every task
- Touch only the files your task owns. If a contract is wrong, say so in your report instead of changing it.
- Simple beats clever. No new dependencies. No abstractions for later. Short files. Comments only where the reason is not obvious.
- Words on screen come from `docs/copy.md`. Anything new must be as plain: closet, outfit, item, clothes. Never piece, look, wardrobe, AI-sounding phrases or exclamation marks.
- TypeScript runs directly in Node 24 (type stripping): import with `.ts`/`.tsx`, `import type` for types, no enums, no parameter properties.
- Never print, log or return `OPENAI_API_KEY`, session secrets, or photo contents. Never call OpenAI in tests.
- Tests check behaviour that could really break. No snapshot tests, no tests of the framework.
- Before finishing: `npx tsc --noEmit` and `npx vitest run <your files>` pass.
- The sandbox has no network and cannot open ports. Use Fastify `inject`, not a listening server.
- Yellow means "not owned yet": only "Should I buy this?" uses it. Everything else is cobalt, white and ink.
- Accessible: real buttons and links, labels, visible focus, 44 px touch targets, reduced motion respected, works at 320 px and on desktop.
- Motion follows `docs/MOTION.md`, using the pieces in `web/src/kit/motion/`.

## Product rules
- No accounts. A secure cookie recognises the visitor. A private link opens the same closet on another device.
- The body photo has no delete option in the interface. The privacy page gives a contact for deletion. A new photo replaces the old one.
- Everything works without a photo: outfits then show as flat item photos.
- Swapping a prepared item is instant. It never waits for the network.
- An item not prepared yet shows its photo with "Getting this ready", never a blank.
- "Wear this today" is a heading on Today, not a button. On an outfit for one item it is a button.

## Layer order, bottom to top
base, shoes, bottom, top, dress, jacket. A dress replaces top and bottom. Missing top, bottom or shoes use `photo.defaults`. When a jacket with `clipUrl` is worn, the top or dress is masked with it.

## API
JSON unless noted. Errors are `ApiError` with a plain sentence. All routes need the visitor cookie except `/api/session` and `/open/:token`; a missing or bad cookie is 401.

| Route | Does |
|---|---|
| POST /api/session | Creates a visitor if there is no valid cookie. 204 |
| GET /api/state | `State` |
| POST /api/link | `{ url }`, a private link. Making a new one ends the old one |
| GET /open/:token | A small page with one button that POSTs to the same path. Link previews must not use it up |
| POST /open/:token | Sets the cookie, redirects to /today |
| POST /api/photo | multipart `photo`. 202 `BodyPhoto`. Queues the base, then layers for every wearable item |
| POST /api/items | multipart `photo`, field `list` (closet or checking). 202 `Item`. Queues reading, then the layer |
| PATCH /api/items/:id | any of `name, category, inWash, list`. Changing category prepares the layer again |
| DELETE /api/items/:id | 204. Also removes it from saved outfits, files included |
| POST /api/items/:id/retry | Retries failed reading or layer. 202 `Item` |
| GET /api/suggestions?occasion=&item=&count= | `{ outfits: Suggestion[] }`, closet items not in the wash |
| POST /api/outfits | `{ itemIds, occasion, reason, saved?, wornOn? }` 201 `Outfit`. Same item set twice updates the first |
| PATCH /api/outfits/:id | `{ saved?, wornOn? }` |
| GET /api/items/:id/verdict | `Verdict` for a checking or wishlist item |
| GET /api/files/:name | Private image of the visitor, `cache-control: private, max-age=31536000, immutable` |

## Tasks
| # | Task | Owns |
|---|---|---|
| 1 | Server core: SQLite, sessions, private link, uploads, files, routes, job queue, spending limits | `server/*.ts` except `contracts.ts` |
| 2 | Stylist: reading a garment photo, outfit rules, ranking, buy verdict | `server/ai/` |
| 3 | Try-on: standing photo and garment layers, moved from `experiments/try-on` | `server/tryon/` |
| 4 | Landing page | `web/src/screens/Landing.*`, `web/src/screens/landing/`, `web/public/img/` |
| 5 | App kit: API client, live state, the person stage, bottom bar, tray, buttons, item tile | `web/src/kit/` |
| 5b | Motion kit: strokes, swipe, tab marker, loaders, stamp, fly-to-tab | `web/src/kit/motion/`, and `web/src/kit/` to use them |
| 6 | First visit: add photo, add clothes, first outfit | `web/src/screens/AddPhoto.*`, `AddClothes.*`, `web/src/screens/start/` |
| 7 | Today, and changing an item | `web/src/screens/Today.*`, `web/src/screens/today/` |
| 8 | Closet, outfits with one item, saved outfits, wishlist, private link | `web/src/screens/Closet.*`, `ItemOutfits.*`, `web/src/screens/closet/` |
| 9 | Should I buy this? | `web/src/screens/Buy.*`, `web/src/screens/buy/` |
| 10 | Privacy page, Fly.io files, backup, README, end-to-end test | `Privacy.*`, `Dockerfile`, `fly.toml`, `scripts/`, `tests/`, `README.md` |

Tasks 1 to 5 run side by side. Task 5b follows task 5. Tasks 6 to 9 run side by side after that. Task 10 is last.
