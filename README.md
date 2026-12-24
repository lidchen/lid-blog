# lid-blog

A tiny Markdown blog workbench built with Y2K Aero, Aqua, and classic Mac Platinum aesthetics — reminds me of the good old days.

No build step, no database, no `node_modules`. Your posts are just `.md` files on disk, and your images stay untouched in their original bytes.

## What's inside

- Three switchable desktop themes: **2007 Aero**, **2005 Aqua**, and **1999 Platinum**
- Plain Markdown files in `content/posts/*.md` and `content/about.md`
- Paste screenshots, drag images/videos, or click **Media** to upload lossless original PNG/JPG/WebP/GIF/AVIF images and MP4/WebM/MOV videos (16 MiB resumable chunked uploads, SHA-256 deduplicated, HTTP `Range` `206` playback)
- 100% local-first: `content/media/<sha256>.<ext>` is the single authoritative store; Markdown only stores `/media/<sha256>.<ext>`
- Universal **Copy Text / Copy MD / Copy Rich** + per-post **Attachments** bar (download lossless originals with readable filenames or copy Markdown reference to reuse across posts)
- Safe explicit **Media GC** modal (inspect reverse post references and move unreferenced orphans to `content/.trash/media/`)
- Auto-detected **English / Chinese** UI (defaults to English, switchable in the bottom bar)
- Quick Look preview with `Space`, focus mode with `Z`, resizable 3-pane layout
- Optional standalone `scripts/sync-r2.mjs` CLI to mirror published media to Cloudflare R2 when needed (zero R2 coupling in `server.mjs`)
- Optional **Cloudflare Access** login so visitors can read published posts while only you can edit (no passwords on disk, works with Passkey / Touch ID / GitHub / Email PIN)

## Run it

Requires Node.js >= 20.

```bash
git clone https://github.com/lidchen/lid-blog.git
cd lid-blog
cp .env.local.example .env.local   # optional
npm start
```

Open `http://127.0.0.1:3456`.

## Public blog + your own login (Cloudflare Tunnel + Access)

1. Point your Cloudflare Tunnel domain to `http://127.0.0.1:3456`.
2. In **Cloudflare Zero Trust → Access → Applications**, create a Self-hosted app covering **only** `<your-domain>/api/auth/cf` and allow only your email / GitHub / Passkey.
3. Put these in `.env.local` and restart:
   ```env
   HOST=127.0.0.1
   PORT=3456
   TRUST_PROXY=1
   SITE_TITLE=my blog
   CF_ACCESS_TEAM_DOMAIN=https://your-team.cloudflareaccess.com
   CF_ACCESS_AUD=your-aud-tag
   CF_ACCESS_ALLOWED_EMAILS=you@example.com
   ```
   Public visitors read published posts straight through without hitting Access. Drafts and draft-only media return `404`. Click **Sign in** in the bottom-right corner to unlock editing.

*(Not using Cloudflare? You can set `ADMIN_PASSWORD` instead as a simple fallback, or leave both empty for local-only mode.)*

## Auto-update with `git pull`

Set `RESTART_CMD` in `.env.local` (for LaunchAgent, systemd, or pm2), then run `./scripts/update.sh` manually or on a schedule. It pulls fast-forward updates and only restarts when `server.mjs` or `package.json` changes. Your `content/` and `.env.local` are ignored by git and never touched.

## Optional standalone R2 sync (`scripts/sync-r2.mjs`)

The main server (`server.mjs`) stays 100% local and never talks to Cloudflare R2. Whenever `content/posts/` or `content/about.md` changes, `server.mjs` atomically updates `content/.media-manifest.json` with the list of currently published media files (and any Markdown parse errors).

If you ever want to mirror published media to Cloudflare R2 as a public CDN replica, configure the `R2_*` variables in `.env.local` and run:

```bash
node scripts/sync-r2.mjs --dry-run   # preview uploads and deletions
node scripts/sync-r2.mjs             # sync published media only (aborts on parse errors)
```

## Other env vars

See [.env.local.example](.env.local.example) for `CONTENT_DIR`, `MEDIA_MAX_BYTES`, `MEDIA_CHUNK_BYTES`, and optional standalone R2 sync settings (`R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_PUBLIC_URL`, `R2_PREFIX`, `CF_ZONE_ID`, `CF_API_TOKEN`).

## Shortcuts

- `↑` / `↓` — switch posts (`←` / `→` inside Quick Look)
- `Space` — Quick Look preview
- `E` — edit mode (admin only)
- `Z` — focus mode
- `N` — new draft (admin only)
- `/` or `Cmd/Ctrl + K` — search
- `Esc` — close / cancel

## License

[MIT](LICENSE)
