// Locate Playwright's Chromium build on macOS, Linux and Windows, so the
// browser tests run (or skip cleanly) on every platform instead of assuming
// the macOS cache layout.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const cacheRoots = [
  process.env.PLAYWRIGHT_BROWSERS_PATH,
  path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright'),
  path.join(os.homedir(), '.cache', 'ms-playwright'),
  process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'ms-playwright'),
  process.env.USERPROFILE && path.join(process.env.USERPROFILE, 'AppData', 'Local', 'ms-playwright'),
].filter(Boolean);

function binaryFor(root, dir) {
  const candidates = process.platform === 'win32'
    ? [path.join(root, dir, 'chrome-win', 'chrome.exe'), path.join(root, dir, 'chrome-win64', 'chrome.exe')]
    : process.platform === 'darwin'
      ? [path.join(root, dir, 'chrome-mac-arm64', 'Chromium.app', 'Contents', 'MacOS', 'Chromium'), path.join(root, dir, 'chrome-mac', 'Chromium.app', 'Contents', 'MacOS', 'Chromium')]
      : [path.join(root, dir, 'chrome-linux', 'chrome'), path.join(root, dir, 'chrome-linux64', 'chrome')];
  return candidates.find((p) => fs.existsSync(p));
}

export function findPlaywrightChromium() {
  for (const root of new Set(cacheRoots)) {
    let dirs;
    try { dirs = fs.readdirSync(root).filter((d) => /^chromium-\d+$/.test(d)).sort(); } catch { continue; }
    for (const dir of dirs) {
      const bin = binaryFor(root, dir);
      if (bin) return bin;
    }
  }
  return undefined;
}
