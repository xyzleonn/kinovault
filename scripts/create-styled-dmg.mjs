import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
const version = pkg.version || '1.1.0';

const appPath = path.join(rootDir, 'release', 'mac-arm64', 'KinoVault.app');
const volumeIcon = path.join(rootDir, 'build', 'icon.icns');
const bgTiff = path.join(rootDir, 'build', 'dmg-background.tiff');
const outDmg = path.join(rootDir, 'release', `KinoVault-${version}-arm64.dmg`);

if (!fs.existsSync(appPath)) {
  console.error(`Missing app bundle: ${appPath}. Run electron-builder --mac zip first.`);
  process.exit(1);
}
if (!fs.existsSync(bgTiff)) {
  console.error(`Missing Retina DMG background: ${bgTiff}`);
  process.exit(1);
}

const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kinovault-dmg-'));
const rwDmg = path.join(workDir, 'rw.dmg');
const stageDir = path.join(workDir, 'stage');
const volumeName = `KinoVault ${version}`;

function detachCleanly(targetMount) {
  if (!targetMount || !fs.existsSync(targetMount)) return;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      execFileSync('hdiutil', ['detach', targetMount, '-quiet'], { stdio: 'pipe' });
      return;
    } catch {
      execSync('sleep 1');
    }
  }
  execFileSync('hdiutil', ['detach', '-force', targetMount, '-quiet'], { stdio: 'pipe' });
}

let mountDir = '';

try {
  fs.mkdirSync(stageDir, { recursive: true });
  fs.mkdirSync(path.join(stageDir, '.background'), { recursive: true });

  execFileSync('ditto', [appPath, path.join(stageDir, 'KinoVault.app')]);
  fs.symlinkSync('/Applications', path.join(stageDir, 'Applications'));
  fs.copyFileSync(bgTiff, path.join(stageDir, '.background', 'background.tiff'));
  if (fs.existsSync(volumeIcon)) {
    fs.copyFileSync(volumeIcon, path.join(stageDir, '.VolumeIcon.icns'));
  }

  // Ensure no stale volume with the same name is currently mounted
  const existingVol = path.join('/Volumes', volumeName);
  if (fs.existsSync(existingVol)) {
    detachCleanly(existingVol);
  }

  // Build writable HFS+ DMG so Finder stores .DS_Store & Retina background cleanly
  execFileSync('hdiutil', [
    'create',
    '-volname',
    volumeName,
    '-srcfolder',
    stageDir,
    '-fs',
    'HFS+',
    '-fsargs',
    '-c c=64,a=16,e=16',
    '-format',
    'UDRW',
    '-ov',
    rwDmg,
  ]);

  const infoOut = execFileSync('hdiutil', ['resize', '-limits', rwDmg], { encoding: 'utf8' });
  const minSectors = Number.parseInt(infoOut.trim().split(/\s+/)[0], 10) || 400000;
  execFileSync('hdiutil', ['resize', '-sectors', String(minSectors + 30000), rwDmg]);

  // Attach cleanly into /Volumes/<volumeName> so Finder `tell disk` resolves reliably
  const attachOut = execFileSync(
    'hdiutil',
    ['attach', '-readwrite', '-noverify', '-noautoopen', rwDmg],
    { encoding: 'utf8' },
  );
  const volLine = attachOut
    .split(/\r?\n/)
    .find((line) => line.includes('/Volumes/'));
  mountDir = volLine ? volLine.slice(volLine.indexOf('/Volumes/')).trim() : path.join('/Volumes', volumeName);

  try {
    const mountedDiskName = path.basename(mountDir);

    // Hide .background and enable custom volume icon if SetFile is present
    try {
      if (fs.existsSync(path.join(mountDir, '.VolumeIcon.icns'))) {
        execFileSync('SetFile', ['-a', 'C', mountDir], { stdio: 'pipe' });
      }
      execFileSync('SetFile', ['-a', 'V', path.join(mountDir, '.background')], { stdio: 'pipe' });
    } catch {
      // Optional
    }

    const appleScript = `
      tell application "Finder"
        tell disk "${mountedDiskName.replace(/"/g, '\\"')}"
          open
          set current view of container window to icon view
          set toolbar visible of container window to false
          set statusbar visible of container window to false
          set the bounds of container window to {200, 140, 860, 560}
          set viewOptions to the icon view options of container window
          set arrangement of viewOptions to not arranged
          set icon size of viewOptions to 128
          set text size of viewOptions to 13
          set background picture of viewOptions to file ".background:background.tiff"
          set position of item "KinoVault.app" of container window to {180, 225}
          set position of item "Applications" of container window to {480, 225}
          close
          open
          update without registering applications
          delay 2
          close
        end tell
      end tell
    `;

    execFileSync('osascript', ['-e', appleScript], { stdio: 'inherit' });

    // Wait briefly for Finder to flush .DS_Store
    for (let i = 0; i < 6 && !fs.existsSync(path.join(mountDir, '.DS_Store')); i++) {
      execSync('sleep 0.5');
    }
    execSync('sync');

    if (!fs.existsSync(path.join(mountDir, '.DS_Store'))) {
      throw new Error('Finder did not flush .DS_Store into mounted DMG volume.');
    }
    console.log(`Verified .DS_Store created in ${mountDir}`);
  } finally {
    detachCleanly(mountDir);
  }

  fs.rmSync(outDmg, { force: true });
  execFileSync('hdiutil', [
    'convert',
    rwDmg,
    '-format',
    'UDZO',
    '-imagekey',
    'zlib-level=9',
    '-o',
    outDmg,
  ]);

  console.log(`Created styled DMG: ${outDmg}`);
} finally {
  fs.rmSync(workDir, { recursive: true, force: true });
}
