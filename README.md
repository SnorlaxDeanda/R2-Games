# R2 Games

A Cloudflare Worker file explorer for computer games stored in Cloudflare R2.
This project is a clone of [R2-drive](https://github.com/SnorlaxDeanda/R2-drive)
with one major addition: it **automatically generates posters and short
descriptions** for game files by looking them up on the Steam store.

Deploy it to a Worker route or custom domain to browse a games bucket, upload
files, create folders, download objects, delete objects, and enrich game
metadata from a web UI.

## Features

- Folder-style navigation using R2 prefixes
- File table with name, last modified time, size, and content type
- Drag-and-drop or file-picker uploads
- New folder creation using hidden `.keep` marker objects
- Open and download links for objects
- Optional delete support
- Optional named users with Cloudflare Worker secrets
- Automatic game posters + short descriptions via Steam
- Cached posters stored in the same R2 bucket under `_game-posters/`
- Metadata persisted in `_game-metadata.json`

## Requirements

- Node.js
- A Cloudflare account with Workers and R2 enabled
- An existing R2 bucket for your games
- A domain or route configured for the Worker

## Setup

Install dependencies:

```sh
npm install
```

Update `wrangler.toml`:

```toml
name = "r2-games"
main = "src/worker.ts"
compatibility_date = "2026-05-16"

[[routes]]
pattern = "games.example.com"
custom_domain = true

[[r2_buckets]]
binding = "BUCKET"
bucket_name = "your-games-bucket"

[vars]
EXPLORER_TITLE = "Game Vault"
ALLOW_UPLOADS = "true"
ALLOW_DELETES = "true"
AUTO_ENRICH_ON_UPLOAD = "true"
```

The Worker code expects the R2 binding to be named `BUCKET`.

If you deploy as a Cloudflare **Worker Custom Domain**, use just the hostname:

```toml
[[routes]]
pattern = "games.example.com"
custom_domain = true
```

Do not use this for a custom domain:

```toml
{ pattern = "games.example.com/*", custom_domain = true }
```

That line is invalid by itself, and `custom_domain = true` should not include
`/*`.

If you instead want a normal zone route, use this format:

```toml
[[routes]]
pattern = "games.example.com/*"
zone_name = "example.com"
```

### Optional users

Without auth settings, anyone who can reach the domain can use the explorer. To
require sign-in and make it easy to add users later, set an `AUTH_USERS` Worker
secret:

```sh
npx wrangler secret put AUTH_USERS
```

When Wrangler asks for the value, paste JSON like this:

```json
{"alice":"alice-secret-token","bob":"bob-secret-token"}
```

Users will be redirected to `/login` and must enter their username and token.

By default, users in the simple format can browse and upload, but they cannot
delete. To let one user delete files, use the expanded format and set
`canDelete` to `true` for that user:

```json
{
  "john": {
    "token": "john-secret-token",
    "canDelete": true
  },
  "jane": "jane-secret-token",
  "sam": "sam-secret-token"
}
```

`ALLOW_DELETES` must also stay set to `"true"` in `wrangler.toml`; setting it to
`"false"` disables deletes for everyone.

For a single shared token, the app still supports the older `AUTH_TOKEN` secret:

```sh
npx wrangler secret put AUTH_TOKEN
```

### Disable writes

```toml
[vars]
ALLOW_UPLOADS = "false"
ALLOW_DELETES = "false"
```

## Automatic posters and descriptions

R2 Games looks at game-like files in the current folder (`.iso`, `.zip`, `.7z`,
`.nsp`, `.xci`, `.chd`, `.rvz`, `.wbfs`, and similar archives) and:

1. Cleans the filename into a search title
2. Searches the Steam store
3. Pulls a short description, developer, and poster image
4. Saves the result into `_game-metadata.json`
5. Caches the poster bytes under `_game-posters/` when possible

### How to generate metadata

- Click **Generate posters** in the UI for the current folder
- Or upload games with `AUTO_ENRICH_ON_UPLOAD = "true"` (default)

You can also call the API directly:

```sh
curl -X POST https://games.example.com/api/enrich \
  -H 'content-type: application/json' \
  -d '{"prefix":""}'
```

Force a refresh for specific keys:

```sh
curl -X POST https://games.example.com/api/enrich \
  -H 'content-type: application/json' \
  -d '{"force":true,"keys":["Portal.iso","Indie/Hades.zip"]}'
```

### Manual overrides

Upload `_game-metadata.json` to the bucket root if you want to hand-edit
titles/posters. Example shape is in `game-metadata.example.json`.

```json
{
  "games": {
    "Portal.iso": {
      "title": "Portal",
      "developer": "Valve",
      "description": "A first-person puzzle game set in the Aperture Science Enrichment Center.",
      "posterUrl": "https://example.com/posters/portal.jpg",
      "steamAppId": 400
    }
  }
}
```

Supported fields:

- `title`
- `developer`
- `description`
- `posterUrl`
- `posterKey`
- `steamAppId`

The explorer hides `_game-metadata.json` and `_game-posters/` from the normal
file list.

## Local development

```sh
npm run dev
```

For local multi-user testing, create `.dev.vars`:

```ini
AUTH_USERS={"alice":"alice-secret-token","bob":"bob-secret-token"}
```

Then open the local Wrangler URL and browse to `/files`.

## Checks

```sh
npm run typecheck
npm test
```

## Deploy

After updating `wrangler.toml` with your bucket and domain:

```sh
npm run deploy
```

The root path redirects to `/files`, which renders the explorer.

## API routes

- `GET /api/list?prefix=<prefix>` lists folders and files
- `GET /api/object?key=<key>` opens an object
- `GET /api/object?key=<key>&download=1` downloads an object
- `POST /api/upload` uploads multipart form files using `prefix` and `files`
- `POST /api/folder` creates a folder marker from JSON `{ "prefix", "name" }`
- `POST /api/enrich` generates posters/descriptions for the current folder or keys
- `DELETE /api/object?key=<key>` deletes an object
