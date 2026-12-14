// Builds the portable Windows .exe with Statement Studio's own launcher (build/portable.nsi), which unpacks the
// app once per build into %LOCALAPPDATA%\Statement Studio\app-<version>-<page sha> instead of into %TEMP% on
// every start. Run after scripts/prepare.mjs:  node scripts/build-win.mjs
import { copyFileSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const desk = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(join(desk, 'package.json'));
const tpl = join(dirname(require.resolve('app-builder-lib/package.json')), 'templates', 'nsis', 'portable.nsi');
const original = readFileSync(tpl, 'utf8');
if (!/extractEmbeddedAppPackage/.test(original) && !/Statement Studio portable launcher/.test(original)) {
  console.error('electron-builder portable template changed shape; check build/portable.nsi against ' + tpl);
  process.exit(1);
}
copyFileSync(join(desk, 'build', 'portable.nsi'), tpl);

const pkg = JSON.parse(readFileSync(join(desk, 'package.json'), 'utf8'));
const page = JSON.parse(readFileSync(join(desk, 'page', 'page.json'), 'utf8'));
const dirName = `app-${pkg.version}-${page.sha256.slice(0, 12)}`;
console.log('unpack folder: %LOCALAPPDATA%\\Statement Studio\\' + dirName);

const bin = join(desk, 'node_modules', '.bin', process.platform === 'win32' ? 'electron-builder.cmd' : 'electron-builder');
const r = spawnSync(bin, ['--win', 'portable', '--x64', '--publish', 'never', `-c.portable.unpackDirName=${dirName}`],
  { cwd: desk, stdio: 'inherit', shell: process.platform === 'win32' });
process.exit(r.status ?? 1);
