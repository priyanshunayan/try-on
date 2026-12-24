# Swish

Swish is a free, phone-first closet. Add clothes to get outfit ideas, save
favourites or check whether something new goes with what you own. A full-length
photo lets you preview outfits on yourself. Previews can't tell you how clothes fit.

## Run locally

Use Node 24. From the repository root, run

```sh
npm ci
cp -n .env.example .env
SWISH_FAKE_AI=1 npm run dev
```

Open http://localhost:5173. Vite forwards requests to the server on port 8080.
Ctrl+C stops both. Fake mode gives sample answers without a key or paid calls.
For real previews, set `OPENAI_API_KEY` in `.env` and run `npm run dev` without
the override. The first preview downloads a segmentation model from Hugging Face.
SQLite and photos live in `DATA_DIR` (default `./data`). Keep this directory private.

Set `VITE_CONTACT_EMAIL` in `.env` to a public inbox for deletion requests.
Run `npm run build` then `npm start` to serve the built app on port 8080.
The build warns and omits the address from `/privacy` if it's missing.
A cookie opens the closet. Anyone with its private link can view and edit it.

## Test

- `npm run typecheck` checks TypeScript.
- `npm test` runs the unit and server tests.
- `npm run e2e` builds the app and runs the phone journey in installed Google
  Chrome. It starts its own server on a free port with fake answers and temporary data.

## Deploy to Fly.io

Sign in with `fly auth login`. Choose a unique app name in `fly.toml` and use
that name below. Change the region there if needed. Set `OPENAI_API_KEY` in
your shell first. The privacy page's contact address is in `fly.toml`.

```sh
fly apps create swish-closet
fly secrets set --stage OPENAI_API_KEY="$OPENAI_API_KEY"
fly deploy --ha=false
fly status
```

Keep one Machine. Its SQLite database and photos share one 3 GB volume at
`/data`. The Docker build downloads the model. The server runs as `node`.
Fly checks `GET /` and keeps the Machine running so queued work can finish.
The image worker needs about 800 MB. A 1 GB Machine runs out of memory, so use 2 GB. Fly
slows long image work on 1 shared CPU, so use `shared-cpu-8x`.
Deploys can briefly interrupt service. Watch free disk space as closets grow.

## Costs and limits

Fly charges for the running Machine and storage. OpenAI charges for reading
clothes, ranking outfits and creating previews. Replacing a body photo prepares
the clothes again. `DAILY_AI_USD` defaults to $10 across all visitors per UTC day.
Swish estimates spend, so the bill can exceed that target. Each visitor can
start up to 60 image jobs per UTC day, including retries. When funds run low,
existing previews still work and outfit suggestions can use local rules.
Uploads are limited to 15 MiB and 50 megapixels each.

## Back up and restore

Run `npm run backup -- /path/to/private-backups` on the server. On Fly use
`fly ssh console -u node -C "node /app/scripts/backup.ts /data/backups"`.
Each run saves a dated folder containing `swish.sqlite` and `files/` together.
It keeps the newest seven copies. Schedule runs yourself and copy backups to
private storage off the Machine. Copies on the same volume use space and
won't survive loss of that volume.

To restore, stop Swish and move the current database, any `swish.sqlite-wal`
and `swish.sqlite-shm` files and the `files/` directory aside. Copy
`swish.sqlite` and `files/` from **one** backup into `DATA_DIR`. Give the
server user ownership of both, including the files inside. Restart Swish
and check a closet and its photos before discarding the old data.

See [how Swish works](docs/ARCHITECTURE.md) for the architecture.
