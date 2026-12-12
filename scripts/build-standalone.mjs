import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const nsisDir = path.join(root, 'src-tauri', 'target', 'release', 'bundle', 'nsis');
const defaultSetup = path.join(nsisDir, 'Transcribo_0.1.0_x64-setup.exe');
const standaloneSetup = path.join(nsisDir, 'Transcribo_0.1.0_x64-standalone-setup.exe');
const sidecarExe = path.join(root, 'sidecar-py', 'dist', 'sidecar-engine.exe');

if (!fs.existsSync(sidecarExe)) {
  console.error(`Missing packaged sidecar: ${sidecarExe}`);
  process.exit(1);
}

execSync('npx tauri build', {
  stdio: 'inherit',
  cwd: root,
});

if (fs.existsSync(defaultSetup)) {
  if (fs.existsSync(standaloneSetup)) {
    fs.unlinkSync(standaloneSetup);
  }
  fs.renameSync(defaultSetup, standaloneSetup);
  const sizeMiB = (fs.statSync(standaloneSetup).size / (1024 * 1024)).toFixed(2);
  console.log(`\nStandalone installer ready: ${standaloneSetup} (${sizeMiB} MiB)`);
}
