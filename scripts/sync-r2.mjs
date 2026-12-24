#!/usr/bin/env node
/**
 * Optional standalone R2 public replica sync script for lid-blog.
 *
 * Reads content/.media-manifest.json produced by server.mjs (fail-closed if any
 * Markdown parse errors exist), deletes R2 objects no longer in the published
 * whitelist, and streams missing published media from content/media/ to R2 with
 * short Cache-Control: public, max-age=300.
 *
 * Usage:
 *   node scripts/sync-r2.mjs            # reconcile R2 with published manifest
 *   node scripts/sync-r2.mjs --dry-run  # preview changes without modifying R2
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import https from 'node:https';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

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

loadDotEnv(path.join(ROOT_DIR, '.env.local'));

const CONTENT_DIR = process.env.CONTENT_DIR
  ? path.resolve(process.env.CONTENT_DIR)
  : path.join(ROOT_DIR, 'content');
const MEDIA_DIR = path.join(CONTENT_DIR, 'media');
const MANIFEST_FILE = path.join(CONTENT_DIR, '.media-manifest.json');
const DRY_RUN = process.argv.includes('--dry-run');

const MEDIA_NAME_RE = /^[a-f0-9]{16}(?:[a-f0-9]{48})?\.(png|jpg|webp|gif|avif|mp4|webm|mov)$/;
const MIME_TYPES = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
};

function getR2Config() {
  const accountId = (process.env.R2_ACCOUNT_ID || '').trim();
  const bucket = (process.env.R2_BUCKET || '').trim();
  const accessKeyId = (process.env.R2_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY || '').trim();
  const publicUrl = (process.env.R2_PUBLIC_URL || '').trim().replace(/\/+$/, '');
  const endpoint = (process.env.R2_ENDPOINT || (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : '')).trim().replace(/\/+$/, '');
  const rawPrefix = (process.env.R2_PREFIX || '').trim().replace(/^\/+|\/+$/g, '');
  const prefix = rawPrefix ? `${rawPrefix}/` : '';
  const cfZoneId = (process.env.CF_ZONE_ID || '').trim();
  const cfApiToken = (process.env.CF_API_TOKEN || '').trim();
  const configured = Boolean(endpoint && bucket && accessKeyId && secretAccessKey);
  return { configured, endpoint, bucket, accessKeyId, secretAccessKey, publicUrl, prefix, cfZoneId, cfApiToken };
}

function sha256Hex(data) {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function hmacSHA256(key, data) {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
}

function encodeS3Key(key) {
  return key.split('/').map((seg) => encodeURIComponent(seg)).join('/');
}

function awsEncode(str) {
  return encodeURIComponent(String(str)).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

function decodeXmlEntities(str) {
  return String(str)
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function streamFileSha256(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    let size = 0;
    const stream = fs.createReadStream(filePath, { highWaterMark: 256 * 1024 });
    stream.on('data', (c) => { size += c.length; hash.update(c); });
    stream.on('error', reject);
    stream.on('end', () => resolve({ sha256: hash.digest('hex'), size }));
  });
}

function signR2Headers(cfg, method, url, canonicalQuery, { payloadHash, contentType = '', cacheControl = '', contentLength = null } = {}) {
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const region = 'auto';
  const service = 's3';
  const hash = payloadHash || sha256Hex('');

  const headers = {
    host: url.host,
    'x-amz-content-sha256': hash,
    'x-amz-date': amzDate,
  };
  if (contentType) headers['content-type'] = contentType;
  if (cacheControl) headers['cache-control'] = cacheControl;
  if (contentLength !== null && contentLength !== undefined) headers['content-length'] = String(contentLength);

  const sortedKeys = Object.keys(headers).sort();
  const canonicalHeaders = sortedKeys.map((k) => `${k}:${headers[k]}\n`).join('');
  const signedHeaders = sortedKeys.join(';');
  const canonicalRequest = [method, url.pathname, canonicalQuery, canonicalHeaders, signedHeaders, hash].join('\n');
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, credentialScope, sha256Hex(canonicalRequest)].join('\n');

  const kDate = hmacSHA256(`AWS4${cfg.secretAccessKey}`, dateStamp);
  const kRegion = hmacSHA256(kDate, region);
  const kService = hmacSHA256(kRegion, service);
  const kSigning = hmacSHA256(kService, 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign, 'utf8').digest('hex');

  const outHeaders = {
    host: url.host,
    'x-amz-content-sha256': hash,
    'x-amz-date': amzDate,
    authorization: `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
  if (contentType) outHeaders['content-type'] = contentType;
  if (cacheControl) outHeaders['cache-control'] = cacheControl;
  if (contentLength !== null && contentLength !== undefined) outHeaders['content-length'] = String(contentLength);
  return outHeaders;
}

function sendHttpRequest(url, { method, headers, bodyStream = null, timeoutMs = 120000 } = {}) {
  return new Promise((resolve, reject) => {
    const mod = url.protocol === 'https:' ? https : http;
    const req = mod.request(url, { method, headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve({ status: res.statusCode || 0, ok: (res.statusCode || 0) >= 200 && (res.statusCode || 0) < 300, text });
      });
      res.on('error', reject);
    });
    req.setTimeout(timeoutMs, () => req.destroy(new Error(`Timeout (${method} ${url.pathname})`)));
    req.on('error', (err) => {
      if (bodyStream) bodyStream.destroy();
      reject(err);
    });
    if (bodyStream) {
      bodyStream.on('error', (err) => req.destroy(err));
      bodyStream.pipe(req);
    } else {
      req.end();
    }
  });
}

async function r2ListKeys(cfg) {
  const managed = new Set();
  let continuationToken = '';
  for (let page = 0; page < 1000; page++) {
    const params = [['list-type', '2']];
    if (cfg.prefix) params.push(['prefix', cfg.prefix]);
    if (continuationToken) params.push(['continuation-token', continuationToken]);
    const canonicalQuery = params
      .map(([k, v]) => [awsEncode(k), awsEncode(v)])
      .sort((a, b) => (a[0] === b[0] ? a[1].localeCompare(b[1]) : a[0].localeCompare(b[0])))
      .map(([k, v]) => `${k}=${v}`)
      .join('&');
    const baseUrl = new URL(`${cfg.endpoint}/${encodeURIComponent(cfg.bucket)}`);
    const fullUrl = new URL(`${baseUrl.origin}${baseUrl.pathname}?${canonicalQuery}`);
    const headers = signR2Headers(cfg, 'GET', baseUrl, canonicalQuery, { payloadHash: sha256Hex('') });
    const res = await sendHttpRequest(fullUrl, { method: 'GET', headers, timeoutMs: 30000 });
    if (!res.ok) throw new Error(`R2 ListObjectsV2 failed (${res.status}): ${res.text.slice(0, 200)}`);
    const keyRe = /<Key>([\s\S]*?)<\/Key>/g;
    let m;
    while ((m = keyRe.exec(res.text)) !== null) {
      const key = decodeXmlEntities(m[1]);
      if (cfg.prefix && !key.startsWith(cfg.prefix)) continue;
      const name = cfg.prefix ? key.slice(cfg.prefix.length) : key;
      if (MEDIA_NAME_RE.test(name)) managed.add(name);
    }
    const truncated = /<IsTruncated>\s*true\s*<\/IsTruncated>/i.test(res.text);
    const nextMatch = res.text.match(/<NextContinuationToken>([\s\S]*?)<\/NextContinuationToken>/);
    if (truncated && nextMatch && nextMatch[1]) {
      continuationToken = decodeXmlEntities(nextMatch[1]);
    } else {
      break;
    }
  }
  return managed;
}

async function r2PutFile(cfg, key, filePath, contentType) {
  const { sha256, size } = await streamFileSha256(filePath);
  const url = new URL(`${cfg.endpoint}/${encodeURIComponent(cfg.bucket)}/${encodeS3Key(key)}`);
  const headers = signR2Headers(cfg, 'PUT', url, '', {
    payloadHash: sha256,
    contentType,
    cacheControl: 'public, max-age=300',
    contentLength: size,
  });
  const stream = fs.createReadStream(filePath, { highWaterMark: 256 * 1024 });
  const res = await sendHttpRequest(url, { method: 'PUT', headers, bodyStream: stream, timeoutMs: 300000 });
  if (!res.ok) throw new Error(`R2 PUT ${key} failed (${res.status}): ${res.text.slice(0, 200)}`);
}

async function r2DeleteKey(cfg, key) {
  const url = new URL(`${cfg.endpoint}/${encodeURIComponent(cfg.bucket)}/${encodeS3Key(key)}`);
  const headers = signR2Headers(cfg, 'DELETE', url, '', { payloadHash: sha256Hex('') });
  const res = await sendHttpRequest(url, { method: 'DELETE', headers, timeoutMs: 30000 });
  if (!res.ok && res.status !== 404) throw new Error(`R2 DELETE ${key} failed (${res.status}): ${res.text.slice(0, 200)}`);
}

async function purgeCloudflareUrls(cfg, urls) {
  if (!cfg.cfZoneId || !cfg.cfApiToken || !urls.length) return;
  for (let i = 0; i < urls.length; i += 30) {
    const batch = urls.slice(i, i + 30);
    await fetch(`https://api.cloudflare.com/client/v4/zones/${encodeURIComponent(cfg.cfZoneId)}/purge_cache`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.cfApiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ files: batch }),
    });
  }
}

async function main() {
  const cfg = getR2Config();
  if (!cfg.configured) {
    console.error('[sync-r2] R2 environment variables are not configured (need R2_ACCOUNT_ID/R2_ENDPOINT, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY).');
    process.exit(1);
  }
  if (!fs.existsSync(MANIFEST_FILE)) {
    console.error(`[sync-r2] Manifest not found: ${MANIFEST_FILE}. Start lid-blog once to generate it.`);
    process.exit(1);
  }

  const manifest = JSON.parse(fs.readFileSync(MANIFEST_FILE, 'utf8'));
  const parseErrors = Array.isArray(manifest.parseErrors) ? manifest.parseErrors : [];
  if (parseErrors.length > 0) {
    console.error('[sync-r2] Aborted (fail-closed): Markdown parse errors exist in manifest:');
    for (const err of parseErrors) {
      console.error(`  - ${err.file}: ${err.error}`);
    }
    process.exit(2);
  }

  const desired = new Set(
    (Array.isArray(manifest.published) ? manifest.published : [])
      .map((item) => (typeof item === 'string' ? item : item && item.filename))
      .filter((name) => MEDIA_NAME_RE.test(String(name || '')))
  );

  const remoteSet = await r2ListKeys(cfg);
  const toDelete = Array.from(remoteSet).filter((name) => !desired.has(name)).sort();
  const toUpload = Array.from(desired).filter((name) => !remoteSet.has(name)).sort();
  const kept = Array.from(desired).filter((name) => remoteSet.has(name)).length;

  console.log(`[sync-r2]${DRY_RUN ? ' [DRY-RUN]' : ''} desired=${desired.size} remote=${remoteSet.size} keep=${kept} delete=${toDelete.length} upload=${toUpload.length}`);

  if (DRY_RUN) {
    for (const name of toDelete) console.log(`  DELETE ${cfg.prefix}${name}`);
    for (const name of toUpload) console.log(`  PUT    ${cfg.prefix}${name}`);
    return;
  }

  const purgedUrls = [];
  let deleted = 0;
  for (const name of toDelete) {
    const key = `${cfg.prefix}${name}`;
    await r2DeleteKey(cfg, key);
    deleted++;
    console.log(`  DELETED ${key}`);
    if (cfg.publicUrl) purgedUrls.push(`${cfg.publicUrl}/${encodeS3Key(key)}`);
  }
  if (purgedUrls.length) {
    await purgeCloudflareUrls(cfg, purgedUrls).catch((err) => {
      console.warn('[sync-r2] Cloudflare cache purge warning:', err.message);
    });
  }

  let uploaded = 0;
  let missing = 0;
  for (const name of toUpload) {
    const filePath = path.join(MEDIA_DIR, name);
    if (!fs.existsSync(filePath)) {
      console.warn(`  MISSING local file: ${filePath}`);
      missing++;
      continue;
    }
    const key = `${cfg.prefix}${name}`;
    const ext = path.extname(name).toLowerCase();
    await r2PutFile(cfg, key, filePath, MIME_TYPES[ext] || 'application/octet-stream');
    uploaded++;
    console.log(`  UPLOADED ${key}`);
  }

  console.log(`[sync-r2] Done: uploaded=${uploaded} deleted=${deleted} kept=${kept} missing=${missing}`);
}

main().catch((err) => {
  console.error('[sync-r2] Failed:', err.message);
  process.exit(1);
});
