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

const MEDIA_MAX_BYTES = (() => {
  const n = Number(process.env.MEDIA_MAX_BYTES);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 500 * 1024 * 1024;
})();
const UPLOAD_CHUNK_BYTES = (() => {
  const n = Number(process.env.MEDIA_CHUNK_BYTES);
  if (Number.isFinite(n) && n >= 64 * 1024 && n <= 64 * 1024 * 1024) return Math.floor(n);
  return 16 * 1024 * 1024;
})();
const UPLOAD_STALE_MS = 24 * 60 * 60 * 1000;
const GC_GRACE_MS = (() => {
  const n = Number(process.env.MEDIA_GC_GRACE_MS);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 10 * 60 * 1000;
})();
const UPLOADS_DIR = path.join(MEDIA_DIR, '.uploads');
const TRASH_MEDIA_DIR = path.join(TRASH_DIR, 'media');
const MANIFEST_FILE = path.join(CONTENT_DIR, '.media-manifest.json');

const ALLOWED_MEDIA_EXTS = {
  png: { ext: 'png', contentType: 'image/png', isVideo: false },
  jpg: { ext: 'jpg', contentType: 'image/jpeg', isVideo: false },
  jpeg: { ext: 'jpg', contentType: 'image/jpeg', isVideo: false },
  webp: { ext: 'webp', contentType: 'image/webp', isVideo: false },
  gif: { ext: 'gif', contentType: 'image/gif', isVideo: false },
  avif: { ext: 'avif', contentType: 'image/avif', isVideo: false },
  mp4: { ext: 'mp4', contentType: 'video/mp4', isVideo: true },
  webm: { ext: 'webm', contentType: 'video/webm', isVideo: true },
  mov: { ext: 'mov', contentType: 'video/quicktime', isVideo: true },
};
const CONTENT_TYPE_TO_EXT = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
};
const VIDEO_EXT_RE = /\.(mp4|webm|mov)$/i;
const MEDIA_NAME_RE = /^[a-f0-9]{16}(?:[a-f0-9]{48})?\.(png|jpg|webp|gif|avif|mp4|webm|mov)$/;
const LEGACY_MEDIA_NAME_RE = /^[a-f0-9]{16}\.(png|jpg|webp|gif|avif|mp4|webm|mov)$/;
const MEDIA_REF_RE = /\/media\/([a-f0-9]{16}(?:[a-f0-9]{48})?\.(?:png|jpg|webp|gif|avif|mp4|webm|mov))/g;
const UPLOAD_ID_RE = /^[a-f0-9]{32}$/;

const activeUploads = new Map(); // uploadId -> session (backed by .uploads/<id>.json + .part)
const legacyFileHashCache = new Map(); // legacyFilename -> { size, mtimeMs, fullHash, ext }
let lastManifestDigest = '';
const mediaIndex = {
  publishedMediaSet: new Set(),
  publishedRefCount: new Map(),
  allMediaSet: new Set(),
  trashMediaSet: new Set(),
  refsByFile: new Map(), // filename -> [{ id, title, draft, isAbout, inTrash }]
  parseErrors: [],
  legacyHashToFile: new Map(), // `${fullHash}.${ext}` -> legacyFilename
  rebuiltAt: 0,
};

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
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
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
      .replace(/\\([\\n"])/g, (_, c) => (c === 'n' ? '\n' : c));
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
    /[:#[\]{}&*!|>'"%@`,，]/.test(s) ||
    /^(true|false|null|yes|no|on|off|~)$/i.test(s) ||
    /^-?\d+(\.\d+)?$/.test(s) ||
    s.includes('\n');
  if (!needsQuote) return s;
  return `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`;
}

function parseInlineTagList(inner) {
  const out = [];
  let cur = '';
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (ch === '\\' && inDouble && i + 1 < inner.length) {
      cur += ch + inner[++i];
      continue;
    }
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
      cur += ch;
    } else if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      cur += ch;
    } else if ((ch === ',' || ch === '，') && !inSingle && !inDouble) {
      const val = unquoteYAML(cur);
      if (val) out.push(val);
      cur = '';
    } else {
      cur += ch;
    }
  }
  const last = unquoteYAML(cur);
  if (last) out.push(last);
  return out;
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

function parseMarkdown(raw, fallbackId = 'untitled', { isAbout = false } = {}) {
  const text = String(raw || '').replace(/\r\n/g, '\n');
  let title = fallbackId;
  let date = todayISO();
  let tags = [];
  let draft = isAbout ? false : true; // fail-closed: private unless explicitly draft: false
  const links = {};
  let body = text;
  let parseError = null;
  let sawDraft = false;

  if (!text.startsWith('---\n')) {
    if (!isAbout) {
      parseError = 'Missing frontmatter';
    }
  } else {
    const closeMatch = text.slice(4).match(/(?:^|\n)---(?=\n|$)/);
    if (!closeMatch) {
      parseError = 'Unterminated frontmatter';
      draft = true;
    } else {
      const fmRaw = text.slice(4, 4 + closeMatch.index);
      const fmLines = fmRaw ? fmRaw.split('\n') : [];
      const afterIdx = 4 + closeMatch.index + closeMatch[0].length;
      const after = text.slice(afterIdx);
      const newlineAfter = after.startsWith('\n') ? after.slice(1) : after;
      body = newlineAfter.replace(/^\n/, '');

      let section = null; // 'links' | 'tags' | null
      for (const line of fmLines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;

        if (section === 'links') {
          if (/^\s+\S/.test(line)) {
            const pair = splitKeyValue(trimmed);
            if (pair) {
              const k = unquoteYAML(pair[0]);
              const v = unquoteYAML(pair[1]);
              if (k && v) links[k] = v;
            } else {
              parseError = parseError || 'Malformed frontmatter link entry';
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
        if (!pair) {
          parseError = parseError || 'Malformed frontmatter line';
          continue;
        }
        const key = pair[0].trim();
        const val = pair[1].trim();

        if (key === 'title' && val) {
          title = unquoteYAML(val);
        } else if (key === 'date' && val) {
          const d = unquoteYAML(val).slice(0, 10);
          if (/^\d{4}-\d{2}-\d{2}$/.test(d)) date = d;
        } else if (key === 'draft') {
          sawDraft = true;
          const v = unquoteYAML(val).toLowerCase();
          if (v === 'false') {
            draft = false;
          } else if (v === 'true') {
            draft = true;
          } else {
            draft = true;
            parseError = parseError || `Invalid draft value: ${val}`;
          }
        } else if (key === 'tags') {
          if (!val) {
            section = 'tags';
            tags = [];
          } else {
            const inner = val.replace(/^\[|\]$/g, '').trim();
            tags = inner ? parseInlineTagList(inner) : [];
          }
        } else if (key === 'links') {
          section = 'links';
        }
      }

      if (!isAbout && !sawDraft) {
        draft = true;
        parseError = parseError || 'Missing draft frontmatter field';
      }
    }
  }

  if (parseError && !isAbout) {
    draft = true;
  }

  return { title, date, tags, draft, links, body, parseError };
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

  const draft = typeof input.draft === 'boolean'
    ? input.draft
    : (fallback.draft !== undefined ? Boolean(fallback.draft) : true);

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

function generateUniquePostId(dateStr) {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(dateStr || '') ? dateStr : todayISO();
  for (let i = 0; i < 32; i++) {
    const candidate = `${date}-${crypto.randomBytes(4).toString('hex')}`;
    if (!fs.existsSync(path.join(POSTS_DIR, `${candidate}.md`))) return candidate;
  }
  return `${date}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
}

function sanitizeDownloadBaseName(raw, fallback = 'file') {
  const cleaned = String(raw || '')
    .normalize('NFC')
    .replace(/[\r\n\t\0]/g, ' ')
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/^\.+|\.+$/g, '')
    .trim();
  if (!cleaned) return fallback;
  // Cap at ~100 UTF-8 bytes to stay safely below filesystem limits
  let out = '';
  let bytes = 0;
  for (const ch of cleaned) {
    const b = Buffer.byteLength(ch, 'utf8');
    if (bytes + b > 100) break;
    out += ch;
    bytes += b;
  }
  return out.trim().replace(/^\.+|\.+$/g, '') || fallback;
}

function buildContentDisposition(readableBase, extWithDot, asciiFallback) {
  const safeFallback = String(asciiFallback || `download${extWithDot}`).replace(/[^a-zA-Z0-9._-]/g, '_');
  const fullName = `${sanitizeDownloadBaseName(readableBase, path.basename(safeFallback, extWithDot))}${extWithDot}`;
  const encoded = encodeURIComponent(fullName).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `attachment; filename="${safeFallback}"; filename*=UTF-8''${encoded}`;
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

function resolveDeclaredMediaType(filename, contentType = '') {
  const rawExt = path.extname(String(filename || '').trim()).toLowerCase().replace(/^\./, '');
  if (rawExt) {
    if (rawExt === 'svg') return null;
    return ALLOWED_MEDIA_EXTS[rawExt] || null;
  }
  const ct = String(contentType || '').split(';')[0].trim().toLowerCase();
  if (!ct || ct === 'image/svg+xml') return null;
  const extFromCt = CONTENT_TYPE_TO_EXT[ct];
  return extFromCt ? ALLOWED_MEDIA_EXTS[extFromCt] : null;
}

function detectMediaType(buf, claimedExt = '') {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  // Explicitly reject text/XML/SVG/HTML signatures
  const headText = buf.subarray(0, Math.min(buf.length, 64)).toString('utf8').trimStart().toLowerCase();
  if (
    headText.startsWith('<svg') ||
    headText.startsWith('<?xml') ||
    headText.startsWith('<!doctype') ||
    headText.startsWith('<html') ||
    headText.startsWith('<script')
  ) {
    return null;
  }
  // PNG
  if (
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
    buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a
  ) {
    return ALLOWED_MEDIA_EXTS.png;
  }
  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return ALLOWED_MEDIA_EXTS.jpg;
  }
  // GIF
  const head6 = buf.toString('ascii', 0, 6);
  if (head6 === 'GIF87a' || head6 === 'GIF89a') {
    return ALLOWED_MEDIA_EXTS.gif;
  }
  // WebP
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    return ALLOWED_MEDIA_EXTS.webp;
  }
  // WebM (EBML header + webm docType)
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    if (buf.subarray(0, Math.min(buf.length, 64)).includes(Buffer.from('webm'))) {
      return ALLOWED_MEDIA_EXTS.webm;
    }
    return null;
  }
  // ISO Base Media (AVIF / MP4 / MOV)
  if (buf.toString('ascii', 4, 8) === 'ftyp') {
    const boxSize = Math.min(buf.length, Math.max(12, buf.readUInt32BE(0)));
    const majorBrand = buf.toString('ascii', 8, 12);
    const brands = [majorBrand];
    for (let off = 16; off + 4 <= boxSize; off += 4) {
      brands.push(buf.toString('ascii', off, off + 4));
    }
    if (brands.includes('avif') || brands.includes('avis')) {
      return ALLOWED_MEDIA_EXTS.avif;
    }
    const mp4Brands = new Set([
      'isom', 'iso2', 'iso3', 'iso4', 'iso5', 'iso6',
      'mp41', 'mp42', 'avc1', 'M4V ', 'm4v ', 'mp71',
      'dash', 'msdh', 'msix', 'hev1', 'hvc1', 'f4v ', '3gp4', '3gp5',
    ]);
    const hasQt = brands.includes('qt  ');
    const hasMp4 = brands.some((b) => mp4Brands.has(b));
    if (majorBrand === 'qt  ' || (hasQt && (claimedExt === 'mov' || !hasMp4))) {
      return ALLOWED_MEDIA_EXTS.mov;
    }
    if (hasMp4) {
      return ALLOWED_MEDIA_EXTS.mp4;
    }
  }
  return null;
}

function hashFileSyncChunked(filePath) {
  const hash = crypto.createHash('sha256');
  const fd = fs.openSync(filePath, 'r');
  const buf = Buffer.allocUnsafe(256 * 1024);
  try {
    let bytesRead;
    while ((bytesRead = fs.readSync(fd, buf, 0, buf.length, null)) > 0) {
      hash.update(bytesRead === buf.length ? buf : buf.subarray(0, bytesRead));
    }
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest('hex');
}

function streamFileSha256AndHeader(filePath, headerLimit = 64) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const headerChunks = [];
    let headerLen = 0;
    let totalBytes = 0;
    const stream = fs.createReadStream(filePath, { highWaterMark: 256 * 1024 });
    stream.on('data', (chunk) => {
      totalBytes += chunk.length;
      hash.update(chunk);
      if (headerLen < headerLimit) {
        const need = headerLimit - headerLen;
        const slice = chunk.length <= need ? chunk : chunk.subarray(0, need);
        headerChunks.push(Buffer.from(slice));
        headerLen += slice.length;
      }
    });
    stream.on('error', reject);
    stream.on('end', () => {
      resolve({
        sha256: hash.digest('hex'),
        header: Buffer.concat(headerChunks),
        size: totalBytes,
      });
    });
  });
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

function stripMarkdownCode(text) {
  if (!text) return '';
  return String(text)
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/~~~[\s\S]*?~~~/g, ' ')
    .replace(/`[^`\n]+`/g, ' ');
}

function extractMediaRefs(text, { ignoreCode = false } = {}) {
  const found = new Set();
  if (!text) return found;
  const source = ignoreCode ? stripMarkdownCode(text) : String(text);
  let m;
  MEDIA_REF_RE.lastIndex = 0;
  while ((m = MEDIA_REF_RE.exec(source)) !== null) {
    found.add(m[1]);
  }
  return found;
}

function refreshLegacyHashMap() {
  const nextMap = new Map();
  const seenFiles = new Set();
  if (fs.existsSync(MEDIA_DIR)) {
    const entries = fs.readdirSync(MEDIA_DIR, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile() || !LEGACY_MEDIA_NAME_RE.test(entry.name)) continue;
      seenFiles.add(entry.name);
      const filePath = path.join(MEDIA_DIR, entry.name);
      let stat;
      try {
        stat = fs.statSync(filePath);
      } catch {
        continue;
      }
      const ext = path.extname(entry.name).toLowerCase().slice(1);
      const cached = legacyFileHashCache.get(entry.name);
      let fullHash;
      if (cached && cached.size === stat.size && cached.mtimeMs === stat.mtimeMs) {
        fullHash = cached.fullHash;
      } else {
        try {
          fullHash = hashFileSyncChunked(filePath);
          legacyFileHashCache.set(entry.name, { size: stat.size, mtimeMs: stat.mtimeMs, fullHash, ext });
        } catch {
          continue;
        }
      }
      nextMap.set(`${fullHash}.${ext}`, entry.name);
    }
  }
  for (const key of Array.from(legacyFileHashCache.keys())) {
    if (!seenFiles.has(key)) legacyFileHashCache.delete(key);
  }
  mediaIndex.legacyHashToFile = nextMap;
}

function writePublishedManifestIfChanged() {
  const published = Array.from(mediaIndex.publishedMediaSet)
    .sort()
    .map((filename) => {
      const fullPath = path.join(MEDIA_DIR, filename);
      let size = null;
      try {
        const st = fs.statSync(fullPath);
        if (st.isFile()) size = st.size;
      } catch {}
      return { filename, size };
    });
  const payload = {
    parseErrors: mediaIndex.parseErrors,
    published,
  };
  const digest = sha256Hex(JSON.stringify(payload));
  if (digest === lastManifestDigest && fs.existsSync(MANIFEST_FILE)) return;
  lastManifestDigest = digest;
  try {
    atomicWrite(
      MANIFEST_FILE,
      JSON.stringify({ generatedAt: new Date().toISOString(), ...payload }, null, 2) + '\n'
    );
  } catch (err) {
    console.warn('[lid-blog] Failed to write media manifest:', err.message);
  }
}

function rebuildMediaIndex({ includeLegacyHashes = false } = {}) {
  const publishedMediaSet = new Set();
  const publishedRefCount = new Map();
  const allMediaSet = new Set();
  const trashMediaSet = new Set();
  const refsByFile = new Map();
  const parseErrors = [];

  const recordRef = (filename, refInfo) => {
    let list = refsByFile.get(filename);
    if (!list) {
      list = [];
      refsByFile.set(filename, list);
    }
    list.push(refInfo);
  };

  const addPublished = (refs) => {
    for (const name of refs) {
      publishedMediaSet.add(name);
      publishedRefCount.set(name, (publishedRefCount.get(name) || 0) + 1);
    }
  };

  if (fs.existsSync(POSTS_DIR)) {
    const entries = fs.readdirSync(POSTS_DIR, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith('.md') || entry.name.startsWith('.')) continue;
      const filePath = path.join(POSTS_DIR, entry.name);
      let raw;
      try {
        raw = fs.readFileSync(filePath, 'utf8');
      } catch (err) {
        parseErrors.push({ file: `posts/${entry.name}`, error: `Read failed: ${err.message}` });
        console.warn(`[lid-blog] Failed to read posts/${entry.name}:`, err.message);
        continue;
      }
      const id = entry.name.slice(0, -3);
      const rawRefs = extractMediaRefs(raw, { ignoreCode: false });
      for (const name of rawRefs) allMediaSet.add(name);

      if (!ID_RE.test(id)) {
        parseErrors.push({ file: `posts/${entry.name}`, error: 'Invalid post filename (must match ASCII ID pattern)' });
        console.warn(`[lid-blog] Skipped invalid post filename posts/${entry.name}`);
        for (const name of rawRefs) {
          recordRef(name, { id, title: entry.name, draft: true, isAbout: false, inTrash: false });
        }
        continue;
      }

      const parsed = parseMarkdown(raw, id);
      for (const name of rawRefs) {
        recordRef(name, { id, title: parsed.title || id, draft: Boolean(parsed.draft), isAbout: false, inTrash: false });
      }

      if (parsed.parseError) {
        parseErrors.push({ file: `posts/${entry.name}`, error: parsed.parseError });
        console.warn(`[lid-blog] Parse warning in posts/${entry.name}: ${parsed.parseError} (treated as draft: true)`);
      } else if (!parsed.draft) {
        addPublished(extractMediaRefs(parsed.body, { ignoreCode: true }));
      }
    }
  }

  if (fs.existsSync(ABOUT_FILE)) {
    try {
      const raw = fs.readFileSync(ABOUT_FILE, 'utf8');
      const parsed = parseMarkdown(raw, 'About', { isAbout: true });
      const rawRefs = extractMediaRefs(raw, { ignoreCode: false });
      for (const name of rawRefs) {
        allMediaSet.add(name);
        recordRef(name, { id: '__about__', title: parsed.title || 'About', draft: false, isAbout: true, inTrash: false });
      }
      if (parsed.parseError) {
        parseErrors.push({ file: 'about.md', error: parsed.parseError });
        console.warn(`[lid-blog] Parse warning in about.md: ${parsed.parseError}`);
      } else {
        addPublished(extractMediaRefs(parsed.body, { ignoreCode: true }));
      }
    } catch (err) {
      parseErrors.push({ file: 'about.md', error: `Read failed: ${err.message}` });
      console.warn('[lid-blog] Failed to read about.md:', err.message);
    }
  }

  if (fs.existsSync(TRASH_DIR)) {
    const entries = fs.readdirSync(TRASH_DIR, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith('.md') || entry.name.startsWith('.')) continue;
      const filePath = path.join(TRASH_DIR, entry.name);
      try {
        const raw = fs.readFileSync(filePath, 'utf8');
        for (const name of extractMediaRefs(raw, { ignoreCode: false })) {
          trashMediaSet.add(name);
          recordRef(name, { id: entry.name, title: entry.name.replace(/\.md$/, ''), draft: true, isAbout: false, inTrash: true });
        }
      } catch (err) {
        parseErrors.push({ file: `.trash/${entry.name}`, error: `Read failed: ${err.message}` });
      }
    }
  }

  mediaIndex.publishedMediaSet = publishedMediaSet;
  mediaIndex.publishedRefCount = publishedRefCount;
  mediaIndex.allMediaSet = allMediaSet;
  mediaIndex.trashMediaSet = trashMediaSet;
  mediaIndex.refsByFile = refsByFile;
  mediaIndex.parseErrors = parseErrors;
  mediaIndex.rebuiltAt = Date.now();

  if (includeLegacyHashes) {
    refreshLegacyHashMap();
  }
  writePublishedManifestIfChanged();
  return mediaIndex;
}

function uploadMetaPathFor(uploadId) {
  return path.join(UPLOADS_DIR, `${uploadId}.json`);
}

function uploadPartPathFor(uploadId) {
  return path.join(UPLOADS_DIR, `${uploadId}.part`);
}

function persistUploadMeta(session) {
  const payload = {
    id: session.id,
    ext: session.ext,
    contentType: session.contentType,
    isVideo: session.isVideo,
    expectedSize: session.expectedSize,
    createdAt: session.createdAt,
    updatedAt: session.updatedAt,
  };
  atomicWrite(uploadMetaPathFor(session.id), JSON.stringify(payload));
}

function loadUploadSession(uploadId) {
  if (!UPLOAD_ID_RE.test(uploadId)) return null;
  const cached = activeUploads.get(uploadId);
  if (cached) return cached;
  const metaPath = uploadMetaPathFor(uploadId);
  const partPath = uploadPartPathFor(uploadId);
  if (!fs.existsSync(metaPath) || !fs.existsSync(partPath)) return null;
  try {
    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    const stat = fs.statSync(partPath);
    if (!meta || meta.id !== uploadId || !ALLOWED_MEDIA_EXTS[meta.ext]) return null;
    if (!Number.isSafeInteger(meta.expectedSize) || meta.expectedSize <= 0 || stat.size > meta.expectedSize) return null;
    const session = {
      id: uploadId,
      ext: meta.ext,
      contentType: meta.contentType || ALLOWED_MEDIA_EXTS[meta.ext].contentType,
      isVideo: Boolean(meta.isVideo),
      expectedSize: meta.expectedSize,
      offset: stat.size,
      partPath,
      metaPath,
      createdAt: Number(meta.createdAt) || Date.now(),
      updatedAt: Number(meta.updatedAt) || stat.mtimeMs,
      writing: false,
    };
    activeUploads.set(uploadId, session);
    return session;
  } catch {
    return null;
  }
}

function removeUploadSessionFiles(uploadId) {
  activeUploads.delete(uploadId);
  try { if (fs.existsSync(uploadPartPathFor(uploadId))) fs.unlinkSync(uploadPartPathFor(uploadId)); } catch {}
  try { if (fs.existsSync(uploadMetaPathFor(uploadId))) fs.unlinkSync(uploadMetaPathFor(uploadId)); } catch {}
}

function cleanupStaleUploads(maxAgeMs = UPLOAD_STALE_MS) {
  const now = Date.now();
  let cleaned = 0;
  for (const [id, session] of activeUploads.entries()) {
    if (!session.writing && now - session.updatedAt > maxAgeMs) {
      removeUploadSessionFiles(id);
      cleaned++;
    }
  }
  if (!fs.existsSync(UPLOADS_DIR)) return cleaned;
  const activeIds = new Set(activeUploads.keys());
  const entries = fs.readdirSync(UPLOADS_DIR, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isFile() || (!entry.name.endsWith('.part') && !entry.name.endsWith('.json'))) continue;
    const id = entry.name.replace(/\.(part|json)$/, '');
    if (activeIds.has(id)) continue;
    const full = path.join(UPLOADS_DIR, entry.name);
    try {
      const stat = fs.statSync(full);
      if (now - stat.mtimeMs > maxAgeMs) {
        fs.unlinkSync(full);
        if (entry.name.endsWith('.part')) cleaned++;
      }
    } catch {}
  }
  return cleaned;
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

function readPostFile(id) {
  const filePath = postPathFor(id);
  if (!filePath || !fs.existsSync(filePath)) return null;
  const raw = fs.readFileSync(filePath, 'utf8');
  const parsed = parseMarkdown(raw, id);
  const { parseError, ...postFields } = parsed;
  return {
    id,
    ...postFields,
    ...(parseError ? { parseError } : {}),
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
  const parsed = parseMarkdown(raw, 'About', { isAbout: true });
  const { parseError, ...aboutFields } = parsed;
  return {
    id: '__about__',
    isAbout: true,
    ...aboutFields,
    tags: [],
    draft: false,
    links: {},
    ...(parseError ? { parseError } : {}),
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

function streamChunkToPart(req, session, maxChunk) {
  return new Promise((resolve, reject) => {
    const startOffset = session.offset;
    let received = 0;
    let reqEnded = false;
    let failedErr = null;
    let settled = false;

    const ws = fs.createWriteStream(session.partPath, {
      flags: 'r+',
      start: startOffset,
      highWaterMark: 256 * 1024,
    });

    const rollbackAndReject = (err) => {
      if (settled) return;
      settled = true;
      try {
        if (fs.existsSync(session.partPath)) {
          fs.truncateSync(session.partPath, startOffset);
        }
      } catch {}
      reject(err);
    };

    const fail = (err) => {
      if (failedErr) return;
      failedErr = err;
      req.pause();
      ws.destroy();
    };

    req.on('data', (chunk) => {
      if (failedErr) return;
      received += chunk.length;
      if (received > maxChunk) {
        fail(Object.assign(new Error('Chunk exceeds allowed size'), { code: 'CHUNK_TOO_LARGE' }));
        return;
      }
      if (!ws.write(chunk)) {
        req.pause();
      }
    });

    ws.on('drain', () => {
      if (!failedErr) req.resume();
    });

    req.on('end', () => {
      reqEnded = true;
      if (!failedErr) {
        ws.end();
      }
    });

    req.on('aborted', () => {
      fail(Object.assign(new Error('Client aborted upload'), { code: 'CLIENT_ABORTED' }));
    });

    req.on('close', () => {
      if (!reqEnded) {
        fail(Object.assign(new Error('Client disconnected mid-chunk'), { code: 'CLIENT_ABORTED' }));
      }
    });

    req.on('error', (err) => {
      fail(err);
    });

    ws.on('error', (err) => {
      fail(err);
    });

    ws.on('close', () => {
      if (failedErr) {
        return rollbackAndReject(failedErr);
      }
      if (!reqEnded) {
        return rollbackAndReject(Object.assign(new Error('Upload stream closed prematurely'), { code: 'CLIENT_ABORTED' }));
      }
      if (!settled) {
        settled = true;
        resolve(received);
      }
    });
  });
}

function scanLocalOrphans() {
  rebuildMediaIndex({ includeLegacyHashes: true });
  const stalePartsCleaned = cleanupStaleUploads();
  const now = Date.now();
  const referenced = [];

  if (fs.existsSync(MEDIA_DIR)) {
    const entries = fs.readdirSync(MEDIA_DIR, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile() || !MEDIA_NAME_RE.test(entry.name)) continue;
      if (!mediaIndex.allMediaSet.has(entry.name) && !mediaIndex.trashMediaSet.has(entry.name)) continue;
      try {
        const stat = fs.statSync(path.join(MEDIA_DIR, entry.name));
        referenced.push({
          filename: entry.name,
          size: stat.size,
          mtime: stat.mtime.toISOString(),
          isVideo: VIDEO_EXT_RE.test(entry.name),
          isPublished: mediaIndex.publishedMediaSet.has(entry.name),
          refs: mediaIndex.refsByFile.get(entry.name) || [],
        });
      } catch {}
    }
  }
  referenced.sort((a, b) => b.mtime.localeCompare(a.mtime) || a.filename.localeCompare(b.filename));

  if (mediaIndex.parseErrors.length > 0) {
    return {
      blocked: true,
      reason: 'One or more Markdown files failed to parse cleanly; orphan cleanup is disabled until fixed',
      parseErrors: mediaIndex.parseErrors,
      orphans: [],
      referenced,
      count: 0,
      totalBytes: 0,
      graceProtected: 0,
      stalePartsCleaned,
    };
  }

  const orphans = [];
  let totalBytes = 0;
  let graceProtected = 0;
  if (fs.existsSync(MEDIA_DIR)) {
    const entries = fs.readdirSync(MEDIA_DIR, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile() || !MEDIA_NAME_RE.test(entry.name)) continue;
      if (mediaIndex.allMediaSet.has(entry.name) || mediaIndex.trashMediaSet.has(entry.name)) continue;
      const fullPath = path.join(MEDIA_DIR, entry.name);
      let stat;
      try {
        stat = fs.statSync(fullPath);
      } catch {
        continue;
      }
      if (GC_GRACE_MS > 0 && now - stat.mtimeMs < GC_GRACE_MS) {
        graceProtected++;
        continue;
      }
      orphans.push({
        filename: entry.name,
        size: stat.size,
        mtime: stat.mtime.toISOString(),
        isVideo: VIDEO_EXT_RE.test(entry.name),
      });
      totalBytes += stat.size;
    }
  }
  orphans.sort((a, b) => b.size - a.size || a.filename.localeCompare(b.filename));
  return {
    blocked: false,
    parseErrors: [],
    orphans,
    referenced,
    count: orphans.length,
    totalBytes,
    graceProtected,
    stalePartsCleaned,
  };
}

async function handleAPI(req, res, pathname, url) {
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
      return sendJSON(res, 200, { chunkSize: UPLOAD_CHUNK_BYTES, maxBytes: MEDIA_MAX_BYTES });
    }
    return sendJSON(res, 200, {
      chunkSize: UPLOAD_CHUNK_BYTES,
      maxBytes: MEDIA_MAX_BYTES,
      parseErrors: mediaIndex.parseErrors.length,
    });
  }

  // Unified 16 MiB sequential chunked upload (images + videos, restart-resumable via .uploads/<id>.json)
  if (req.method === 'POST' && pathname === '/api/media/uploads') {
    if (!isAdmin) return sendError(res, 401, 'Sign in required');
    let body;
    try {
      body = await readJSON(req);
    } catch {
      return sendError(res, 400, 'Invalid JSON body');
    }
    const filename = String(body.filename || '').trim();
    const contentType = String(body.contentType || '').trim();
    const typeInfo = resolveDeclaredMediaType(filename, contentType);
    if (!typeInfo) {
      return sendError(
        res,
        415,
        'Only PNG, JPG, WebP, GIF, AVIF images and MP4, WebM, MOV videos are supported (SVG is not allowed)'
      );
    }
    const size = Number(body.size);
    if (!Number.isSafeInteger(size) || size <= 0) {
      return sendError(res, 400, 'File size is invalid');
    }
    if (size > MEDIA_MAX_BYTES) {
      return sendError(res, 413, `File exceeds the ${Math.round(MEDIA_MAX_BYTES / (1024 * 1024))} MB limit`);
    }
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    const uploadId = crypto.randomBytes(16).toString('hex');
    const partPath = uploadPartPathFor(uploadId);
    const metaPath = uploadMetaPathFor(uploadId);
    fs.writeFileSync(partPath, Buffer.alloc(0));
    const now = Date.now();
    const session = {
      id: uploadId,
      ext: typeInfo.ext,
      contentType: typeInfo.contentType,
      isVideo: typeInfo.isVideo,
      expectedSize: size,
      offset: 0,
      partPath,
      metaPath,
      createdAt: now,
      updatedAt: now,
      writing: false,
    };
    persistUploadMeta(session);
    activeUploads.set(uploadId, session);
    return sendJSON(res, 201, {
      uploadId,
      chunkSize: UPLOAD_CHUNK_BYTES,
      offset: 0,
      size,
      ext: typeInfo.ext,
      contentType: typeInfo.contentType,
      isVideo: typeInfo.isVideo,
    });
  }

  const uploadCompleteMatch = pathname.match(/^\/api\/media\/uploads\/([^/]+)\/complete$/);
  if (req.method === 'POST' && uploadCompleteMatch) {
    if (!isAdmin) return sendError(res, 401, 'Sign in required');
    const uploadId = decodeURIComponent(uploadCompleteMatch[1]);
    if (!UPLOAD_ID_RE.test(uploadId)) return sendError(res, 400, 'Invalid upload ID');
    const session = loadUploadSession(uploadId);
    if (!session) return sendError(res, 404, 'Upload session not found');
    if (session.writing) return sendError(res, 409, 'Chunk upload still in progress');
    if (session.offset !== session.expectedSize) {
      return sendError(res, 400, 'Upload is incomplete', {
        offset: session.offset,
        expectedSize: session.expectedSize,
      });
    }
    if (!fs.existsSync(session.partPath)) {
      removeUploadSessionFiles(uploadId);
      return sendError(res, 404, 'Upload temporary file missing');
    }

    session.writing = true;
    try {
      const { sha256, header, size } = await streamFileSha256AndHeader(session.partPath, 64);
      if (size !== session.expectedSize) {
        removeUploadSessionFiles(uploadId);
        return sendError(res, 400, 'Uploaded file size mismatch');
      }
      const detected = detectMediaType(header, session.ext);
      if (!detected || detected.ext !== session.ext) {
        removeUploadSessionFiles(uploadId);
        return sendError(
          res,
          415,
          'File content does not match declared media type or is not supported (SVG is not allowed)'
        );
      }

      const canonicalName = `${sha256}.${detected.ext}`;
      const canonicalPath = path.join(MEDIA_DIR, canonicalName);
      let finalFilename = canonicalName;
      let existed = false;

      if (fs.existsSync(canonicalPath)) {
        existed = true;
        try { fs.unlinkSync(session.partPath); } catch {}
      } else {
        refreshLegacyHashMap();
        const legacyName = mediaIndex.legacyHashToFile.get(canonicalName);
        if (legacyName && fs.existsSync(path.join(MEDIA_DIR, legacyName))) {
          finalFilename = legacyName;
          existed = true;
          try { fs.unlinkSync(session.partPath); } catch {}
        } else {
          fs.renameSync(session.partPath, canonicalPath);
        }
      }

      removeUploadSessionFiles(uploadId);
      const mediaUrl = `/media/${finalFilename}`;
      return sendJSON(res, existed ? 200 : 201, {
        filename: finalFilename,
        url: mediaUrl,
        contentType: detected.contentType,
        size,
        existed,
        isVideo: detected.isVideo,
        markdown: `![](${mediaUrl})`,
      });
    } catch (err) {
      session.writing = false;
      throw err;
    }
  }

  const uploadMatch = pathname.match(/^\/api\/media\/uploads\/([^/]+)$/);
  if (uploadMatch) {
    if (!isAdmin) return sendError(res, 401, 'Sign in required');
    const uploadId = decodeURIComponent(uploadMatch[1]);
    if (!UPLOAD_ID_RE.test(uploadId)) return sendError(res, 400, 'Invalid upload ID');
    const session = loadUploadSession(uploadId);
    if (!session) return sendError(res, 404, 'Upload session not found');

    if (req.method === 'DELETE') {
      if (session.writing) return sendError(res, 409, 'Chunk upload still in progress');
      removeUploadSessionFiles(uploadId);
      return sendJSON(res, 200, { ok: true, uploadId });
    }

    if (req.method === 'PUT') {
      if (session.writing) return sendError(res, 409, 'Chunk upload already in progress');
      const rawOffset = url.searchParams.get('offset');
      if (rawOffset === null || !/^\d+$/.test(rawOffset)) {
        return sendError(res, 400, 'Invalid offset parameter');
      }
      const offset = Number(rawOffset);
      if (!Number.isSafeInteger(offset)) {
        return sendError(res, 400, 'Invalid offset parameter');
      }
      if (offset !== session.offset) {
        return sendError(res, 409, 'Upload offset mismatch', { expectedOffset: session.offset });
      }
      const remaining = session.expectedSize - session.offset;
      if (remaining <= 0) {
        return sendError(res, 409, 'Upload already received all expected bytes', { expectedOffset: session.offset });
      }
      const maxChunk = Math.min(UPLOAD_CHUNK_BYTES, remaining);
      const declaredLen = req.headers['content-length'] !== undefined ? Number(req.headers['content-length']) : NaN;
      if (Number.isFinite(declaredLen) && declaredLen > maxChunk) {
        return sendError(res, 413, 'Chunk exceeds allowed size', { maxChunk });
      }

      session.writing = true;
      try {
        const received = await streamChunkToPart(req, session, maxChunk);
        if (received <= 0) {
          return sendError(res, 400, 'Empty chunk payload');
        }
        session.offset += received;
        session.updatedAt = Date.now();
        persistUploadMeta(session);
        return sendJSON(res, 200, {
          uploadId,
          offset: session.offset,
          received,
          remaining: session.expectedSize - session.offset,
        });
      } catch (err) {
        if (err && err.code === 'CHUNK_TOO_LARGE') {
          return sendError(res, 413, 'Chunk exceeds allowed size', { maxChunk });
        }
        if (err && err.code === 'CLIENT_ABORTED') {
          if (!res.headersSent) return sendError(res, 499, 'Upload chunk aborted');
          return;
        }
        throw err;
      } finally {
        session.writing = false;
      }
    }
  }

  // Safe explicit local orphan GC + reverse reference inspection
  if (req.method === 'GET' && pathname === '/api/media/orphans') {
    if (!isAdmin) return sendError(res, 401, 'Sign in required');
    return sendJSON(res, 200, scanLocalOrphans());
  }

  if (req.method === 'POST' && pathname === '/api/media/cleanup') {
    if (!isAdmin) return sendError(res, 401, 'Sign in required');
    let body = {};
    try {
      body = await readJSON(req);
    } catch {
      return sendError(res, 400, 'Invalid JSON body');
    }
    if (!Array.isArray(body.files) || !body.files.length) {
      return sendError(res, 400, 'Explicit non-empty files list is required for cleanup');
    }
    const scan = scanLocalOrphans();
    if (scan.blocked) {
      return sendError(res, 409, scan.reason, { blocked: true, parseErrors: scan.parseErrors });
    }
    const requestedSet = new Set(
      body.files.map((f) => String(f || '').trim().replace(/^\/media\//, '')).filter(Boolean)
    );
    const toMove = scan.orphans.filter((item) => requestedSet.has(item.filename));

    const moved = [];
    let freedBytes = 0;
    if (toMove.length) {
      fs.mkdirSync(TRASH_MEDIA_DIR, { recursive: true });
      for (const item of toMove) {
        const src = path.join(MEDIA_DIR, item.filename);
        const dst = path.join(TRASH_MEDIA_DIR, item.filename);
        if (!fs.existsSync(src)) continue;
        fs.renameSync(src, dst);
        moved.push(item.filename);
        freedBytes += item.size;
      }
      refreshLegacyHashMap();
    }

    return sendJSON(res, 200, {
      ok: true,
      moved,
      movedCount: moved.length,
      freedBytes,
      trashDir: 'content/.trash/media',
      stalePartsCleaned: scan.stalePartsCleaned,
    });
  }

  if (req.method === 'GET' && pathname === '/api/posts') {
    const allPosts = readAllPosts();
    const about = readAbout();
    return sendJSON(res, 200, {
      posts: isAdmin ? allPosts : allPosts.filter((p) => !p.draft).map(stripPrivateFields),
      about: isAdmin ? about : stripPrivateFields(about),
      ...(isAdmin && mediaIndex.parseErrors.length ? { parseErrors: mediaIndex.parseErrors } : {}),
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
    // Read-check-write synchronously after awaiting body (prevents TOCTOU lost updates)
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
    rebuildMediaIndex();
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
    const data = sanitizePostPayload(body, {
      title: 'Untitled Draft',
      date: todayISO(),
      tags: [],
      draft: true,
      links: {},
      body: '',
    });
    const id = body.id && ID_RE.test(body.id) && !fs.existsSync(path.join(POSTS_DIR, `${body.id}.md`))
      ? body.id
      : generateUniquePostId(data.date);
    const raw = serializeMarkdown(data);
    atomicWrite(postPathFor(id), raw);
    rebuildMediaIndex();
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
    const parsed = parseMarkdown(rawInput, filename.replace(/\.(md|markdown|txt)$/i, '') || 'Imported Post');
    const data = sanitizePostPayload(parsed);
    const id = generateUniquePostId(data.date);
    const raw = serializeMarkdown(data);
    atomicWrite(postPathFor(id), raw);
    rebuildMediaIndex();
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
        'Content-Disposition': buildContentDisposition(about.title || 'about', '.md', 'about.md'),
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
    const readableBase = post.title ? `${post.date || todayISO()}-${post.title}` : id;
    res.writeHead(200, {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Content-Disposition': buildContentDisposition(readableBase, '.md', `${id}.md`),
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
      let body;
      try {
        body = await readJSON(req);
      } catch {
        return sendError(res, 400, 'Invalid JSON body');
      }
      // Read-check-write synchronously after awaiting body (prevents TOCTOU lost updates)
      const existing = readPostFile(id);
      if (!existing) return sendError(res, 404, 'Post not found');
      if (typeof body.version === 'string' && body.version && body.version !== existing.version) {
        return sendError(res, 409, 'File was modified on another device or editor', { post: existing });
      }
      const data = sanitizePostPayload(body, existing);
      const raw = serializeMarkdown(data);
      atomicWrite(filePath, raw);
      rebuildMediaIndex();
      return sendJSON(res, 200, { id, ...data, version: hashContent(raw) });
    }

    if (req.method === 'DELETE') {
      if (!isAdmin) return sendError(res, 401, 'Sign in required');
      if (!fs.existsSync(filePath)) return sendError(res, 404, 'Post not found');
      fs.mkdirSync(TRASH_DIR, { recursive: true });
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      fs.renameSync(filePath, path.join(TRASH_DIR, `${id}-${stamp}.md`));
      rebuildMediaIndex();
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

function parseByteRange(rangeHeader, totalSize) {
  if (typeof rangeHeader !== 'string' || !rangeHeader.trim()) return { kind: 'none' };
  const raw = rangeHeader.trim();
  if (!/^bytes=/i.test(raw)) return { kind: 'invalid' };
  const spec = raw.slice(6).trim();
  if (!spec) return { kind: 'invalid' };
  // Multi-range requests: per RFC 9110 §14.1.2, ignore Range and serve full 200
  if (spec.includes(',')) return { kind: 'none' };
  if (totalSize <= 0) return { kind: 'invalid' };

  const dashIdx = spec.indexOf('-');
  if (dashIdx === -1) return { kind: 'invalid' };
  const startStr = spec.slice(0, dashIdx).trim();
  const endStr = spec.slice(dashIdx + 1).trim();

  if (startStr === '' && endStr === '') return { kind: 'invalid' };

  if (startStr === '') {
    if (!/^\d+$/.test(endStr)) return { kind: 'invalid' };
    const suffix = Number(endStr);
    if (!Number.isSafeInteger(suffix) || suffix <= 0) return { kind: 'invalid' };
    const start = Math.max(0, totalSize - suffix);
    return { kind: 'range', start, end: totalSize - 1 };
  }

  if (!/^\d+$/.test(startStr)) return { kind: 'invalid' };
  const start = Number(startStr);
  if (!Number.isSafeInteger(start) || start >= totalSize) return { kind: 'invalid' };

  if (endStr === '') {
    return { kind: 'range', start, end: totalSize - 1 };
  }

  if (!/^\d+$/.test(endStr)) return { kind: 'invalid' };
  const parsedEnd = Number(endStr);
  if (!Number.isSafeInteger(parsedEnd) || parsedEnd < start) return { kind: 'invalid' };
  const end = Math.min(parsedEnd, totalSize - 1);
  return { kind: 'range', start, end };
}

function serveMedia(req, res, pathname, url) {
  const filename = pathname.slice('/media/'.length);
  if (!MEDIA_NAME_RE.test(filename)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end('Not Found');
  }
  const filePath = path.join(MEDIA_DIR, filename);
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end('Not Found');
  }
  if (!stat.isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end('Not Found');
  }

  const isPublished = mediaIndex.publishedMediaSet.has(filename);
  let cacheControl = 'no-store';
  if (AUTH_REQUIRED) {
    if (!isPublished) {
      if (!isRequestAdmin(req)) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        return res.end('Not Found');
      }
      cacheControl = 'private, no-store';
    }
  } else if (!isPublished) {
    cacheControl = 'private, no-store';
  }

  const wantDownload = url.searchParams.get('download') === '1';
  const ext = path.extname(filename).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const range = parseByteRange(req.headers.range, stat.size);

  if (range.kind === 'invalid') {
    res.writeHead(416, {
      'Content-Range': `bytes */${stat.size}`,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    return res.end();
  }

  const headers = {
    'Content-Type': contentType,
    'Accept-Ranges': 'bytes',
    'Cache-Control': cacheControl,
    'X-Content-Type-Options': 'nosniff',
  };
  if (AUTH_REQUIRED) headers.Vary = 'Cookie';
  if (wantDownload) {
    const requestedName = (url.searchParams.get('name') || '').trim();
    headers['Content-Disposition'] = requestedName
      ? buildContentDisposition(requestedName, ext, filename)
      : `attachment; filename="${filename}"`;
  }

  if (range.kind === 'range') {
    const chunkLen = range.end - range.start + 1;
    headers['Content-Range'] = `bytes ${range.start}-${range.end}/${stat.size}`;
    headers['Content-Length'] = chunkLen;
    res.writeHead(206, headers);
    if (req.method === 'HEAD') return res.end();
    const stream = fs.createReadStream(filePath, { start: range.start, end: range.end });
    res.on('close', () => stream.destroy());
    stream.on('error', () => {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
    return stream.pipe(res);
  }

  headers['Content-Length'] = stat.size;
  res.writeHead(200, headers);
  if (req.method === 'HEAD') return res.end();
  const stream = fs.createReadStream(filePath);
  res.on('close', () => stream.destroy());
  stream.on('error', () => {
    if (!res.headersSent) res.writeHead(500);
    res.end();
  });
  return stream.pipe(res);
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
      return await handleAPI(req, res, pathname, url);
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

cleanupStaleUploads();
rebuildMediaIndex({ includeLegacyHashes: true });

if (AUTH_MODE === 'none' && (TRUST_PROXY || HOSTS.some((h) => h !== '127.0.0.1' && h !== '::1' && h !== 'localhost'))) {
  console.warn('[lid-blog] WARNING: AUTH_MODE is "none" while TRUST_PROXY or non-loopback HOST is enabled. Configure CF_ACCESS_* or ADMIN_PASSWORD before exposing publicly.');
}

for (const host of HOSTS) {
  const server = http.createServer(handleRequest);
  server.listen(PORT, host, () => {
    console.log(`lid-blog listening at http://${host}:${PORT}${BASE_PATH || '/'} (auth: ${AUTH_MODE}, content: ${CONTENT_DIR})`);
  });
}
