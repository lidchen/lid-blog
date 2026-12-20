import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PUBLIC_DIR = path.join(__dirname, 'public');

function loadDotEnv(filePath) {
  if (!fs.existsSync(filePath)) return;
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = val;
  }
}

loadDotEnv(path.join(__dirname, '.env.local'));

const CONTENT_DIR = process.env.CONTENT_DIR
  ? path.resolve(process.env.CONTENT_DIR)
  : path.join(__dirname, 'content');
const POSTS_DIR = path.join(CONTENT_DIR, 'posts');
const MEDIA_DIR = path.join(CONTENT_DIR, 'media');
const TRASH_DIR = path.join(CONTENT_DIR, '.trash');
const ABOUT_FILE = path.join(CONTENT_DIR, 'about.md');

const PORT = Number(process.env.PORT || 3456);
const HOSTS = (process.env.HOST || '127.0.0.1')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const BASE_PATH = (() => {
  const raw = (process.env.BASE_PATH || '').trim().replace(/\/+$/, '');
  if (!raw || raw === '/') return '';
  return raw.startsWith('/') ? raw : `/${raw}`;
})();
const SITE_TITLE = (process.env.SITE_TITLE || 'lid-blog').trim() || 'lid-blog';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const CF_ACCESS_TEAM_DOMAIN = (process.env.CF_ACCESS_TEAM_DOMAIN || '').trim().replace(/\/+$/, '');
const CF_ACCESS_AUD = (process.env.CF_ACCESS_AUD || '').trim();
const CF_ACCESS_ALLOWED_EMAILS = (process.env.CF_ACCESS_ALLOWED_EMAILS || '')
  .split(',')
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean);
const CF_ACCESS_CERTS_URL = (
  process.env.CF_ACCESS_CERTS_URL ||
  (CF_ACCESS_TEAM_DOMAIN ? `${CF_ACCESS_TEAM_DOMAIN}/cdn-cgi/access/certs` : '')
).trim();
const CF_ACCESS_ENABLED = Boolean(CF_ACCESS_TEAM_DOMAIN && CF_ACCESS_AUD && CF_ACCESS_CERTS_URL);
const AUTH_MODE = CF_ACCESS_ENABLED ? 'cf' : (ADMIN_PASSWORD.length > 0 ? 'password' : 'none');
const AUTH_REQUIRED = AUTH_MODE !== 'none';
const TRUST_PROXY = /^(1|true|yes)$/i.test((process.env.TRUST_PROXY || '').trim());
const SESSION_COOKIE = 'lid_blog_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_FAILS = 10;
const CF_JWKS_TTL_MS = 60 * 60 * 1000;

const sessions = new Map(); // sha256(token) -> expiresAt
const loginAttempts = new Map(); // ip -> { count, resetAt }
let cfJwksCache = { keys: [], fetchedAt: 0 };

const MEDIA_MAX_BYTES = 25 * 1024 * 1024;
const MEDIA_NAME_RE = /^[a-f0-9]{16}\.(png|jpg|webp|gif|avif)$/;
const MEDIA_REF_RE = /\/media\/([a-f0-9]{16}\.(?:png|jpg|webp|gif|avif))/g;

fs.mkdirSync(POSTS_DIR, { recursive: true });
fs.mkdirSync(MEDIA_DIR, { recursive: true });

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

const ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,96}$/;

function todayISO() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function hashContent(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex').slice(0, 16);
}

function unquoteYAML(raw) {
  const s = String(raw ?? '').trim();
  if (s.length >= 2 && s.startsWith('"') && s.endsWith('"')) {
    return s
      .slice(1, -1)
      .replace(/\\n/g, '\n')
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, '\\');
  }
  if (s.length >= 2 && s.startsWith("'") && s.endsWith("'")) {
    return s.slice(1, -1).replace(/''/g, "'");
  }
  return s;
}

function quoteYAML(value) {
  const s = String(value ?? '');
  if (!s) return '""';
  const needsQuote =
    /^\s|\s$/.test(s) ||
    /[:#[\]{}&*!|>'"%@`]/.test(s) ||
    /^(true|false|null|yes|no|on|off|~)$/i.test(s) ||
    /^-?\d+(\.\d+)?$/.test(s) ||
    s.includes('\n');
  if (!needsQuote) return s;
  return `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`;
}

function quoteYAMLKey(key) {
  const s = String(key ?? '').trim();
  if (!s) return '""';
  if (/[:#[\]{}&*!|>'"%@`,]/.test(s) || /^\s|\s$/.test(s)) {
    return `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
  }
  return s;
}

function splitKeyValue(line) {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '\\' && inDouble) {
      i++;
      continue;
    }
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (ch === ':' && !inSingle && !inDouble) {
      return [line.slice(0, i), line.slice(i + 1)];
    }
  }
  return null;
}

function serializeMarkdown(post) {
  const lines = ['---'];
  lines.push(`title: ${quoteYAML(post.title || 'Untitled')}`);
  lines.push(`date: ${/^\d{4}-\d{2}-\d{2}$/.test(post.date || '') ? post.date : todayISO()}`);

  const tags = Array.isArray(post.tags)
    ? post.tags.map((t) => String(t).trim()).filter(Boolean)
    : [];
  lines.push(`tags: [${tags.map((t) => quoteYAML(t)).join(', ')}]`);
  lines.push(`draft: ${post.draft ? 'true' : 'false'}`);

  const linkEntries = Object.entries(post.links || {})
    .map(([k, v]) => [String(k).trim(), String(v).trim()])
    .filter(([k, v]) => k && v);
  if (linkEntries.length) {
    lines.push('links:');
    for (const [k, v] of linkEntries) {
      lines.push(`  ${quoteYAMLKey(k)}: ${quoteYAML(v)}`);
    }
  }

  lines.push('---', '');
  const body = String(post.body ?? '').replace(/\r\n/g, '\n');
  lines.push(body);
  return lines.join('\n');
}

function parseMarkdown(raw, fallbackId = 'untitled') {
  const text = String(raw || '').replace(/\r\n/g, '\n');
  let title = fallbackId;
  let date = todayISO();
  let tags = [];
  let draft = false;
  const links = {};
  let body = text;

  if (text.startsWith('---\n')) {
    const endIdx = text.indexOf('\n---', 4);
    if (endIdx !== -1) {
      const fmLines = text.slice(4, endIdx).split('\n');
      const after = text.slice(endIdx + 4);
      const newlineAfter = after.startsWith('\n') ? after.slice(1) : after;
      body = newlineAfter.replace(/^\n/, '');

      let section = null; // 'links' | 'tags' | null
      for (const line of fmLines) {
        if (!line.trim()) continue;

        if (section === 'links') {
          if (/^\s+\S/.test(line)) {
            const pair = splitKeyValue(line.trim());
            if (pair) {
              const k = unquoteYAML(pair[0]);
              const v = unquoteYAML(pair[1]);
              if (k && v) links[k] = v;
            }
            continue;
          }
          section = null;
        }

        if (section === 'tags') {
          if (/^\s*-\s+/.test(line)) {
            const item = unquoteYAML(line.replace(/^\s*-\s+/, ''));
            if (item) tags.push(item);
            continue;
          }
          section = null;
        }

        const pair = splitKeyValue(line);
        if (!pair) continue;
        const key = pair[0].trim();
        const val = pair[1].trim();

        if (key === 'title' && val) {
          title = unquoteYAML(val);
        } else if (key === 'date' && val) {
          const d = unquoteYAML(val).slice(0, 10);
          if (/^\d{4}-\d{2}-\d{2}$/.test(d)) date = d;
        } else if (key === 'draft') {
          draft = unquoteYAML(val).toLowerCase() === 'true';
        } else if (key === 'tags') {
          if (!val) {
            section = 'tags';
            tags = [];
          } else {
            const inner = val.replace(/^\[|\]$/g, '').trim();
            tags = inner
              ? inner
                  .split(/[,，]/)
                  .map((s) => unquoteYAML(s))
                  .filter(Boolean)
              : [];
          }
        } else if (key === 'links') {
          section = 'links';
        }
      }
    }
  }

  return { title, date, tags, draft, links, body };
}

function sanitizePostPayload(input, fallback = {}) {
  const title = typeof input.title === 'string' ? input.title : (fallback.title || 'Untitled');
  const dateRaw = typeof input.date === 'string' ? input.date.trim().slice(0, 10) : (fallback.date || todayISO());
  const date = /^\d{4}-\d{2}-\d{2}$/.test(dateRaw) ? dateRaw : todayISO();

  let tags = fallback.tags || [];
  if (Array.isArray(input.tags)) {
    tags = Array.from(new Set(input.tags.map((t) => String(t).trim()).filter(Boolean)));
  } else if (typeof input.tags === 'string') {
    tags = Array.from(
      new Set(
        input.tags
          .split(/[,，]/)
          .map((t) => t.trim())
          .filter(Boolean)
      )
    );
  }

  const draft = typeof input.draft === 'boolean' ? input.draft : Boolean(fallback.draft);

  const links = {};
  const rawLinks = input.links && typeof input.links === 'object' && !Array.isArray(input.links)
    ? input.links
    : (fallback.links || {});
  for (const [k, v] of Object.entries(rawLinks)) {
    const key = String(k).trim();
    const val = String(v).trim();
    if (key && val) links[key] = val;
  }

  const body = typeof input.body === 'string' ? input.body.replace(/\r\n/g, '\n') : (fallback.body || '');

  return { title, date, tags, draft, links, body };
}

function slugify(name) {
  const ascii = String(name || '')
    .replace(/\.(md|markdown|txt)$/i, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  if (ascii && ID_RE.test(ascii)) return ascii;
  return `p-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
}

function uniqueId(preferred) {
  let base = slugify(preferred);
  let candidate = base;
  let n = 2;
  while (fs.existsSync(path.join(POSTS_DIR, `${candidate}.md`))) {
    candidate = `${base}-${n++}`;
  }
  return candidate;
}

function postPathFor(id) {
  if (!ID_RE.test(id)) return null;
  const target = path.join(POSTS_DIR, `${id}.md`);
  if (path.dirname(target) !== POSTS_DIR) return null;
  return target;
}

function atomicWrite(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = path.join(
    path.dirname(filePath),
    `.tmp-${process.pid}-${crypto.randomBytes(4).toString('hex')}`
  );
  fs.writeFileSync(tmp, content, 'utf8');
  fs.renameSync(tmp, filePath);
}

function atomicWriteBuffer(filePath, buffer) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = path.join(
    path.dirname(filePath),
    `.tmp-${process.pid}-${crypto.randomBytes(4).toString('hex')}`
  );
  fs.writeFileSync(tmp, buffer);
  fs.renameSync(tmp, filePath);
}

function detectImageType(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  if (
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
    buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a
  ) {
    return { ext: 'png', contentType: 'image/png' };
  }
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', contentType: 'image/jpeg' };
  }
  const head6 = buf.toString('ascii', 0, 6);
  if (head6 === 'GIF87a' || head6 === 'GIF89a') {
    return { ext: 'gif', contentType: 'image/gif' };
  }
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    return { ext: 'webp', contentType: 'image/webp' };
  }
  if (buf.toString('ascii', 4, 8) === 'ftyp') {
    const brandSlice = buf.toString('ascii', 8, Math.min(buf.length, 32));
    if (brandSlice.includes('avif') || brandSlice.includes('avis')) {
      return { ext: 'avif', contentType: 'image/avif' };
    }
  }
  return null;
}

function getR2Config() {
  const accountId = (process.env.R2_ACCOUNT_ID || '').trim();
  const bucket = (process.env.R2_BUCKET || '').trim();
  const accessKeyId = (process.env.R2_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY || '').trim();
  const publicUrl = (process.env.R2_PUBLIC_URL || '').trim().replace(/\/+$/, '');
  const endpoint = (process.env.R2_ENDPOINT || (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : '')).trim().replace(/\/+$/, '');
  const rawPrefix = (process.env.R2_PREFIX || '').trim().replace(/^\/+|\/+$/g, '');
  const prefix = rawPrefix ? `${rawPrefix}/` : '';
  const configured = Boolean(endpoint && bucket && accessKeyId && secretAccessKey && /^https?:\/\//.test(publicUrl));
  return { configured, endpoint, bucket, accessKeyId, secretAccessKey, publicUrl, prefix };
}

function sha256Hex(data) {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function sha256Buf(data) {
  return crypto.createHash('sha256').update(data).digest();
}

function timingSafePasswordMatch(input) {
  if (AUTH_MODE !== 'password' || typeof input !== 'string') return false;
  return crypto.timingSafeEqual(sha256Buf(input), sha256Buf(ADMIN_PASSWORD));
}

function parseJwtSegment(seg) {
  return JSON.parse(Buffer.from(seg, 'base64url').toString('utf8'));
}

async function fetchCfJwks(force = false) {
  const now = Date.now();
  if (!force && cfJwksCache.keys.length && now - cfJwksCache.fetchedAt < CF_JWKS_TTL_MS) {
    return cfJwksCache.keys;
  }
  const res = await fetch(CF_ACCESS_CERTS_URL);
  if (!res.ok) throw new Error(`JWKS fetch failed: ${res.status}`);
  const data = await res.json();
  const keys = Array.isArray(data.keys) ? data.keys : [];
  cfJwksCache = { keys, fetchedAt: now };
  return keys;
}

async function verifyCfAccessJwt(token) {
  if (!CF_ACCESS_ENABLED || typeof token !== 'string') return { ok: false, reason: 'Cloudflare Access is not enabled' };
  const parts = token.split('.');
  if (parts.length !== 3) return { ok: false, reason: 'Invalid JWT format' };
  let header;
  let payload;
  try {
    header = parseJwtSegment(parts[0]);
    payload = parseJwtSegment(parts[1]);
  } catch {
    return { ok: false, reason: 'Failed to decode JWT' };
  }
  if (!header || header.alg !== 'RS256' || typeof header.kid !== 'string') {
    return { ok: false, reason: 'Unsupported JWT signing algorithm' };
  }

  let keys = await fetchCfJwks(false);
  let jwk = keys.find((k) => k.kid === header.kid && k.kty === 'RSA');
  if (!jwk) {
    keys = await fetchCfJwks(true);
    jwk = keys.find((k) => k.kid === header.kid && k.kty === 'RSA');
  }
  if (!jwk) return { ok: false, reason: 'Signing key not found' };

  const pubKey = crypto.createPublicKey({ key: jwk, format: 'jwk' });
  const signingInput = Buffer.from(`${parts[0]}.${parts[1]}`, 'ascii');
  const signature = Buffer.from(parts[2], 'base64url');
  if (!crypto.verify('RSA-SHA256', signingInput, pubKey, signature)) {
    return { ok: false, reason: 'JWT signature verification failed' };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp + 60 < nowSec) {
    return { ok: false, reason: 'JWT has expired' };
  }
  if (typeof payload.nbf === 'number' && payload.nbf - 60 > nowSec) {
    return { ok: false, reason: 'JWT is not active yet' };
  }
  const audList = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!audList.includes(CF_ACCESS_AUD)) {
    return { ok: false, reason: 'JWT audience mismatch' };
  }
  const iss = String(payload.iss || '').replace(/\/+$/, '');
  if (iss !== CF_ACCESS_TEAM_DOMAIN) {
    return { ok: false, reason: 'JWT issuer mismatch' };
  }
  const email = String(payload.email || '').trim().toLowerCase();
  if (CF_ACCESS_ALLOWED_EMAILS.length && !CF_ACCESS_ALLOWED_EMAILS.includes(email)) {
    return { ok: false, reason: 'Email is not in allowed list' };
  }
  return { ok: true, email };
}

function parseCookies(req) {
  const header = req.headers.cookie;
  const out = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

function isRequestHttps(req) {
  if (!TRUST_PROXY) return false;
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return proto === 'https';
}

function getClientIP(req) {
  if (TRUST_PROXY) {
    const cfIp = String(req.headers['cf-connecting-ip'] || '').trim();
    if (cfIp) return cfIp;
    const xff = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    if (xff) return xff;
  }
  return req.socket.remoteAddress || 'unknown';
}

function isRateLimited(ip) {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry) return false;
  if (now >= entry.resetAt) {
    loginAttempts.delete(ip);
    return false;
  }
  return entry.count >= LOGIN_MAX_FAILS;
}

function recordLoginFailure(ip) {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now >= entry.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
  } else {
    entry.count++;
  }
}

function createSession() {
  const now = Date.now();
  if (sessions.size > 200) {
    for (const [k, exp] of sessions) {
      if (now >= exp) sessions.delete(k);
    }
  }
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(sha256Hex(token), now + SESSION_TTL_MS);
  return token;
}

function isRequestAdmin(req) {
  if (!AUTH_REQUIRED) return true;
  const token = parseCookies(req)[SESSION_COOKIE];
  if (!token) return false;
  const hash = sha256Hex(token);
  const exp = sessions.get(hash);
  if (!exp) return false;
  if (Date.now() >= exp) {
    sessions.delete(hash);
    return false;
  }
  return true;
}

function destroySession(req) {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (token) sessions.delete(sha256Hex(token));
}

function buildSessionCookie(token, maxAgeSec, secure) {
  const parts = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Lax',
    `Path=${BASE_PATH || '/'}`,
    `Max-Age=${maxAgeSec}`,
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

function collectPublishedMediaSet() {
  const allowed = new Set();
  const scan = (text) => {
    if (!text) return;
    let m;
    MEDIA_REF_RE.lastIndex = 0;
    while ((m = MEDIA_REF_RE.exec(text)) !== null) {
      allowed.add(m[1]);
    }
  };
  for (const post of readAllPosts()) {
    if (!post.draft) scan(post.body);
  }
  scan(readAbout().body);
  return allowed;
}

function stripPrivateFields(post) {
  return {
    id: post.id,
    ...(post.isAbout ? { isAbout: true } : {}),
    title: post.title,
    date: post.date,
    tags: post.tags,
    draft: post.draft,
    links: post.links,
    body: post.body,
  };
}

function hmacSHA256(key, data) {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
}

function encodeS3Key(key) {
  return key.split('/').map((seg) => encodeURIComponent(seg)).join('/');
}

async function r2Request(cfg, method, key, { body = null, contentType = '', cacheControl = '' } = {}) {
  const url = new URL(`${cfg.endpoint}/${encodeURIComponent(cfg.bucket)}/${encodeS3Key(key)}`);
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const region = 'auto';
  const service = 's3';
  const payloadHash = body ? sha256Hex(body) : sha256Hex('');

  const headers = {
    host: url.host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  };
  if (contentType) headers['content-type'] = contentType;
  if (cacheControl) headers['cache-control'] = cacheControl;

  const sortedKeys = Object.keys(headers).sort();
  const canonicalHeaders = sortedKeys.map((k) => `${k}:${headers[k]}\n`).join('');
  const signedHeaders = sortedKeys.join(';');
  const canonicalRequest = [
    method,
    url.pathname,
    url.searchParams.toString(),
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSHA256(`AWS4${cfg.secretAccessKey}`, dateStamp);
  const kRegion = hmacSHA256(kDate, region);
  const kService = hmacSHA256(kRegion, service);
  const kSigning = hmacSHA256(kService, 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign, 'utf8').digest('hex');

  const fetchHeaders = {
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
    authorization: `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
  if (contentType) fetchHeaders['content-type'] = contentType;
  if (cacheControl) fetchHeaders['cache-control'] = cacheControl;

  return fetch(url, {
    method,
    headers: fetchHeaders,
    body: body || undefined,
  });
}

function readPostFile(id) {
  const filePath = postPathFor(id);
  if (!filePath || !fs.existsSync(filePath)) return null;
  const raw = fs.readFileSync(filePath, 'utf8');
  const parsed = parseMarkdown(raw, id);
  return {
    id,
    ...parsed,
    version: hashContent(raw),
  };
}

function readAllPosts() {
  if (!fs.existsSync(POSTS_DIR)) return [];
  const entries = fs.readdirSync(POSTS_DIR, { withFileTypes: true });
  const posts = [];
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.md') || entry.name.startsWith('.')) continue;
    const id = entry.name.slice(0, -3);
    if (!ID_RE.test(id)) continue;
    const post = readPostFile(id);
    if (post) posts.push(post);
  }
  posts.sort((a, b) => (b.date || '').localeCompare(a.date || '') || a.id.localeCompare(b.id));
  return posts;
}

function readAbout() {
  if (!fs.existsSync(ABOUT_FILE)) {
    return {
      id: '__about__',
      isAbout: true,
      title: 'About',
      date: todayISO(),
      tags: [],
      draft: false,
      links: {},
      body: 'Write a short intro about yourself here.',
      version: '',
    };
  }
  const raw = fs.readFileSync(ABOUT_FILE, 'utf8');
  const parsed = parseMarkdown(raw, 'About');
  return {
    id: '__about__',
    isAbout: true,
    ...parsed,
    tags: [],
    draft: false,
    links: {},
    version: hashContent(raw),
  };
}

function sendJSON(res, status, data, extraHeaders = {}) {
  const payload = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(payload);
}

function sendError(res, status, message, extra = {}) {
  sendJSON(res, status, { error: message, ...extra });
}

function readBinaryBody(req, limitBytes = MEDIA_MAX_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > limitBytes) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function readBody(req, limitBytes = 2 * 1024 * 1024) {
  return readBinaryBody(req, limitBytes).then((buf) => buf.toString('utf8'));
}

async function readJSON(req) {
  const raw = await readBody(req);
  if (!raw.trim()) return {};
  return JSON.parse(raw);
}

function checkSameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true; // curl / non-browser clients
  const host = req.headers.host;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

async function handleAPI(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD' && !checkSameOrigin(req)) {
    return sendError(res, 403, 'Cross-origin write request rejected');
  }

  const isAdmin = isRequestAdmin(req);

  if (req.method === 'GET' && pathname === '/api/health') {
    return sendJSON(res, 200, { ok: true });
  }

  if (req.method === 'GET' && pathname === '/api/config') {
    return sendJSON(res, 200, {
      siteTitle: SITE_TITLE,
      basePath: BASE_PATH,
      authRequired: AUTH_REQUIRED,
      authMode: AUTH_MODE,
      isAdmin,
    });
  }

  if (req.method === 'GET' && pathname === '/api/auth/cf') {
    if (AUTH_MODE !== 'cf') {
      return sendError(res, 404, 'Cloudflare Access login is not enabled');
    }
    const jwt = String(req.headers['cf-access-jwt-assertion'] || '').trim();
    if (!jwt) {
      res.writeHead(401, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end('Missing Cf-Access-Jwt-Assertion header. Protect /api/auth/cf with Cloudflare Access.');
    }
    let result;
    try {
      result = await verifyCfAccessJwt(jwt);
    } catch (err) {
      console.error('[lid-blog] CF Access verify error:', err.message);
      res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end('Failed to verify Cloudflare Access token.');
    }
    if (!result.ok) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(`Cloudflare Access rejected: ${result.reason}`);
    }
    const token = createSession();
    const cookie = buildSessionCookie(token, Math.floor(SESSION_TTL_MS / 1000), isRequestHttps(req));
    res.writeHead(302, {
      Location: `${BASE_PATH}/`,
      'Set-Cookie': cookie,
      'Cache-Control': 'no-store',
    });
    return res.end();
  }

  if (req.method === 'POST' && pathname === '/api/auth/login') {
    if (AUTH_MODE === 'none') {
      return sendJSON(res, 200, { ok: true, authRequired: false, authMode: 'none', isAdmin: true });
    }
    if (AUTH_MODE !== 'password') {
      return sendError(res, 403, 'Cloudflare Access is enabled; sign in via /api/auth/cf');
    }
    const ip = getClientIP(req);
    if (isRateLimited(ip)) {
      return sendError(res, 429, 'Too many failed attempts; try again in 15 minutes');
    }
    let body;
    try {
      body = await readJSON(req);
    } catch {
      return sendError(res, 400, 'Invalid JSON body');
    }
    if (!timingSafePasswordMatch(body.password)) {
      recordLoginFailure(ip);
      return sendError(res, 401, 'Invalid password');
    }
    loginAttempts.delete(ip);
    const token = createSession();
    const cookie = buildSessionCookie(token, Math.floor(SESSION_TTL_MS / 1000), isRequestHttps(req));
    return sendJSON(res, 200, { ok: true, authRequired: true, isAdmin: true }, { 'Set-Cookie': cookie });
  }

  if (req.method === 'POST' && pathname === '/api/auth/logout') {
    destroySession(req);
    const cookie = buildSessionCookie('', 0, isRequestHttps(req));
    return sendJSON(res, 200, { ok: true, authRequired: AUTH_REQUIRED, authMode: AUTH_MODE, isAdmin: !AUTH_REQUIRED }, { 'Set-Cookie': cookie });
  }

  if (req.method === 'GET' && pathname === '/api/media/config') {
    if (!isAdmin) {
      return sendJSON(res, 200, { r2Configured: false, publicUrl: null });
    }
    const cfg = getR2Config();
    return sendJSON(res, 200, {
      r2Configured: cfg.configured,
      publicUrl: cfg.configured ? cfg.publicUrl : null,
    });
  }

  if (req.method === 'POST' && pathname === '/api/media') {
    if (!isAdmin) return sendError(res, 401, 'Sign in required');
    const buf = await readBinaryBody(req, MEDIA_MAX_BYTES);
    if (!buf.length) return sendError(res, 400, 'Image payload is empty');
    const info = detectImageType(buf);
    if (!info) {
      return sendError(res, 415, 'Only PNG, JPG, WebP, GIF, and AVIF images are supported (SVG is not allowed)');
    }
    const hash = sha256Hex(buf).slice(0, 16);
    const filename = `${hash}.${info.ext}`;
    const target = path.join(MEDIA_DIR, filename);
    const existed = fs.existsSync(target);
    if (!existed) {
      atomicWriteBuffer(target, buf);
    }
    const url = `/media/${filename}`;
    return sendJSON(res, existed ? 200 : 201, {
      filename,
      url,
      contentType: info.contentType,
      size: buf.length,
      existed,
      markdown: `![](${url})`,
    });
  }

  if (req.method === 'POST' && pathname === '/api/media/sync') {
    if (!isAdmin) return sendError(res, 401, 'Sign in required');
    const cfg = getR2Config();
    if (!cfg.configured) {
      return sendError(res, 503, 'R2 environment variables are not configured');
    }
    let body;
    try {
      body = await readJSON(req);
    } catch {
      return sendError(res, 400, 'Invalid JSON body');
    }
    const requested = new Set();
    if (Array.isArray(body.files)) {
      for (const item of body.files) {
        const s = String(item || '').trim().replace(/^\/media\//, '');
        if (MEDIA_NAME_RE.test(s)) requested.add(s);
      }
    }
    if (typeof body.postId === 'string' && body.postId) {
      const post = body.postId === '__about__' ? readAbout() : readPostFile(body.postId);
      if (post) {
        let m;
        MEDIA_REF_RE.lastIndex = 0;
        while ((m = MEDIA_REF_RE.exec(post.body || '')) !== null) {
          requested.add(m[1]);
        }
      }
    }

    const map = {};
    let uploaded = 0;
    let skipped = 0;
    const missing = [];
    for (const filename of requested) {
      const filePath = path.join(MEDIA_DIR, filename);
      if (!fs.existsSync(filePath)) {
        missing.push(filename);
        continue;
      }
      const key = `${cfg.prefix}${filename}`;
      const ext = path.extname(filename).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      const headRes = await r2Request(cfg, 'HEAD', key);
      if (headRes.status === 200) {
        skipped++;
      } else if (headRes.status === 404) {
        const buf = fs.readFileSync(filePath);
        const putRes = await r2Request(cfg, 'PUT', key, {
          body: buf,
          contentType,
          cacheControl: 'public, max-age=31536000, immutable',
        });
        if (!putRes.ok) {
          const detail = await putRes.text().catch(() => '');
          return sendError(res, 502, `R2 upload failed (${putRes.status})`, { file: filename, detail: detail.slice(0, 200) });
        }
        uploaded++;
      } else {
        const detail = await headRes.text().catch(() => '');
        return sendError(res, 502, `R2 check failed (${headRes.status})`, { file: filename, detail: detail.slice(0, 200) });
      }
      map[`/media/${filename}`] = `${cfg.publicUrl}/${encodeS3Key(key)}`;
    }
    return sendJSON(res, 200, {
      map,
      uploaded,
      skipped,
      missing,
      publicUrl: cfg.publicUrl,
    });
  }

  if (req.method === 'GET' && pathname === '/api/posts') {
    const allPosts = readAllPosts();
    const about = readAbout();
    return sendJSON(res, 200, {
      posts: isAdmin ? allPosts : allPosts.filter((p) => !p.draft).map(stripPrivateFields),
      about: isAdmin ? about : stripPrivateFields(about),
    });
  }

  if (req.method === 'PUT' && pathname === '/api/about') {
    if (!isAdmin) return sendError(res, 401, 'Sign in required');
    let body;
    try {
      body = await readJSON(req);
    } catch {
      return sendError(res, 400, 'Invalid JSON body');
    }
    const existing = readAbout();
    if (typeof body.version === 'string' && body.version && existing.version && body.version !== existing.version) {
      return sendError(res, 409, 'About page was modified on another device or editor', { post: existing });
    }
    const data = sanitizePostPayload(
      {
        title: typeof body.title === 'string' ? body.title : existing.title,
        date: typeof body.date === 'string' ? body.date : todayISO(),
        tags: [],
        draft: false,
        links: {},
        body: typeof body.body === 'string' ? body.body : existing.body,
      },
      existing
    );
    const raw = serializeMarkdown(data);
    atomicWrite(ABOUT_FILE, raw);
    return sendJSON(res, 200, {
      id: '__about__',
      isAbout: true,
      ...data,
      version: hashContent(raw),
    });
  }

  if (req.method === 'POST' && pathname === '/api/posts') {
    if (!isAdmin) return sendError(res, 401, 'Sign in required');
    let body;
    try {
      body = await readJSON(req);
    } catch {
      return sendError(res, 400, 'Invalid JSON body');
    }
    const id = body.id && ID_RE.test(body.id) && !fs.existsSync(path.join(POSTS_DIR, `${body.id}.md`))
      ? body.id
      : uniqueId(body.id || body.title || `p-${Date.now()}`);
    const data = sanitizePostPayload(body, {
      title: 'Untitled Draft',
      date: todayISO(),
      tags: [],
      draft: true,
      links: {},
      body: '',
    });
    const raw = serializeMarkdown(data);
    atomicWrite(postPathFor(id), raw);
    return sendJSON(res, 201, { id, ...data, version: hashContent(raw) });
  }

  if (req.method === 'POST' && pathname === '/api/import') {
    if (!isAdmin) return sendError(res, 401, 'Sign in required');
    let body;
    try {
      body = await readJSON(req);
    } catch {
      return sendError(res, 400, 'Invalid JSON body');
    }
    const rawInput = typeof body.content === 'string' ? body.content : '';
    const filename = typeof body.filename === 'string' ? body.filename : 'imported.md';
    if (!rawInput.trim()) {
      return sendError(res, 400, 'File is empty');
    }
    const id = uniqueId(filename);
    const parsed = parseMarkdown(rawInput, filename.replace(/\.(md|markdown|txt)$/i, '') || 'Imported Post');
    const data = sanitizePostPayload(parsed);
    const raw = serializeMarkdown(data);
    atomicWrite(postPathFor(id), raw);
    return sendJSON(res, 201, { id, ...data, version: hashContent(raw) });
  }

  const exportMatch = pathname.match(/^\/api\/posts\/([^/]+)\/export$/);
  if (req.method === 'GET' && exportMatch) {
    const id = decodeURIComponent(exportMatch[1]);
    if (id === '__about__') {
      const about = readAbout();
      const md = serializeMarkdown(about);
      res.writeHead(200, {
        'Content-Type': 'text/markdown; charset=utf-8',
        'Content-Disposition': 'attachment; filename="about.md"',
        'Cache-Control': 'no-store',
      });
      return res.end(md);
    }
    const filePath = postPathFor(id);
    const post = readPostFile(id);
    if (!filePath || !post || (!isAdmin && post.draft)) {
      return sendError(res, 404, 'Post not found');
    }
    const md = fs.readFileSync(filePath, 'utf8');
    res.writeHead(200, {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Content-Disposition': `attachment; filename="${id}.md"`,
      'Cache-Control': 'no-store',
    });
    return res.end(md);
  }

  const postMatch = pathname.match(/^\/api\/posts\/([^/]+)$/);
  if (postMatch) {
    const id = decodeURIComponent(postMatch[1]);
    if (!ID_RE.test(id)) return sendError(res, 400, 'Invalid post ID');
    const filePath = postPathFor(id);

    if (req.method === 'GET') {
      const post = readPostFile(id);
      if (!post || (!isAdmin && post.draft)) return sendError(res, 404, 'Post not found');
      return sendJSON(res, 200, isAdmin ? post : stripPrivateFields(post));
    }

    if (req.method === 'PUT') {
      if (!isAdmin) return sendError(res, 401, 'Sign in required');
      const existing = readPostFile(id);
      if (!existing) return sendError(res, 404, 'Post not found');
      let body;
      try {
        body = await readJSON(req);
      } catch {
        return sendError(res, 400, 'Invalid JSON body');
      }
      if (typeof body.version === 'string' && body.version && body.version !== existing.version) {
        return sendError(res, 409, 'File was modified on another device or editor', { post: existing });
      }
      const data = sanitizePostPayload(body, existing);
      const raw = serializeMarkdown(data);
      atomicWrite(filePath, raw);
      return sendJSON(res, 200, { id, ...data, version: hashContent(raw) });
    }

    if (req.method === 'DELETE') {
      if (!isAdmin) return sendError(res, 401, 'Sign in required');
      if (!fs.existsSync(filePath)) return sendError(res, 404, 'Post not found');
      fs.mkdirSync(TRASH_DIR, { recursive: true });
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      fs.renameSync(filePath, path.join(TRASH_DIR, `${id}-${stamp}.md`));
      return sendJSON(res, 200, { ok: true, id });
    }
  }

  return sendError(res, 404, 'API endpoint not found');
}

function serveStatic(res, pathname) {
  let rel = pathname === '/' ? '/index.html' : pathname;
  try {
    rel = decodeURIComponent(rel);
  } catch {
    res.writeHead(400);
    return res.end('Bad Request');
  }

  const normalized = path.normalize(rel).replace(/^(\.\.[/\\])+/, '');
  const filePath = path.join(PUBLIC_DIR, normalized);
  if (!filePath.startsWith(PUBLIC_DIR + path.sep) && filePath !== path.join(PUBLIC_DIR, 'index.html')) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    const ext = path.extname(filePath).toLowerCase();
    if (ext === '.html' && filePath === path.join(PUBLIC_DIR, 'index.html')) {
      const rawHtml = fs.readFileSync(filePath, 'utf8');
      const injected = rawHtml.replace(
        '</head>',
        `  <script>window.__LID_BASE__ = ${JSON.stringify(BASE_PATH)};</script>\n</head>`
      );
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext],
        'Cache-Control': 'no-cache',
      });
      return res.end(injected);
    }
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    return fs.createReadStream(filePath).pipe(res);
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not Found');
}

function serveMedia(req, res, pathname, url) {
  const filename = pathname.slice('/media/'.length);
  if (!MEDIA_NAME_RE.test(filename)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end('Not Found');
  }
  const filePath = path.join(MEDIA_DIR, filename);
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end('Not Found');
  }
  let cacheControl = 'public, max-age=31536000, immutable';
  if (AUTH_REQUIRED) {
    const isPublished = collectPublishedMediaSet().has(filename);
    if (!isPublished) {
      if (!isRequestAdmin(req)) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        return res.end('Not Found');
      }
      cacheControl = 'private, no-store';
    }
  }
  const stat = fs.statSync(filePath);
  const ext = path.extname(filename).toLowerCase();
  const headers = {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'Content-Length': stat.size,
    'Cache-Control': cacheControl,
    'X-Content-Type-Options': 'nosniff',
  };
  if (url.searchParams.get('download') === '1') {
    headers['Content-Disposition'] = `attachment; filename="${filename}"`;
  }
  res.writeHead(200, headers);
  if (req.method === 'HEAD') return res.end();
  return fs.createReadStream(filePath).pipe(res);
}

async function handleRequest(req, res) {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  let pathname = url.pathname;

  if (BASE_PATH) {
    if (pathname === BASE_PATH) {
      res.writeHead(302, { Location: `${BASE_PATH}/${url.search}`, 'Cache-Control': 'no-store' });
      return res.end();
    }
    if (!pathname.startsWith(`${BASE_PATH}/`)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Not Found');
    }
    pathname = pathname.slice(BASE_PATH.length);
  }

  try {
    if (pathname.startsWith('/api/')) {
      return await handleAPI(req, res, pathname);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Method Not Allowed');
    }
    if (pathname.startsWith('/media/')) {
      return serveMedia(req, res, pathname, url);
    }
    return serveStatic(res, pathname);
  } catch (err) {
    if (err && err.message === 'PAYLOAD_TOO_LARGE') {
      return sendError(res, 413, 'Payload too large');
    }
    console.error('[lid-blog]', err);
    if (!res.headersSent) {
      return sendError(res, 500, 'Internal server error');
    }
  }
}

for (const host of HOSTS) {
  const server = http.createServer(handleRequest);
  server.listen(PORT, host, () => {
    console.log(`lid-blog listening at http://${host}:${PORT}${BASE_PATH || '/'} (auth: ${AUTH_MODE}, content: ${CONTENT_DIR})`);
  });
}
