import * as chokidar from 'chokidar';
import { context } from 'esbuild';
import type { BuildOptions } from 'esbuild';
import { promises as fs } from 'fs';
import path from 'path';

export type Browser = 'firefox' | 'chrome';

export const distDir = (targetBrowser: Browser): string =>
  `dist/dist-${targetBrowser}`;

const distPath = (relPath: string, targetBrowser: Browser): string =>
  path.join(distDir(targetBrowser), relPath);

/**
 * Writes the per-browser manifest: Chrome uses `manifest.json` as-is; Firefox
 * shallow-merges `firefox.json` over it (replacing `background`, adding
 * `browser_specific_settings`). The manifest version must equal package.json's —
 * a mismatch fails the build rather than shipping an ambiguous release.
 */
async function makeManifestFile(targetBrowser: Browser): Promise<void> {
  const base = await readJson('manifest.json');
  const pkg = await readJson('package.json');
  if (base.version !== pkg.version) {
    throw new Error(
      `manifest.json version ${String(base.version)} != package.json version ${String(pkg.version)}`
    );
  }
  const overrides =
    targetBrowser === 'firefox' ? await readJson('firefox.json') : {};
  await fs.writeFile(
    distPath('manifest.json', targetBrowser),
    `${JSON.stringify({ ...base, ...overrides }, null, 2)}\n`
  );
}

async function readJson(file: string): Promise<Record<string, unknown>> {
  return JSON.parse(await fs.readFile(file, 'utf8')) as Record<string, unknown>;
}

export interface BuilderOptions {
  watchFlag: boolean;
  devFlag: boolean;
  chromeFlag: boolean;
  firefoxFlag: boolean;
}

export class Builder {
  private readonly buildFiles: string[] = [];
  private readonly staticFiles: string[] = [];
  private readonly staticDirs: string[] = [];

  constructor(private readonly options: BuilderOptions) {}

  addBuildFile(file: string): void {
    this.buildFiles.push(file);
  }

  addStaticFile(file: string): void {
    this.staticFiles.push(file);
  }

  addStaticDir(dir: string): void {
    this.staticDirs.push(dir);
  }

  private bundleOptions(file: string, targetBrowser: Browser): BuildOptions {
    return {
      entryPoints: [file],
      bundle: true,
      outdir: distPath(path.dirname(file), targetBrowser),
      target: ['chrome111', 'firefox140'],
      sourcemap: this.options.devFlag ? 'inline' : false,
      define: {
        'process.env.NODE_ENV': this.options.devFlag
          ? '"development"'
          : '"production"',
      },
      logLevel: this.options.watchFlag ? 'info' : 'warning',
    };
  }

  private async bundle(file: string, targetBrowser: Browser): Promise<void> {
    const ctx = await context(this.bundleOptions(file, targetBrowser));
    if (this.options.watchFlag) {
      await ctx.watch();
      return;
    }
    try {
      await ctx.rebuild();
    } finally {
      await ctx.dispose();
    }
  }

  private async copyStaticFile(
    file: string,
    targetBrowser: Browser
  ): Promise<void> {
    await fs.mkdir(distPath(path.dirname(file), targetBrowser), {
      recursive: true,
    });
    await fs.copyFile(file, distPath(file, targetBrowser));
    if (this.options.watchFlag) {
      chokidar.watch(file).on('change', () => {
        void fs.copyFile(file, distPath(file, targetBrowser));
      });
    }
  }

  private async copyStaticDir(
    dir: string,
    targetBrowser: Browser
  ): Promise<void> {
    // Dotfiles (.DS_Store, editor droppings) never ship in the package.
    await fs.cp(dir, distPath(dir, targetBrowser), {
      recursive: true,
      filter: (source) => !path.basename(source).startsWith('.'),
    });
    if (this.options.watchFlag) {
      chokidar.watch(dir).on('all', (event, filepath) => {
        if (event === 'add' || event === 'change') {
          void fs.copyFile(
            filepath,
            distPath(
              path.join(dir, path.relative(dir, filepath)),
              targetBrowser
            )
          );
        }
      });
    }
  }

  private async makeManifest(targetBrowser: Browser): Promise<void> {
    await makeManifestFile(targetBrowser);
    if (this.options.watchFlag) {
      chokidar
        .watch(['manifest.json', 'firefox.json', 'package.json'])
        .on('change', () => {
          void makeManifestFile(targetBrowser);
        });
    }
  }

  async buildForBrowser(targetBrowser: Browser): Promise<void> {
    // Start from a clean output dir so stale artifacts from a previous build
    // (e.g. removed entry points) never linger in the packaged extension.
    await fs.rm(distDir(targetBrowser), { recursive: true, force: true });
    await fs.mkdir(distDir(targetBrowser), { recursive: true });

    // Await every task so a bundling failure rejects (and fails the process)
    // instead of being silently dropped.
    await Promise.all([
      ...this.buildFiles.map((file) => this.bundle(file, targetBrowser)),
      ...this.staticFiles.map((file) =>
        this.copyStaticFile(file, targetBrowser)
      ),
      ...this.staticDirs.map((dir) => this.copyStaticDir(dir, targetBrowser)),
      this.makeManifest(targetBrowser),
    ]);
  }

  async build(): Promise<void> {
    try {
      if (this.options.chromeFlag) {
        await this.buildForBrowser('chrome');
      }
      if (this.options.firefoxFlag) {
        await this.buildForBrowser('firefox');
      }
    } catch (error) {
      console.error('Build failed:', error);
      process.exitCode = 1;
    }
  }
}
