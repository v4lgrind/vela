import { describe, expect, it, vi } from 'vitest';

import { findUpdate, latestReleaseNotes, parseRelease, summarizeNotes, versionCodeOf } from './appUpdate';

const apk = (version: string) => ({
  name: `Vela-${version}-android.apk`,
  browser_download_url: `https://github.com/v4lgrind/vela/releases/download/v${version}/Vela-${version}-android.apk`,
  size: 37_264_851,
});

const release = (version: string, extra: Record<string, unknown> = {}) => ({
  tag_name: `v${version}`,
  draft: false,
  prerelease: false,
  body: '',
  assets: [{ name: `Vela-${version}-linux-x86_64.AppImage`, browser_download_url: 'x', size: 1 }, apk(version)],
  ...extra,
});

const respond = (body: unknown, status = 200) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

describe('versionCodeOf', () => {
  it('matches .github/scripts/android-version.sh', () => {
    expect(versionCodeOf('v1.5.0')).toBe(1_050_000);
    expect(versionCodeOf('1.5.12')).toBe(1_051_200);
    expect(versionCodeOf('v2.0.0')).toBe(2_000_000);
  });

  it('puts every release above the codes of the old scheme (v1.4.0 = 10400)', () => {
    expect(versionCodeOf('v1.4.1')).toBeGreaterThan(10400);
  });

  it('rejects tags that are not plain semver', () => {
    expect(versionCodeOf('nightly-20261124-ee254f5')).toBeNull();
    expect(versionCodeOf('v1.4.0-beta.1')).toBeNull();
    expect(versionCodeOf('v1.100.0')).toBeNull();
  });
});

describe('summarizeNotes', () => {
  it('keeps the change lines of generated notes without author and link', () => {
    const body = [
      "## What's Changed",
      '* feat: Plex support by @v4lgrind in https://github.com/v4lgrind/vela/pull/45',
      '* fix(ci): release workflow by @v4lgrind in https://github.com/v4lgrind/vela/pull/46',
      '',
      '**Full Changelog**: https://github.com/v4lgrind/vela/compare/v1.3.1...v1.4.0',
    ].join('\r\n');
    expect(summarizeNotes(body)).toEqual(['feat: Plex support', 'fix(ci): release workflow']);
  });

  it('returns nothing for empty notes', () => {
    expect(summarizeNotes(null)).toEqual([]);
  });
});

describe('parseRelease', () => {
  it('reads version, code and the Android asset', () => {
    expect(parseRelease(release('1.5.0'))).toMatchObject({
      version: '1.5.0',
      versionCode: 1_050_000,
      apkUrl: apk('1.5.0').browser_download_url,
      size: 37_264_851,
    });
  });

  it('ignores prereleases, drafts and releases without an APK', () => {
    expect(parseRelease(release('1.5.0', { prerelease: true }))).toBeNull();
    expect(parseRelease(release('1.5.0', { draft: true }))).toBeNull();
    expect(parseRelease(release('1.5.0', { assets: [] }))).toBeNull();
  });

  it('only accepts APKs hosted on the Vela repository', () => {
    const foreign = { ...apk('1.5.0'), browser_download_url: 'https://evil.example/Vela-1.5.0-android.apk' };
    expect(parseRelease(release('1.5.0', { assets: [foreign] }))).toBeNull();
  });
});

describe('findUpdate', () => {
  it('offers the latest release to older releases and to nightlies of the previous one', async () => {
    expect((await findUpdate(10400, respond(release('1.5.0'))))?.version).toBe('1.5.0');
    expect((await findUpdate(1_040_012, respond(release('1.5.0'))))?.version).toBe('1.5.0');
  });

  it('returns null when the installed build is up to date or a later nightly', async () => {
    expect(await findUpdate(1_050_000, respond(release('1.5.0')))).toBeNull();
    expect(await findUpdate(1_050_003, respond(release('1.5.0')))).toBeNull();
  });

  it('throws on an HTTP error', async () => {
    await expect(findUpdate(1_040_000, respond({ message: 'Not Found' }, 404))).rejects.toThrow('HTTP 404');
  });
});

describe('findUpdate for the desktop app', () => {
  const desktop = (version: string) => [
    { name: `Vela-${version}-windows-x64.exe`, browser_download_url: `https://github.com/v4lgrind/vela/releases/download/v${version}/Vela-${version}-windows-x64.exe`, size: 90 },
    { name: `Vela-${version}-linux-x86_64.AppImage`, browser_download_url: `https://github.com/v4lgrind/vela/releases/download/v${version}/Vela-${version}-linux-x86_64.AppImage`, size: 120 },
    apk(version),
  ];

  it('reads the size of the installer for this platform', async () => {
    const latest = respond(release('1.7.0', { assets: desktop('1.7.0') }));
    expect(await findUpdate(1_060_100, latest, 'linux')).toMatchObject({ version: '1.7.0', versionCode: 1_070_000, size: 120 });
    expect(await findUpdate(1_060_100, latest, 'windows')).toMatchObject({ size: 90 });
  });

  it('skips a release without an installer for this platform', async () => {
    expect(await findUpdate(1_060_100, respond(release('1.7.0', { assets: [apk('1.7.0')] })), 'windows')).toBeNull();
  });
});

describe('latestReleaseNotes', () => {
  const body = '## What\'s Changed\n* feat: one by @me in https://github.com/v4lgrind/vela/pull/1\n* fix: two by @me in https://github.com/v4lgrind/vela/pull/2';

  it('returns the summarized notes of the matching tag', async () => {
    expect(await latestReleaseNotes('1.7.0', respond(release('1.7.0', { body })))).toEqual(['feat: one', 'fix: two']);
  });

  it('returns nothing for another tag or a failed request', async () => {
    expect(await latestReleaseNotes('1.7.0', respond(release('1.6.0', { body })))).toEqual([]);
    expect(await latestReleaseNotes('1.7.0', respond({}, 500))).toEqual([]);
    const offline = vi.fn(async () => { throw new TypeError('Failed to fetch'); }) as unknown as typeof fetch;
    expect(await latestReleaseNotes('1.7.0', offline)).toEqual([]);
  });
});
