import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import monkey from 'vite-plugin-monkey';
import { MATCH_PATTERNS } from './src/server-config';

// Output filename is single-sourced so the @downloadURL/@updateURL can't drift from it.
const USERSCRIPT_FILE = 'bmr-con-buddy.user.js';
const META_FILE = USERSCRIPT_FILE.replace(/\.user\.js$/, '.meta.js');
// Stable "latest release" asset URLs (see .github/workflows/release.yml). Tampermonkey
// polls @updateURL (the small .meta.js) for a version bump, then pulls @downloadURL.
const RELEASE_BASE = 'https://github.com/ethik11/bmrconbuddy/releases/latest/download';

const ICON_PNG = readFileSync(
  path.join(path.dirname(fileURLToPath(import.meta.url)), 'assets/icon.png'),
);
const ICON_DATA_URI = `data:image/png;base64,${ICON_PNG.toString('base64')}`;

// The userscript banner is generated from this config:
//   - @match      derived from MATCH_PATTERNS (single-sourced via src/server-config.ts)
//   - @grant      auto-detected from GM_* usage in the source (autoGrant, on by default)
//   - @version    auto-filled from package.json (bump the version there, then tag v<version>)
//   - @icon       inlined data URI from assets/icon.png so Tampermonkey needs no extra fetch
//   - @connect    listed explicitly below — these are NOT auto-detected
// The version the script reports to the install page (same value as @version).
const SCRIPT_VERSION =
  process.env.BSS_DEV_VERSION ||
  (
    JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
      version: string;
    }
  ).version;

export default defineConfig({
  define: { __BSS_VERSION__: JSON.stringify(SCRIPT_VERSION) },
  plugins: [
    monkey({
      entry: 'src/main.ts',
      userscript: {
        name: 'BM RCON Buddy',
        namespace: 'https://communitybanlist.com',
        description:
          'Squad RCON toolkit: CBL chips, feed colors, admin-tag name colors, note menu, BM flag rows.',
        author: 'Ethik',
        license: 'MIT',
        icon: ICON_DATA_URI,
        // Local test builds can override @version (BSS_DEV_VERSION=1.9.0.901 pnpm build)
        // so Tampermonkey treats each one as an update; releases use package.json.
        ...(process.env.BSS_DEV_VERSION ? { version: process.env.BSS_DEV_VERSION } : {}),
        match: MATCH_PATTERNS,
        // document-start: the passive network tap (src/data/tap.ts) must wrap
        // fetch/XHR/WebSocket before Battlemetrics' bundle runs.
        'run-at': 'document-start',
        connect: [
          'communitybanlist.com',
          'www.battlemetrics.com',
          // Warn / kick / ban with the admin's own API token (src/app/admin-api.ts).
          'api.battlemetrics.com',
          'api.steampowered.com',
          // Profile archives: archive.ph (default), Wayback Machine (backup).
          'archive.ph',
          'web.archive.org',
          'archive.org',
        ],
        downloadURL: `${RELEASE_BASE}/${USERSCRIPT_FILE}`,
        updateURL: `${RELEASE_BASE}/${META_FILE}`,
      },
      build: {
        fileName: USERSCRIPT_FILE,
        metaFileName: true, // emit bmr-con-buddy.meta.js (metadata only) for update checks
      },
    }),
  ],
});
