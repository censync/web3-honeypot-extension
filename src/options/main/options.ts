import { ConfigRepository } from '../../common/storage/ConfigRepository';
import { StatsRepository } from '../../common/storage/StatsRepository';
import { StorageService } from '../../common/storage/StorageService';
import { parseTrustHash } from '../../common/trustLink';
import { bindTheme } from '../../ui/theme';
import { OptionsApp } from '../OptionsApp';

async function main(): Promise<void> {
  const root = document.getElementById('app');
  if (!root) {
    return;
  }
  const local = new StorageService();
  const config = new ConfigRepository(local);
  bindTheme(config);
  const app = new OptionsApp(
    root,
    config,
    new StatsRepository(local),
    parseTrustHash(window.location.hash),
    // Drop the fragment so a reload does not ask again.
    () => history.replaceState(null, '', window.location.pathname)
  );
  await app.render();
}

void main().catch(() => undefined);
