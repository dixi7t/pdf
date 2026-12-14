// Copies the Statement Studio page (../index.html) into desktop/page/ and writes page.json with its
// version (from the <title>, e.g. "V8.22") and SHA-256. The desktop app ships this copy and uses
// page.json to decide whether a page on GitHub is newer. Run from anywhere: node desktop/scripts/prepare.mjs
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const desk = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = process.argv[2] || join(desk, '..', 'index.html');
const buf = readFileSync(src);
const m = /<title>[^<]*?\bV(\d+(?:\.\d+)+)/i.exec(buf.subarray(0, 65536).toString('utf8'));
if (!m) { console.error('No "V<version>" in the page <title> of ' + src); process.exit(1); }
const page = { version: m[1], sha256: createHash('sha256').update(buf).digest('hex'), size: buf.length };
mkdirSync(join(desk, 'page'), { recursive: true });
copyFileSync(src, join(desk, 'page', 'index.html'));
writeFileSync(join(desk, 'page', 'page.json'), JSON.stringify(page, null, 2) + '\n');
console.log(JSON.stringify(page));
