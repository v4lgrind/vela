import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { LibraryQuery, PlaybackPlan, ServerConnection } from '@/domain';

import movieDetail from './__fixtures__/movie-detail.json';
import resume from './__fixtures__/resume.json';
import userViews from './__fixtures__/user-views.json';

import { createJellyfinBackend } from './index';

const SERVER = 'https://jf.example';
const identity = { product: 'Vela Android', version: '1.0.0', deviceName: 'Android', platform: 'Android' };
const connection: ServerConnection = {
  kind: 'jellyfin', serverId: 'srv', serverName: 'Maison', user: { id: 'u1', name: 'demo' },
  baseUrl: SERVER, candidateUrls: [], tokenKey: 'jellyfin:srv:u1', deviceId: 'dev-1',
};

let requests: { method: string; path: string; params: URLSearchParams; body?: unknown }[] = [];
let responses: Record<string, { status?: number; body?: unknown }> = {};

beforeEach(() => {
  requests = [];
  responses = {};
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const parsed = new URL(url);
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    requests.push({ method: init?.method ?? 'GET', path: parsed.pathname, params: parsed.searchParams, body });
    const response = responses[parsed.pathname] ?? { body: { Items: [], TotalRecordCount: 0 } };
    return new Response(response.body === undefined ? null : JSON.stringify(response.body), { status: response.status ?? 200 });
  }));
});
afterEach(() => vi.unstubAllGlobals());

const backend = () => createJellyfinBackend(connection, 'tok', identity);
const query = (overrides: Partial<LibraryQuery> = {}): LibraryQuery => ({
  view: 'items', sort: { by: 'title', order: 'asc' }, filter: {}, offset: 0, limit: 48, ...overrides,
});

describe('Jellyfin backend: catalog', () => {
  it('lists libraries without the playlists view', async () => {
    responses['/UserViews'] = { body: { Items: [...userViews.Items, { Id: 'p', Name: 'Playlists', CollectionType: 'playlists' }] } };
    const libraries = await backend().catalog.libraries();
    expect(libraries.map((l) => l.kind)).toEqual(['movies', 'shows', 'music']);
    expect(requests[0].params.get('userId')).toBe('u1');
  });

  it('translates a library query into Jellyfin parameters', async () => {
    responses['/Items'] = { body: { Items: movieDetail.Items, TotalRecordCount: 24 } };
    const page = await backend().catalog.browse('lib1', query({
      sort: { by: 'dateAdded', order: 'desc' }, filter: { unplayed: true, favorites: true, genres: ['Drame', 'Thriller'], letter: 'B' },
      offset: 48,
    }));
    expect(page.total).toBe(24);
    expect(page.items[0].kind).toBe('movie');
    const params = requests[0].params;
    expect(Object.fromEntries(params)).toMatchObject({
      userId: 'u1', parentId: 'lib1', recursive: 'true', sortBy: 'DateCreated', sortOrder: 'Descending',
      nameStartsWith: 'B', startIndex: '48', limit: '48',
    });
    // Lists are repeated parameters, as the SDK sends them.
    expect(params.getAll('includeItemTypes')).toEqual(['Movie', 'Series', 'MusicAlbum', 'BoxSet']);
    expect(params.getAll('filters')).toEqual(['IsUnplayed', 'IsFavorite']);
    expect(params.getAll('genres')).toEqual(['Drame', 'Thriller']);
    // The desktop table shows the genre, the date added and the counts.
    expect(params.getAll('fields')).toEqual(['Genres', 'DateCreated']);
  });

  it('sorts songs by album and by duration', async () => {
    await backend().catalog.browse('music', query({ view: 'tracks', sort: { by: 'album', order: 'asc' } }));
    await backend().catalog.browse('music', query({ view: 'tracks', sort: { by: 'duration', order: 'desc' } }));
    expect(requests[0].params.get('sortBy')).toBe('Album');
    expect(requests[1].params.get('sortBy')).toBe('Runtime');
    expect(requests[1].params.get('sortOrder')).toBe('Descending');
  });

  it('sorts albums by album artist, then by name', async () => {
    await backend().catalog.browse('music', query({ view: 'albums', sort: { by: 'artist', order: 'asc' } }));
    expect(requests[0].params.getAll('sortBy').join(',')).toBe('AlbumArtist,SortName');
  });

  it('uses the album artists endpoint and audio playlists for music views', async () => {
    await backend().catalog.browse('music', query({ view: 'artists' }));
    await backend().catalog.browse('music', query({ view: 'playlists', filter: { genres: ['Pop'] } }));
    expect(requests[0].path).toBe('/Artists/AlbumArtists');
    expect(requests[1].params.get('includeItemTypes')).toBe('Playlist');
    expect(requests[1].params.get('mediaTypes')).toBe('Audio');
    // Only the playlists table shows a count: ChildCount costs the server a query per item.
    expect(requests[1].params.getAll('fields')).toEqual(['Genres', 'DateCreated', 'ChildCount']);
    expect(requests[1].params.has('parentId')).toBe(false);
    expect(requests[1].params.has('genres')).toBe(false);
  });

  it('fetches an item with the detail fields', async () => {
    responses['/Items'] = { body: movieDetail };
    const item = await backend().catalog.item(movieDetail.Items[0].Id);
    expect(item.kind).toBe('movie');
    expect(requests[0].params.getAll('fields')).toContain('MediaSources');
    responses['/Items'] = { body: { Items: [] } };
    await expect(backend().catalog.item('missing')).rejects.toThrow('Item not found');
  });

  it('maps the resume list and picks an item library from its ancestors', async () => {
    responses['/UserItems/Resume'] = { body: resume };
    expect((await backend().catalog.resumeItems(12)).map((i) => i.kind)).toEqual(['movie', 'episode', 'movie']);

    responses['/UserViews'] = { body: userViews };
    const music = userViews.Items[2].Id;
    responses['/Items/x/Ancestors'] = { body: [
      { Id: 'album', Type: 'MusicAlbum' }, { Id: 'books', Type: 'CollectionFolder' },
      { Id: music, Type: 'CollectionFolder' }, { Id: 'root', Type: 'UserRootFolder' },
    ] };
    // A known library wins over the first collection folder.
    expect(await backend().catalog.libraryOf('x')).toBe(music);

    responses['/Items/y/Ancestors'] = { body: [{ Id: 'album', Type: 'MusicAlbum' }, { Id: 'books', Type: 'CollectionFolder' }] };
    expect(await backend().catalog.libraryOf('y')).toBe('books');
    responses['/Items/z/Ancestors'] = { body: [{ Id: 'album', Type: 'MusicAlbum' }] };
    expect(await backend().catalog.libraryOf('z')).toBeUndefined();
  });

  it('asks for the summary in every home row (the TV home shows it)', async () => {
    const { catalog } = backend();
    await Promise.all([catalog.resumeItems(12), catalog.upNext(20), catalog.latest('lib1', 10)]);
    expect(requests.map((r) => [r.path, r.params.getAll('fields').includes('Overview')])).toEqual([
      ['/UserItems/Resume', true], ['/Shows/NextUp', true], ['/Items/Latest', true],
    ]);
  });
});

describe('Jellyfin backend: user data, music, images', () => {
  it('marks played and unplayed', async () => {
    await backend().userData.setPlayed('m1', true);
    await backend().userData.setPlayed('m1', false);
    expect(requests.map((r) => `${r.method} ${r.path}`)).toEqual(['POST /UserPlayedItems/m1', 'DELETE /UserPlayedItems/m1']);
  });

  it('adds and removes a favorite', async () => {
    await backend().userData.setFavorite?.('t1', true);
    await backend().userData.setFavorite?.('t1', false);
    expect(requests.map((r) => `${r.method} ${r.path}`)).toEqual(['POST /UserFavoriteItems/t1', 'DELETE /UserFavoriteItems/t1']);
  });

  it('builds the universal audio URL', () => {
    const url = new URL(backend().music.streamUrl('t1', {
      maxBitrate: 140_000_000, directContainers: ['mp3', 'flac'], transcode: { container: 'mp3', codec: 'mp3', protocol: 'http' },
    }));
    expect(url.pathname).toBe('/Audio/t1/universal');
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      ApiKey: 'tok', Container: 'mp3,flac', TranscodingProtocol: 'http', MaxStreamingBitrate: '140000000',
    });
  });

  it('reports a track as a direct stream with its own session id', async () => {
    const reporter = backend().music.reporter('t1');
    await reporter.start({ positionMs: 0, isPaused: false, volume: 80 });
    await reporter.stop({ positionMs: 90_500, isPaused: true });
    expect(requests.map((r) => `${r.method} ${r.path}`)).toEqual(['POST /Sessions/Playing', 'POST /Sessions/Playing/Stopped']);
  });

  it('reports the audio and subtitle streams the video player is on', async () => {
    const plan: PlaybackPlan = {
      method: 'direct-play', url: '', headers: {}, mediaElementUrl: '', startOffsetMs: 0, externalSubtitles: [],
      sessionId: 'ps1', transcodeReasons: [], version: { id: 'v1', video: [], audio: [], subtitles: [] },
    };
    const reporter = backend().playback.reporter(plan, 'm1');
    await reporter.progress({ positionMs: 1000, isPaused: false, audioStreamId: '2', subtitleStreamId: '4' });
    await reporter.progress({ positionMs: 2000, isPaused: false, audioStreamId: '1', subtitleStreamId: null });
    expect(requests.map((r) => r.body)).toMatchObject([
      { AudioStreamIndex: 2, SubtitleStreamIndex: 4 },
      { AudioStreamIndex: 1, SubtitleStreamIndex: -1 },
    ]);
  });

  it('builds a radio from the Instant Mix of an item', async () => {
    responses['/Items/t1/InstantMix'] = { body: { Items: [
      { Id: 'x1', Type: 'Audio', Name: 'One' }, { Id: 'x2', Type: 'Audio', Name: 'Two' }, { Id: 'al', Type: 'MusicAlbum', Name: 'Album' },
    ] } };
    const tracks = await backend().music.radio('t1', 100);
    expect(tracks.map((t) => [t.id, t.kind])).toEqual([['x1', 'track'], ['x2', 'track']]);
    expect(Object.fromEntries(requests[0].params)).toMatchObject({ userId: 'u1', limit: '100' });
  });

  it('lists the most played tracks of a library', async () => {
    responses['/Items'] = { body: { Items: [{ Id: 'x1', Type: 'Audio', Name: 'One', UserData: { PlayCount: 7, Played: true } }] } };
    const tracks = await backend().music.mostPlayed('lib1', 500);
    expect(tracks.map((t) => [t.id, t.user.playCount])).toEqual([['x1', 7]]);
    expect(Object.fromEntries(requests[0].params)).toMatchObject({
      parentId: 'lib1', recursive: 'true', filters: 'IsPlayed', sortBy: 'PlayCount', sortOrder: 'Descending', limit: '500',
    });
  });

  it('can build a radio', () => {
    expect(backend().capabilities.radio).toBe(true);
  });

  it('returns null lyrics on 404', async () => {
    responses['/Audio/t1/Lyrics'] = { status: 404 };
    expect(await backend().music.lyrics('t1')).toBeNull();
  });

  it('sends the device-bound authorization and builds image URLs', () => {
    expect(backend().authHeaders().Authorization).toContain('DeviceId="dev-1"');
    expect(backend().imageUrl('abc/Primary/t', { width: 100 })).toBe(`${SERVER}/Items/abc/Images/Primary?tag=t&quality=80&maxWidth=100`);
  });
});

describe('Jellyfin backend: live TV', () => {
  const channel = {
    Id: 'c1', Name: 'Une HD', Type: 'TvChannel', ChannelNumber: '1', ImageTags: { Primary: 'logo' },
    CurrentProgram: {
      Id: 'p1', Name: 'Le journal', StartDate: '2026-12-24T11:05:00.0000000Z', EndDate: '2026-12-24T11:35:00.0000000Z',
    },
  };
  const livePlan = (): PlaybackPlan => ({
    method: 'transcode', url: '', headers: {}, mediaElementUrl: '', startOffsetMs: 0, externalSubtitles: [],
    sessionId: 'ps1', liveStreamId: 'ls1', transcodeReasons: [], version: { id: 'v1', video: [], audio: [], subtitles: [] },
  });
  const now = { positionMs: 0, isPaused: false };
  const sent = () => requests.map((r) => `${r.method} ${r.path}`);

  it('lists the channels with the programme on air', async () => {
    responses['/LiveTv/Channels'] = { body: { Items: [channel, { Id: 'c2', Name: 'Deux', Type: 'TvChannel', CurrentProgram: { Id: 'p2', Name: 'Sans horaire' } }] } };
    const channels = await backend().live!.channels();
    expect(channels[0]).toMatchObject({
      id: 'c1', kind: 'channel', title: 'Une HD', number: '1', images: { poster: 'c1/Primary/logo' },
      program: { id: 'p1', title: 'Le journal', startAt: channel.CurrentProgram.StartDate, endAt: channel.CurrentProgram.EndDate },
    });
    expect(channels[1].program).toBeUndefined();
    expect(Object.fromEntries(requests[0].params)).toMatchObject({ userId: 'u1', addCurrentProgram: 'true' });
  });

  it('reads the guide, without the programmes that have no channel or no time', async () => {
    const program = { Id: 'p1', Name: 'Le journal', ChannelId: 'c1', Overview: 'Résumé', StartDate: '2026-12-24T11:05:00Z', EndDate: '2026-12-24T11:35:00Z' };
    responses['/LiveTv/Programs'] = { body: { Items: [program, { ...program, ChannelId: undefined }, { ...program, EndDate: undefined }] } };
    const guide = await backend().live!.guide(new Date('2026-12-24T11:00:00Z'), new Date('2026-12-25T11:00:00Z'));
    expect(guide).toEqual([{ id: 'p1', title: 'Le journal', channelId: 'c1', summary: 'Résumé', startAt: program.StartDate, endAt: program.EndDate }]);
    expect(Object.fromEntries(requests[0].params)).toMatchObject({
      userId: 'u1', minEndDate: '2026-12-24T11:00:00.000Z', maxStartDate: '2026-12-25T11:00:00.000Z', fields: 'Overview',
    });
  });

  it('closes the live stream once, whichever of stop and release comes first', async () => {
    // Jellyfin counts one viewer less per close: a second one could cut somebody else off.
    const stopped = backend().playback.reporter(livePlan(), 'c1');
    await stopped.start(now);
    await Promise.all([stopped.stop(now), stopped.release()]);
    await Promise.all([stopped.stop(now), stopped.release()]);
    expect(requests.filter((r) => r.path === '/LiveStreams/Close')).toEqual([]);
    const stops = requests.filter((r) => r.path.endsWith('/Stopped'));
    expect(stops.map((r) => (r.body as { LiveStreamId?: string }).LiveStreamId)).toEqual(['ls1', undefined]);

    requests = [];
    const released = backend().playback.reporter(livePlan(), 'c1');
    await released.release();
    await released.release();
    expect(sent().filter((r) => r === 'POST /LiveStreams/Close')).toHaveLength(1);
    expect(requests.find((r) => r.path === '/LiveStreams/Close')?.params.get('liveStreamId')).toBe('ls1');
  });

  it('names the live stream in the start and progress reports, so the server closes it if Vela dies', async () => {
    const reporter = backend().playback.reporter(livePlan(), 'c1');
    await reporter.start(now);
    await reporter.progress(now);
    expect(requests.map((r) => (r.body as { LiveStreamId?: string }).LiveStreamId)).toEqual(['ls1', 'ls1']);
  });

  it('frees the tuner before a restart: release waits for the stop report under way', async () => {
    const reporter = backend().playback.reporter(livePlan(), 'c1');
    await reporter.start(now);
    let answer!: () => void;
    const real = globalThis.fetch;
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).includes('/Stopped')) await new Promise<void>((resolve) => { answer = resolve; });
      return real(url, init);
    }));
    const order: string[] = [];
    const stopping = reporter.stop(now).then(() => order.push('stopped'));
    const releasing = reporter.release().then(() => order.push('released'));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(order).toEqual([]);
    answer();
    await Promise.all([stopping, releasing]);
    expect(order).toEqual(['stopped', 'released']);
  });

  it('leaves the closing to release when the server never got the start', async () => {
    // Such a stop report is ignored by the server when somebody else watches the channel.
    const reporter = backend().playback.reporter(livePlan(), 'c1');
    await Promise.all([reporter.stop(now), reporter.release()]);
    expect((requests.find((r) => r.path.endsWith('/Stopped'))?.body as { LiveStreamId?: string }).LiveStreamId).toBeUndefined();
    expect(sent().filter((r) => r === 'POST /LiveStreams/Close')).toHaveLength(1);
  });

  it('does not wait for the end of the conversion: the tuner of a channel is free long before', async () => {
    const real = globalThis.fetch;
    vi.stubGlobal('fetch', vi.fn((url: string, init?: RequestInit) =>
      String(url).includes('/ActiveEncodings') ? new Promise(() => undefined) : real(url, init)));
    await backend().playback.reporter(livePlan(), 'c1').release();
    expect(sent()).toContain('POST /LiveStreams/Close');
  });

  it('closes the live stream even when stopping the transcode fails', async () => {
    responses['/Videos/ActiveEncodings'] = { status: 500 };
    await backend().playback.reporter(livePlan(), 'c1').release().catch(() => undefined);
    expect(sent()).toContain('POST /LiveStreams/Close');
  });
});

describe('Jellyfin backend: account preferences', () => {
  it('saves them for this user, under the name of Vela', async () => {
    await backend().preferences!.save({ subtitleSize: 1.5 });
    expect(requests[0]).toMatchObject({ method: 'POST', path: '/DisplayPreferences/vela', body: { CustomPrefs: { vela: '{"subtitleSize":1.5}' } } });
    expect(Object.fromEntries(requests[0].params)).toEqual({ userId: 'u1', client: 'vela' });
  });

  it.each([
    ['saved', { vela: '{"subtitleSize":1.5}', tvhome: null }, { subtitleSize: 1.5 }],
    ['never saved', { chromecastVersion: 'stable' }, null],
    ['unreadable', { vela: '{oops' }, null],
  ])('reads them back (%s)', async (_case, CustomPrefs, expected) => {
    responses['/DisplayPreferences/vela'] = { body: { CustomPrefs } };
    expect(await backend().preferences!.load()).toEqual(expected);
  });
});
