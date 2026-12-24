# Try-on experiment

Tests whether one AI render per garment can become a layer that swaps instantly on a person's photo.

1. Put `OPENAI_API_KEY` in the repo's `.env`, the photo at `data/person.jpg` and garment photos in `data/garments/`.
   If the person is small in the frame, add a 2:3 crop as `data/crop.json` (`left`, `top`, `width`, `height`).
2. `npm run plan` lists the paid calls. `npm run generate` makes them. Results are cached, and it stops at `TRYON_CAP_USD` (default 2).
3. `npm run layers` cuts out and aligns the layers on this machine. The first run downloads a 110 MB model.
4. `npm run check` compares every cut-out with the AI render and marks mismatches red in `data/check.jpg`.
5. `npm run serve` opens the page at http://localhost:4173.

Everything in `data/` is personal or generated, and Git ignores it.

## Other people

`TRYON_DIR=data/people/<id>` points `generate.mjs` at another person; pass the same folder to `face.mjs`, `layers.mjs` and `check.mjs`.
Order: `generate.mjs --only=<garments>`, `layers.mjs`, `check.mjs`. The face is protected by the strict prompt (`FACE_LOCK`).

Optional, for faces that still drift: run `generate.mjs --base-only`, then `face.mjs`, before the garments.

Parked for later: `one-shot.mjs` redraws a whole outfit as one image.
`people.mjs` makes the fictional test people. Use photos where the face is about 120 px wide or more; smaller faces get guessed.
