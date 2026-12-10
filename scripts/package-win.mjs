import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const packager = require('electron-packager');

(async () => {
  try {
    const dirs = await packager({
      dir: path.resolve('.'),
      out: path.resolve('release/win-x64'),
      platform: 'win32',
      arch: 'x64',
      electronVersion: '45.7.0',
      appVersion: '1.0.0',
      buildVersion: '1.0.0',
      appName: 'KinoVault',
      executableName: 'KinoVault',
      asar: true,
      prune: true,
      overwrite: true,
      ignore: [
        /\/release/,
        /\/node_modules\/electron/,
        /\/node_modules\/electron-builder/,
        /\/node_modules\/electron-packager/,
        /\/node_modules\/@electron/,
        /\/node_modules\/.tmp/,
        /\/\.git/,
        /\/README\.md/,
      ],
    });
    console.log('SUCCESS:', dirs);
  } catch (err) {
    console.error('ERROR:', err);
    process.exit(1);
  }
})();
