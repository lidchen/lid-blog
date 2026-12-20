# lid-blog

A tiny Markdown blog workbench built with Y2K Aero, Aqua, and classic Mac Platinum aesthetics — reminds me of the good old days.

No build step, no database, no `node_modules`. Your posts are just `.md` files on disk, and your images stay untouched in their original bytes.

## What's inside

- Three switchable desktop themes: **2007 Aero**, **2005 Aqua**, and **1999 Platinum**
- Plain Markdown files in `content/posts/*.md` and `content/about.md`
- Paste screenshots, drag images, or click **Image** to drop original images right between paragraphs (no compression)
- Auto-detected **English / Chinese** UI (defaults to English, switchable in the bottom bar)
- Quick Look preview with `Space`, focus mode with `Z`, resizable 3-pane layout
- Optional **Cloudflare R2** relay when copying posts out to Zhihu / Juejin / WeChat / Dev.to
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
   Public visitors read published posts straight through without hitting Access. Drafts and draft-only images return `404`. Click **Sign in** in the bottom-right corner to unlock editing.

*(Not using Cloudflare? You can set `ADMIN_PASSWORD` instead as a simple fallback, or leave both empty for local-only mode.)*

## Auto-update with `git pull`

Set `RESTART_CMD` in `.env.local` (for LaunchAgent, systemd, or pm2), then run `./scripts/update.sh` manually or on a schedule. It pulls fast-forward updates and only restarts when `server.mjs` or `package.json` changes. Your `content/` and `.env.local` are ignored by git and never touched.

## Other env vars

See [.env.local.example](.env.local.example) for `CONTENT_DIR` and optional Cloudflare R2 settings (`R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_PUBLIC_URL`, `R2_PREFIX`).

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
