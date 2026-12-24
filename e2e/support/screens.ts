import type { TestUser } from './fixtures';
import { CHANNEL } from './global-setup';
import { itemOf, librariesOf } from './jellyfin';

const item = (name: string) => async (user: TestUser) => `/item/${(await itemOf(user.id, name)).Id}`;
const library = (name: string) => async (user: TestUser) =>
  `/libraryItem/${name}/${(await librariesOf(user.id)).find((l) => l.Name === name)?.Id}`;

interface Screen {
  name: string;
  path: (user: TestUser) => Promise<string> | string;
  /** What shows it has loaded: a title from the server, or a key of src/locales. */
  loaded: string;
  /** Not made for the television. */
  touchOnly?: boolean;
}

export const SCREENS: Screen[] = [
  { name: 'home', path: () => '/libraries', loaded: 'E2E Movie' },
  { name: 'libraries', path: () => '/library', loaded: 'nav.library', touchOnly: true },
  { name: 'movies', path: library('Movies'), loaded: 'Alpha Test' },
  { name: 'shows', path: library('Shows'), loaded: 'E2E Show' },
  { name: 'music', path: library('Music'), loaded: 'E2E Album', touchOnly: true },
  { name: 'live TV', path: library('Live TV'), loaded: CHANNEL },
  { name: 'movie', path: item('E2E Movie'), loaded: 'Ada Example' },
  { name: 'show', path: item('E2E Show'), loaded: 'Season 1' },
  { name: 'season', path: item('Season 1'), loaded: 'E2E Pilot', touchOnly: true },
  { name: 'episode', path: item('E2E Pilot'), loaded: 'E2E Pilot' },
  { name: 'album', path: item('E2E Album'), loaded: 'Third Track', touchOnly: true },
  { name: 'artist', path: item('E2E Artist'), loaded: 'E2E Album', touchOnly: true },
  { name: 'person', path: async (user) => `/person/${(await itemOf(user.id, 'Ada Example')).Id}`, loaded: 'E2E Movie' },
  { name: 'search', path: () => '/search', loaded: 'search.hint' },
  { name: 'downloads', path: () => '/offline', loaded: 'downloads.emptyTitle', touchOnly: true },
  { name: 'settings', path: () => '/settings', loaded: 'settings.debugLogs' },
  { name: 'logs', path: () => '/logs', loaded: 'logs.clear' },
];
