/**
 * Packages a release from the current build (`npm run package`):
 *
 *   web-ext-artifacts/web3-honeypot-chrome-<version>.zip   Chrome Web Store upload
 *   web-ext-artifacts/web3-honeypot-firefox-<version>.zip  addons.mozilla.org upload
 *   web-ext-artifacts/web3-honeypot-source-<version>.zip   source code for AMO review
 *
 * The source archive is `git archive HEAD`, so the working tree must be clean —
 * otherwise the reviewed source would not match the uploaded build.
 */

import { execFileSync } from 'child_process';
import { readFileSync } from 'fs';

const ARTIFACTS = 'web-ext-artifacts';

function run(command: string, args: string[]): string {
  return execFileSync(command, args, { encoding: 'utf8' });
}

const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as {
  version: string;
};

if (run('git', ['status', '--porcelain']).trim() !== '') {
  throw new Error('Working tree is not clean; commit before packaging.');
}

for (const browser of ['chrome', 'firefox'] as const) {
  run('npx', [
    'web-ext',
    'build',
    '--source-dir',
    `dist/dist-${browser}`,
    '--artifacts-dir',
    ARTIFACTS,
    '--filename',
    `web3-honeypot-${browser}-${version}.zip`,
    '--overwrite-dest',
  ]);
}

run('git', [
  'archive',
  '--format=zip',
  `--prefix=web3-honeypot-${version}/`,
  '-o',
  `${ARTIFACTS}/web3-honeypot-source-${version}.zip`,
  'HEAD',
]);

console.log(`Packaged ${version} into ${ARTIFACTS}/`);
