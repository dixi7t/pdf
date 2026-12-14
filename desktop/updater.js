'use strict';
/**
 * Page updater for the Statement Studio desktop app.
 *
 * The .exe ships a copy of the Statement Studio page (page/index.html). When the computer is online,
 * the app reads latest.json from the newest GitHub release of dixi7t/pdf. If that release has a newer
 * page, it downloads it into the user's app-data folder, checks its size and SHA-256, and only then
 * keeps it. With no internet every step fails quietly and the app keeps using the page it has.
 *
 * latest.json: { "version": "8.23", "sha256": "<hex>", "size": 123, "page": "<url>",
 *                "app": "1.0.0", "exe": "<url>" }
 */

const { net } = require('electron');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const MANIFEST_URL = process.env.STUDIO_UPDATE_URL ||
  'https://github.com/dixi7t/pdf/releases/latest/download/latest.json';

/** Compares "8.22" with "8.3" as numbers, part by part. */
function cmpVersion(a, b) {
  const pa = String(a).split('.').map(n => parseInt(n, 10) || 0);
  const pb = String(b).split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return null; }
}

class PageStore {
  /**
   * @param {string} bundledDir folder with the page shipped in the .exe (index.html + page.json)
   * @param {string} updatesDir folder in app data where downloaded pages are kept
   */
  constructor(bundledDir, updatesDir) {
    this.bundledDir = bundledDir;
    this.updatesDir = updatesDir;
  }

  bundled() {
    const meta = readJson(path.join(this.bundledDir, 'page.json')) || { version: '0' };
    return Object.assign({ file: path.join(this.bundledDir, 'index.html'), source: 'bundled' }, meta);
  }

  downloaded() {
    const meta = readJson(path.join(this.updatesDir, 'page.json'));
    const file = path.join(this.updatesDir, 'index.html');
    if (!meta || !meta.version || !fs.existsSync(file)) return null;
    try { if (fs.statSync(file).size !== meta.size) return null; } catch (e) { return null; }
    return Object.assign({ file, source: 'downloaded' }, meta);
  }

  /** The page to open: the newer of the shipped and the downloaded copy (downloaded wins a tie). */
  current() {
    const b = this.bundled();
    const d = this.downloaded();
    if (d && cmpVersion(d.version, b.version) >= 0) return d;
    return b;
  }

  /** True when the release in the manifest should replace the page in use. */
  isNewer(manifest) {
    if (!manifest || !manifest.version || !/^[0-9a-f]{64}$/i.test(manifest.sha256 || '')) return false;
    const cur = this.current();
    const c = cmpVersion(manifest.version, cur.version);
    return c > 0 || (c === 0 && String(manifest.sha256).toLowerCase() !== String(cur.sha256 || '').toLowerCase());
  }

  /** Downloads the page named by the manifest, checks size and SHA-256, then keeps it. */
  async download(manifest, signal) {
    fs.mkdirSync(this.updatesDir, { recursive: true });
    const part = path.join(this.updatesDir, 'index.html.part');
    const res = await net.fetch(manifest.page, { cache: 'no-store', signal });
    if (!res.ok) throw new Error('Page download failed: HTTP ' + res.status);
    const buf = Buffer.from(await res.arrayBuffer());
    const sha = crypto.createHash('sha256').update(buf).digest('hex');
    if (manifest.size && buf.length !== manifest.size) throw new Error('Downloaded page has the wrong size');
    if (sha !== String(manifest.sha256).toLowerCase()) throw new Error('Downloaded page failed the SHA-256 check');
    fs.writeFileSync(part, buf);
    fs.renameSync(part, path.join(this.updatesDir, 'index.html'));
    const meta = { version: manifest.version, sha256: sha, size: buf.length, downloadedAt: new Date().toISOString() };
    fs.writeFileSync(path.join(this.updatesDir, 'page.json'), JSON.stringify(meta, null, 2));
    return Object.assign({ file: path.join(this.updatesDir, 'index.html'), source: 'downloaded' }, meta);
  }
}

async function fetchManifest(timeoutMs = 15000) {
  const res = await net.fetch(MANIFEST_URL, { cache: 'no-store', signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error('Update check failed: HTTP ' + res.status);
  return res.json();
}

module.exports = { PageStore, fetchManifest, cmpVersion, MANIFEST_URL };
