import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const nsisDir = path.join(root, 'src-tauri', 'target', 'release', 'bundle', 'nsis');
const defaultSetup = path.join(nsisDir, 'Transcribo_0.1.0_x64-setup.exe');
const liteSetup = path.join(nsisDir, 'Transcribo_0.1.0_x64-lite-setup.exe');

execSync('npx tauri build --config src-tauri/tauri.lite.conf.json', {
  stdio: 'inherit',
  cwd: root,
});

if (fs.existsSync(defaultSetup)) {
  if (fs.existsSync(liteSetup)) {
    fs.unlinkSync(liteSetup);
  }
  fs.renameSync(defaultSetup, liteSetup);
  const sizeMiB = (fs.statSync(liteSetup).size / (1024 * 1024)).toFixed(2);
  console.log(`\nLite installer ready: ${liteSetup} (${sizeMiB} MiB)`);
}
