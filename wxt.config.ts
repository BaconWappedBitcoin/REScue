import { existsSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'wxt';
import preact from '@preact/preset-vite';
import { noInnerHtml } from './scripts/no-inner-html';
import { CLOUD_PROVIDER_ORIGINS } from './src/contracts/cloud';

// Reddit origins REScue runs on. old.reddit.com is handled by its own small entrypoint.
export const REDDIT_MATCHES = ['*://www.reddit.com/*', '*://reddit.com/*', '*://sh.reddit.com/*'];
export const REDDIT_EXCLUDES = ['*://*.reddit.com/media*'];

/**
 * `dir` with every link resolved, spelled with a drive letter where one maps the network share:
 * module imports do not resolve from a bare \\server\share path, so a resolved
 * \\server\share\a\b becomes T:\a\b again (T: being the drive mapped to \\server\share).
 */
function realRoot(dir: string): string {
  const real = realpathSync.native(dir);
  if (!real.startsWith('\\\\')) return real;
  for (let c = 65; c <= 90; c++) {
    const drive = `${String.fromCharCode(c)}:\\`;
    if (!existsSync(drive)) continue;
    const share = realpathSync.native(drive).replace(/\\$/, '');
    if (share.startsWith('\\\\') && real.toLowerCase().startsWith(`${share.toLowerCase()}\\`)) {
      return drive + real.slice(share.length + 1);
    }
  }
  return real;
}

export default defineConfig({
  // The project's real location. The repo may be opened through a link (T:\git\REScue is a link on
  // the file share to wicklight\repo\git\REScue); the bundler resolves some paths through the link
  // and others not, which breaks the HTML entrypoints ("fileName ... must be ... neither absolute
  // nor relative paths"). Building from the real location keeps every path on one side.
  root: realRoot(process.cwd()),
  srcDir: 'src',
  // WXT_OUT_DIR builds elsewhere, e.g. on local disk when the repo is on a network share.
  outDir: process.env.WXT_OUT_DIR ?? '.output',
  vite: () => ({ plugins: [noInnerHtml(), preact()] }),
  hooks: {
    // The neutrality scores ship as a plain data file the background reads on request (not inside
    // any script, so pages that do not use it never parse it). Not web-accessible.
    'build:publicAssets': (_wxt, files) => {
      files.push({
        absoluteSrc: resolve('src/data/neutrality-scores.json'),
        relativeDest: 'neutrality-scores.json',
      });
    },
  },
  // The AMO source upload: the project as reviewers need it, without the session notes.
  zip: {
    excludeSources: [
      'docs/handoff.md',
      'test-results/**',
      'tests/fixtures/captured/**',
      'firefox-output/**',
      'playwright-report/**',
    ],
  },
  manifest: ({ browser }) => ({
    name: 'REScue for Reddit',
    short_name: 'REScue',
    description: 'Reddit Enhancement Suite features for modern Reddit and sh.reddit.com.',
    homepage_url: 'https://github.com/ionflarelabs/REScue',
    // Firefox does not accept declarativeNetRequest as an optional permission. There REScue holds
    // declarativeNetRequestWithHostAccess (no install warning), which can only act on hosts the
    // user also granted, and *.redd.it stays optional: blocking is still opt-in.
    // `alarms`: the 15-minute cloud sync check (no install warning, does nothing until the user
    // connects a storage provider). Firefox does not accept `identity` as an optional permission
    // (MDN optional_permissions list), so there it is required; it shows no install warning and is
    // used only when the user connects cloud sync. Chrome asks for it when the user connects.
    permissions:
      browser === 'firefox'
        ? [
            'storage',
            'unlimitedStorage',
            'scripting',
            'declarativeNetRequestWithHostAccess',
            'alarms',
            'identity',
          ]
        : ['storage', 'unlimitedStorage', 'scripting', 'alarms'],
    host_permissions: REDDIT_MATCHES,
    // Asked for only when the user turns on "Block media downloads" (inlineMedia), or connects a
    // cloud storage provider (only that provider's API hosts), from the extension's own pages;
    // nothing here is granted at install.
    ...(browser === 'firefox'
      ? {}
      : { optional_permissions: ['declarativeNetRequest', 'identity'] }),
    optional_host_permissions: ['*://*.redd.it/*', ...Object.values(CLOUD_PROVIDER_ORIGINS).flat()],
    ...(browser === 'firefox'
      ? {
          browser_specific_settings: {
            gecko: {
              id: 'rescue@rescue-extension',
              // 140: the first version that reads data_collection_permissions (AMO warns otherwise).
              strict_min_version: '140.0',
              // AMO's declaration that the add-on collects and transmits no data.
              data_collection_permissions: { required: ['none'] },
            },
            // Firefox for Android reads data_collection_permissions from 142.
            gecko_android: { strict_min_version: '142.0' },
          },
        }
      : { minimum_chrome_version: '120' }),
  }),
});
