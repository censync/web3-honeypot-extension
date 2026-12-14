import { Builder } from './buildUtils';

const watchFlag = process.argv.includes('--watch');
const devFlag = process.argv.includes('--dev');
const chromeFlag = process.argv.includes('--chrome');
const firefoxFlag = process.argv.includes('--firefox');

const builder = new Builder({ watchFlag, devFlag, chromeFlag, firefoxFlag });

// Background: service worker (Chrome) / non-persistent event page (Firefox).
// Keep this path in sync with `background` in manifest.json and firefox.json.
builder.addBuildFile('src/background/index.ts');

// Injected at document_start on non-whitelisted hosts (registered dynamically by
// RegistrationManager): MAIN-world provider and ISOLATED-world bridge.
builder.addBuildFile('src/page/index.ts');
builder.addBuildFile('src/content/bridge.ts');

// Popup UI.
builder.addBuildFile('src/popup/main/main.ts');
builder.addStaticFile('src/popup/main/main.html');

// Options page (full-tab settings + activity).
builder.addBuildFile('src/options/main/options.ts');
builder.addStaticFile('src/options/main/options.html');

// Static assets.
builder.addStaticDir('icons');
builder.addStaticDir('css');

void builder.build();
