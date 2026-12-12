import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * Dependency rules of the multi-backend architecture
 * (docs/superpowers/plans/2026-11-22-plex-support.md):
 * - `domain` depends on nothing;
 * - each backend depends on `domain` and its own SDK only;
 * - the app never imports a backend or a server SDK directly.
 */

const SRC = resolve(__dirname);
const SOURCE_FILE = /\.(ts|vue)$/;
const IMPORT = /(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)|import\s+['"]([^'"]+)['"]/g;

/** Server SDKs, each usable only inside its own backend. */
const SERVER_SDKS: Record<string, string> = { '@jellyfin/sdk': 'jellyfin' };

/** The only app module allowed into `backends`, and only through the registry. */
const BACKEND_IMPORTERS = ['store/session-store.ts'];
const REGISTRY = 'backends/registry.ts';

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === '__fixtures__' ? [] : sourceFiles(path);
    return SOURCE_FILE.test(name) ? [path] : [];
  });
}

function importsOf(path: string): string[] {
  return [...readFileSync(path, 'utf8').matchAll(IMPORT)].map((m) => m[1] ?? m[2] ?? m[3]);
}

const files = sourceFiles(SRC).map((path) => ({ path: relative(SRC, path), imports: importsOf(path) }));
const inside = (dir: string) => files.filter((f) => f.path.startsWith(`${dir}/`));
const isTest = (path: string) => path.endsWith('.test.ts');
/** Tests may use the test runner and Node built-ins (fixtures on disk). */
const isTestTooling = (spec: string, path: string) => isTest(path) && (spec === 'vitest' || spec.startsWith('node:'));

function violations(scope: { path: string; imports: string[] }[], isAllowed: (spec: string, path: string) => boolean): string[] {
  return scope.flatMap(({ path, imports }) => imports.filter((spec) => !isAllowed(spec, path)).map((spec) => `${path} → ${spec}`));
}

describe('architecture', () => {
  it('finds the source tree', () => {
    expect(inside('domain').length).toBeGreaterThan(0);
    expect(inside('backends').length).toBeGreaterThan(0);
  });

  it('domain imports only itself', () => {
    expect(violations(inside('domain'), (spec, path) => spec.startsWith('./') || isTestTooling(spec, path))).toEqual([]);
  });

  it('each backend imports only the domain, itself and its own SDK', () => {
    const allowed = (spec: string, path: string) => {
      const backend = path.split('/')[1];
      if (spec === '@/domain' || spec.startsWith('./') || spec.startsWith('../')) return true;
      if (isTestTooling(spec, path)) return true;
      return backend === 'jellyfin' && spec.startsWith('@jellyfin/sdk');
    };
    expect(violations(inside('backends'), allowed)).toEqual([]);
  });

  it('backends do not reach into each other through relative paths', () => {
    const crossing = inside('backends').flatMap(({ path, imports }) =>
      imports
        .filter((spec) => spec.startsWith('.'))
        .map((spec) => relative(SRC, resolve(SRC, path, '..', spec)))
        .filter((target) => path !== REGISTRY && target.split('/')[1] !== path.split('/')[1])
        .map((target) => `${path} → ${target}`));
    expect(crossing).toEqual([]);
  });

  it('the app does not import backends', () => {
    const app = files.filter((f) => !f.path.startsWith('backends/') && !BACKEND_IMPORTERS.includes(f.path));
    const intoBackends = (spec: string, path: string) =>
      spec.startsWith('@/backends') || (spec.startsWith('.') && relative(SRC, resolve(SRC, path, '..', spec)).startsWith('backends/'));
    expect(violations(app, (spec, path) => !intoBackends(spec, path))).toEqual([]);
  });

  it('the session store reaches backends only through the registry', () => {
    const importers = files.filter((f) => BACKEND_IMPORTERS.includes(f.path));
    expect(violations(importers, (spec) => !spec.startsWith('@/backends') || spec === '@/backends/registry')).toEqual([]);
  });

  it('server SDKs are imported only by their own backend', () => {
    const misplaced = files.flatMap(({ path, imports }) =>
      imports
        .filter((spec) => Object.entries(SERVER_SDKS).some(([sdk, backend]) => spec.startsWith(sdk) && !path.startsWith(`backends/${backend}/`)))
        .map((spec) => `${path} → ${spec}`));
    expect(misplaced).toEqual([]);
  });
});

/** Text of each `callee(…)` call in `source`, parentheses balanced. */
function callsOf(source: string, callee: string): string[] {
  const calls: string[] = [];
  for (let start = source.indexOf(`${callee}(`); start >= 0; start = source.indexOf(`${callee}(`, start + 1)) {
    let depth = 0;
    let end = start + callee.length;
    do {
      if (source[end] === '(') depth += 1;
      if (source[end] === ')') depth -= 1;
      end += 1;
    } while (depth > 0 && end < source.length);
    calls.push(source.slice(start, end));
  }
  return calls;
}

describe('network requests', () => {
  /**
   * Capacitor's native HTTP waits forever unless given timeouts. A request on a
   * dead connection (network change, Plex relay) then never settles, and the
   * download that awaits it stays at 99 % (2026-12-10).
   */
  it('every Filesystem.downloadFile call sets a connect and a read timeout', () => {
    const calls = files
      .filter(({ path }) => !isTest(path))
      .flatMap(({ path }) => callsOf(readFileSync(join(SRC, path), 'utf8'), 'Filesystem.downloadFile').map((call) => ({ path, call })));
    expect(calls.length).toBeGreaterThan(0);
    const unbounded = calls.filter(({ call }) => !/\bconnectTimeout\b/.test(call) || !/\breadTimeout\b/.test(call));
    expect(unbounded.map(({ path, call }) => `${path}: ${call.split('\n')[0]}`)).toEqual([]);
  });
});

describe('desktop release', () => {
  const ROOT = resolve(SRC, '..');
  const read = (path: string) => readFileSync(join(ROOT, path), 'utf8');
  /** The `desktop:` job of release.yml, up to the next top-level job. */
  const desktopJob = () => /\n {2}desktop:\n([\s\S]*?)\n {2}\w[\w-]*:\n/.exec(read('.github/workflows/release.yml'))?.[1] ?? '';

  /** electron-updater reads app-update.yml (from `publish`) and the release's latest*.yml + blockmaps. */
  it('publishes what electron-updater needs', () => {
    const builder = read('electron-builder.yml');
    expect(builder).toMatch(/provider: github/);
    expect(builder).toMatch(/owner: v4lgrind/);
    expect(builder).toMatch(/repo: vela/);
    const job = desktopJob();
    expect(job).toContain('latest.yml');
    expect(job).toContain('latest-linux.yml');
    expect(job).toContain('.blockmap');
  });

  /** Stable builds never see prereleases; nightlies never feed the updater. */
  it('keeps the update channel of the repo stable', () => {
    expect(JSON.parse(read('package.json'))).not.toHaveProperty('velaUpdateChannel');
    expect(read('.github/workflows/desktop-build.yml')).not.toMatch(/latest(-linux)?\.yml/);
  });

  /** The main process is bundled (with electron-updater) instead of shipping node_modules. */
  it('does not ship node_modules', () => {
    const builder = read('electron-builder.yml');
    expect(builder).toContain('"!node_modules/**/*"');
    expect(builder).toContain('dist-electron/*.cjs');
  });
});
