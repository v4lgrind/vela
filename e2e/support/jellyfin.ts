import { existsSync, readFileSync } from 'node:fs';

/** The test Jellyfin, as written by scripts/e2e/seed-jellyfin.sh. */
export function jellyfinEnv(): { url: string; token: string } {
  const file = `${process.env.E2E_DIR ?? '.e2e'}/env`;
  if (!existsSync(file)) throw new Error(`No ${file}: run scripts/e2e/seed-jellyfin.sh first`);
  const env = Object.fromEntries(readFileSync(file, 'utf8').trim().split('\n').map((line) => line.split(/=(.*)/s)));
  return { url: env.JF_URL, token: env.JF_TOKEN };
}

export async function api<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  const { url, token } = jellyfinEnv();
  const res = await fetch(url + path, {
    method,
    headers: { Authorization: `MediaBrowser Token="${token}"`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${method} ${path}: HTTP ${res.status}`);
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export interface JellyfinItem {
  Id: string;
  Name: string;
  RunTimeTicks: number;
  UserData: { Played: boolean; IsFavorite: boolean; PlaybackPositionTicks: number };
}

/** An item as the server sees it for this user: the proof that a tap really changed something. */
export async function itemOf(userId: string, name: string): Promise<JellyfinItem> {
  const query = `/Items?Recursive=true&IncludeItemTypes=Movie,Series,Season,Episode,Audio,MusicAlbum,MusicArtist&enableUserData=true&userId=${userId}`;
  const [{ Items }, people] = await Promise.all([query, `/Persons?userId=${userId}`].map((path) => api<{ Items: JellyfinItem[] }>('GET', path)));
  const item = [...Items, ...people.Items].find((i) => i.Name === name);
  if (!item) throw new Error(`No "${name}" on the test Jellyfin`);
  return item;
}

export interface Library { Id: string; Name: string }

export async function librariesOf(userId: string): Promise<Library[]> {
  return (await api<{ Items: Library[] }>('GET', `/UserViews?userId=${userId}`)).Items;
}

/** Leaves an item half watched, so that the home page has something to resume. */
export async function startWatching(userId: string, name: string): Promise<void> {
  const { Id, RunTimeTicks } = await itemOf(userId, name);
  await api('POST', `/UserItems/${Id}/UserData?userId=${userId}`, {
    PlaybackPositionTicks: Math.round(RunTimeTicks / 2), Played: false, LastPlayedDate: new Date().toISOString(),
  });
}

export async function setPlayed(userId: string, name: string): Promise<void> {
  await api('POST', `/UserPlayedItems/${(await itemOf(userId, name)).Id}?userId=${userId}`);
}

/** Someone types the code shown by the app in their Jellyfin. */
export async function approveCode(userId: string, code: string): Promise<void> {
  await api('POST', `/QuickConnect/Authorize?code=${code}&userId=${userId}`);
}
