# Who’s That Beatle? Votes API

## Deploy

Run from the site checkout after `data/questions.json` is ready. The Worker uses a snapshot of the question and option IDs, so regenerate it and deploy the API before publishing pages that use new IDs.

```sh
node worker/sync-questions.mjs
node --test worker/test/                    # Node 22.13 or newer for node:sqlite
cd worker
npx wrangler d1 create beatles-votes         # First deployment only
```

Copy the database ID printed by Wrangler into `database_id` in `worker/wrangler.toml`. The database is separate from the earlier board draft. Reapply the schema on an existing votes database before deploying this version to backfill the counters. From `worker/`, run the following.

```sh
npx wrangler d1 execute beatles-votes --remote --file=./schema.sql
```

Create a private JSON or dotenv file outside the checkout containing `IP_SALT` and `ADMIN_TOKEN`. Generate a separate random value of at least 32 bytes for each, for example with `openssl rand -hex 32`. Keep the salt stable across deployments and keep the admin token available to moderators. Deploy with both secrets from `worker/`. [D1 commands](https://developers.cloudflare.com/workers/wrangler/commands/d1/) · [Deploying with secrets](https://developers.cloudflare.com/workers/configuration/secrets/#upload-secrets-alongside-code)

```sh
node sync-questions.mjs && npx wrangler deploy --secrets-file /absolute/path/to/private-secrets.json
```

In the site checkout, set `WTB_API_BASE` to the HTTPS Worker origin printed by Wrangler, or to an HTTPS custom domain mapped to the Worker. Configure the same value in the site's build environment. Publish the resulting `dist/` through the normal static-site process.

```sh
WTB_API_BASE='https://beatles-votes-api.YOUR-SUBDOMAIN.workers.dev' npm run build
```

The API accepts browser requests from `https://dim7.jp`. All responses use `Cache-Control: no-store`. The question fixture is for local development and tests. If the Worker bundle contains the fixture, its public routes treat every question and song as unknown.

### Optional Turnstile

Enable Turnstile if automated submissions persist, such as bursts of fresh voter IDs from many networks. The built-in quotas apply even with Turnstile off. Create a Turnstile widget for `dim7.jp`. Before adding `TURNSTILE_SECRET` to the private secrets file, render the widget explicitly inside every vote and note form and retain each widget ID. The default `cf-turnstile-response` field supplies the token. On the form's `wtb:turnstile-reset` event, call `turnstile.reset(widgetId)`. Allow the Turnstile script and iframe in the page's CSP if one is configured. The API verifies each submission token with Siteverify and requires the hostname `dim7.jp`. [Turnstile widget integration](https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/) · [Single-use tokens and widget reset](https://developers.cloudflare.com/turnstile/spin/)

## Local preview

```sh
WTB_API_BASE=. node scripts/build.mjs --offline
ADMIN_TOKEN='choose-a-local-token' node scripts/serve.mjs --port 8000
```

The preview listens on loopback and serves both `/` and `/beatles/`. `--block-external` still blocks external images and connections. It reads `data/questions.json` at startup and uses the fixture if the file is absent. It starts with zero votes and zero notes, reads and writes `.cache/votes.json`, and supports the same moderation requests with the local token. Use one preview process for submissions to that file. The preview does not contact Turnstile.

## API

Vote writes and their returned tallies share one transaction. [D1 batch transactions](https://developers.cloudflare.com/d1/observability/find-expensive-queries/)

- `GET /api/votes?q=<id>,<id>` returns counts for each configured option and `mine`. Send the same voter ID in `X-Voter-ID` to get `mine`. Include `song=<id>,<id>` to return approved notes in the same page request. The `q` parameter can be omitted for a notes-only batch.
- `POST /api/votes` accepts JSON `{ "q", "option", "voter" }`. It replaces the previous choice for this browser ID and question and returns the updated tally.
- `GET /api/notes?song=<id>` returns up to 100 recent approved notes per song.
- `POST /api/notes` accepts JSON `{ "q", "at", "name", "body", "voter" }`. `at` is seconds from the start of the track. The optional name has a 40-character limit. The body has a 500-character limit and rejects links. Every note starts pending. Both submission routes also accept `turnstile` when enabled.

## Moderate notes

Set `WTB_API_BASE` in your shell to the Worker origin, or to `http://127.0.0.1:8000` for preview. Set `WTB_ADMIN_TOKEN` to the corresponding token. Review timestamps, display names and note text before approving, including checking for copied lyrics. Approval makes them public on the site.

```sh
curl -fsS -H "Authorization: Bearer $WTB_ADMIN_TOKEN" \
  "$WTB_API_BASE/api/admin/notes"

NOTE_ID='copy-id-from-the-list'
curl -fsS -X PATCH -H "Authorization: Bearer $WTB_ADMIN_TOKEN" \
  -H 'Content-Type: application/json' --data '{"status":"approved"}' \
  "$WTB_API_BASE/api/admin/notes/$NOTE_ID"
```

Send `{"status":"hidden"}` to hide a note. `GET /api/admin/notes?status=approved` or `?status=hidden` lists notes in those states. The default is `pending`. If `next` is present, pass it as a URL-encoded `after` parameter to get the next page.

## Data and retention

- The browser keeps a random voter ID and up to 100 recently voted question IDs in local storage until site data is cleared. When storage is unavailable, it keeps the ID in memory for that page. D1 stores a SHA-256 hash of the ID, the question and the current vote until the owner deletes the row. A re-vote overwrites the choice. Vote records contain no IP, name or timestamp.
- D1 keeps the note ID, question and song IDs, seconds from the track start, optional display name, note body, creation time and moderation status until the owner deletes the row. A hidden note stays in D1. Notes are not linked to voter IDs or rate-limit records.
- The application uses the IP Cloudflare supplies to compute a keyed hash scoped to the UTC day. D1 keeps daily counters by IP hash and action, plus a counter by IP hash and question for new ballots. Each IP can submit five notes and 60 vote writes per UTC day, with at most eight new ballots on any one question. Changing a choice uses the overall vote quota. Repeating the current choice uses neither vote quota. The daily 00:05 UTC cron removes prior-day counters, so active records are retained for up to about 24 hours and five minutes when the cron runs on schedule. Local preview prunes old counters on the next submission. The application does not store raw IPs or log payloads.
- D1 point-in-time recovery can retain deleted rows for a further seven days on Workers Free or 30 days on Workers Paid. Preview data remains in `.cache/votes.json` until removed. [D1 recovery retention](https://developers.cloudflare.com/d1/reference/time-travel/)
