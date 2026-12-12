/**
 * Finds newer Vela releases on GitHub. The Android versionCode of a release is
 * derived from its tag exactly like .github/scripts/android-version.sh does:
 * MAJOR * 1000000 + MINOR * 10000 + PATCH * 100 (v1.5.0 → 1050000). Nightlies
 * add 1–99 to the code of the release they follow.
 */

export const RELEASE_REPO = 'v4lgrind/vela';
const LATEST_RELEASE_URL = `https://api.github.com/repos/${RELEASE_REPO}/releases/latest`;
const ASSET_URL_PREFIX = `https://github.com/${RELEASE_REPO}/releases/download/`;
const MAX_NOTES = 6;

/** Which installer of a release this build installs. */
export type UpdateTarget = 'android' | 'windows' | 'linux';

const ASSET_SUFFIX: Record<UpdateTarget, string> = {
  android: '-android.apk',
  windows: '.exe',
  linux: '.AppImage',
};

export interface AvailableUpdate {
  version: string;
  versionCode: number;
  /** Android only: the desktop app downloads through electron-updater. */
  apkUrl?: string;
  /** Installer size in bytes. */
  size: number;
  /** One line per change, from the generated release notes. */
  notes: string[];
}

interface GitHubAsset {
  name: string;
  browser_download_url: string;
  size: number;
}

interface GitHubRelease {
  tag_name?: string;
  draft?: boolean;
  prerelease?: boolean;
  body?: string | null;
  assets?: GitHubAsset[];
}

/** `v1.4.0` / `1.4.0` → versionCode, or null for anything else. */
export function versionCodeOf(tag: string): number | null {
  const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(tag.trim());
  if (!match) return null;
  const [major, minor, patch] = match.slice(1).map(Number);
  if (minor > 99 || patch > 99) return null;
  return major * 1_000_000 + minor * 10_000 + patch * 100;
}

/**
 * Change lines of GitHub's generated notes ("* feat: x by @me in https://…/pull/45"),
 * without the author and PR link.
 */
export function summarizeNotes(body: string | null | undefined): string[] {
  if (!body) return [];
  return body
    .split(/\r?\n/)
    .filter((line) => /^\s*[*-]\s+/.test(line))
    .map((line) => line.replace(/^\s*[*-]\s+/, '').replace(/\s+by @\S+ in https?:\/\/\S+$/, '').trim())
    .filter(Boolean)
    .slice(0, MAX_NOTES);
}

function installerAsset(release: GitHubRelease, target: UpdateTarget): GitHubAsset | undefined {
  return release.assets?.find(
    (asset) => asset.name.endsWith(ASSET_SUFFIX[target]) && asset.browser_download_url.startsWith(ASSET_URL_PREFIX),
  );
}

/** The release as an update, or null when it isn't a published release with an installer for `target`. */
export function parseRelease(release: GitHubRelease, target: UpdateTarget = 'android'): AvailableUpdate | null {
  if (release.draft || release.prerelease || !release.tag_name) return null;
  const versionCode = versionCodeOf(release.tag_name);
  const asset = installerAsset(release, target);
  if (versionCode === null || !asset) return null;
  return {
    version: release.tag_name.replace(/^v/, ''),
    versionCode,
    ...(target === 'android' ? { apkUrl: asset.browser_download_url } : {}),
    size: asset.size,
    notes: summarizeNotes(release.body),
  };
}

async function fetchLatestRelease(fetchImpl: typeof fetch): Promise<GitHubRelease> {
  const response = await fetchImpl(LATEST_RELEASE_URL, { headers: { Accept: 'application/vnd.github+json' } });
  if (!response.ok) throw new Error(`GitHub releases: HTTP ${response.status}`);
  return (await response.json()) as GitHubRelease;
}

/** The latest release when it is newer than the installed build, else null. */
export async function findUpdate(
  installedCode: number,
  fetchImpl: typeof fetch = fetch,
  target: UpdateTarget = 'android',
): Promise<AvailableUpdate | null> {
  const update = parseRelease(await fetchLatestRelease(fetchImpl), target);
  return update && update.versionCode > installedCode ? update : null;
}

/** Notes of the latest release if it is `version`; nothing otherwise, never an error. */
export async function latestReleaseNotes(version: string, fetchImpl: typeof fetch = fetch): Promise<string[]> {
  try {
    const release = await fetchLatestRelease(fetchImpl);
    return release.tag_name?.replace(/^v/, '') === version ? summarizeNotes(release.body) : [];
  } catch {
    return [];
  }
}
