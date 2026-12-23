import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, it, expect } from 'vitest';

// The hero title sits above the back/cast/info buttons; an unclamped long title grows over them.
describe('ItemDetailsPage hero', () => {
  it('clamps the title to two lines', () => {
    const src = readFileSync(resolve(__dirname, 'ItemDetailsPage.vue'), 'utf8');
    const h1 = src.match(/<h1[^>]*>/)?.[0] ?? '';
    expect(h1).toContain('line-clamp-2');
  });

  // The title block sits on the fade into the page background, which is light in the light theme.
  it('colors the title block with theme tokens, not fixed white', () => {
    const src = readFileSync(resolve(__dirname, 'ItemDetailsPage.vue'), 'utf8');
    const block = src.slice(src.indexOf('<DefineHeroTitle>'), src.indexOf('</DefineHeroTitle>'));
    expect(block).toContain('<h1');
    expect(block).not.toMatch(/text-white|bg-white\/|text-yellow-300/);
  });

  // Desktop: one source per block, laid out by DetailHero; the rails below fill the content width.
  it('lays the same blocks out in DetailHero on desktop, full width below', () => {
    const src = readFileSync(resolve(__dirname, 'ItemDetailsPage.vue'), 'utf8');
    const desktop = src.slice(src.indexOf('<DetailHero v-if="desktop"'), src.indexOf('</DetailHero>'));
    for (const block of ['<TopButtons />', '<HeroTitle />', '<HeroActions />', '<HeroDetails />']) expect(desktop).toContain(block);
    // The div right after the SECTIONS marker holds the rails.
    expect(src).toMatch(/SECTIONS[^\n]*\n\s*<div class="[^"]*xl:max-w-none xl:px-gutter-desktop[^"]*">/);
  });
});

// « Depuis le début »: next to « Reprendre », for a video with a resume position (all sizes).
describe('ItemDetailsPage play from the start', () => {
  it('shows the button only when there is something to resume, and plays from 0', () => {
    const src = readFileSync(resolve(__dirname, 'ItemDetailsPage.vue'), 'utf8');
    const button = src.match(/<button v-if="canPlayFromStart"[^>]*>[\s\S]*?<\/button>/)?.[0] ?? '';
    expect(button).toContain('@click="playMedia(true)"');
    expect(button).toContain("t('detail.fromStart')");
    expect(src).toMatch(/const canPlayFromStart = computed\(\(\) =>[^\n]*fromStartAvailable\(/);
  });
});

// Desktop: episodes inline. Series → season tabs + grid; season page → the same grid. Phones keep the rail/list.
describe('ItemDetailsPage episodes on desktop', () => {
  const src = readFileSync(resolve(__dirname, 'ItemDetailsPage.vue'), 'utf8');

  it('series: season tabs, a download link for the open season and the episode grid', () => {
    const block = src.slice(src.indexOf('<!-- Series episodes (desktop)'), src.indexOf('<!-- Seasons -->'));
    expect(block).toContain('v-if="desktop && item.kind === \'series\' && seasons.length"');
    expect(block).toMatch(/<Toggle v-for="season in seasons"[^>]*:model-value="season.id === seasonTabs.openId.value"/);
    // The download link names and queues the season on screen, not the tab still loading.
    expect(block).toMatch(/<button v-if="shownSeason && seasonLeftToDownload && !isTv"[^>]*@click="openBulkDialog\('season'\)"/);
    // Loading, then an empty season says so instead of an empty grid.
    expect(block).toMatch(/v-if="seasonTabs.loading.value"[\s\S]*v-else-if="!tabEpisodes.length"[\s\S]*t\('detail.noEpisodes'\)[\s\S]*<EpisodeGrid v-else :episodes="tabEpisodes"/);
  });

  it('phones keep the seasons rail and the episode list; the season page uses the grid on desktop', () => {
    expect(src).toContain('<Section v-if="!desktop && item.kind === \'series\' && seasons.length"');
    expect(src).toMatch(/<EpisodeGrid v-if="desktop" :episodes="episodes"/);
  });
});

// Albums: a songs table on desktop (phones keep the list), and « Autres albums de <artiste> » on every size.
describe('ItemDetailsPage album', () => {
  const src = readFileSync(resolve(__dirname, 'ItemDetailsPage.vue'), 'utf8');

  it('desktop tracks are a SongTable: album mode for albums, unsorted for playlists', () => {
    expect(src).toMatch(/<SongTable v-if="desktop" :songs="audioTracks"[^>]*:album="item.kind === 'album'"[^>]*:sortable="false"/);
    expect(src).toMatch(/@favorite="toggleSongFavorite"/);
  });

  it('shows the artist\'s other albums in a square rail, on every size', () => {
    const block = src.slice(src.indexOf('<!-- More from the artist'), src.indexOf('<!-- Cast -->'));
    expect(block).toContain('<Section v-if="moreFromArtist.length"');
    expect(block).toContain("t('detail.moreFrom', { artist: moreFromArtistName })");
    expect(block).toContain('<MediaRail shape="square"');
    // Online only (forced offline mode included): an offline album page asks the server nothing.
    expect(src).toMatch(/const artist = moreFromArtistSource\(album\);\s*if \(!artist \|\| !offlineStore.isFullyOnline\) return;/);
  });
});

// Desktop rails: cast as round photos (10 per row), similar titles shaped like the home poster rails.
describe('ItemDetailsPage cast and similar rails', () => {
  const src = readFileSync(resolve(__dirname, 'ItemDetailsPage.vue'), 'utf8');

  it('cast: a person rail with round photos on desktop', () => {
    const block = src.slice(src.indexOf('<!-- Cast -->'), src.indexOf('<!-- Artist albums -->'));
    expect(block).toContain('<MediaRail shape="person" role="list">');
    expect(block).toMatch(/xl:aspect-square[^"]*xl:rounded-full/);
    expect(block).toMatch(/data-art class="[^"]*xl:rounded-full/);
    // A 2:3 portrait cropped to a circle from its top puts a mid-height face low: frame it at 30 % instead.
    expect(block).toMatch(/kind="person"\s+class="[^"]*xl:object-\[50%_30%\]/);
  });

  it('similar: a poster rail with home-sized posters on desktop', () => {
    const block = src.slice(src.indexOf('<!-- Similar Items -->'), src.indexOf('</template>\n\n<script'));
    expect(block).toContain('<MediaRail shape="poster" role="list">');
    expect(block).toContain('railSizes.poster');
  });
});

// Rail cards open with Enter (keyboard on desktop) and centre the rail arrows on their art.
describe('ItemDetailsPage rail cards', () => {
  const src = readFileSync(resolve(__dirname, 'ItemDetailsPage.vue'), 'utf8');
  const block = (start: string, end: string) => src.slice(src.indexOf(start), src.indexOf(end, src.indexOf(start)));

  it.each([
    ['cast', '<!-- Cast -->', '</Section>', 'navigateToPerson(p.personId)'],
    ['similar', '<!-- Similar Items -->', '</Section>', 'goToItem(sim.id)'],
  ])('%s: focusable, Enter opens, data-art on the image', (_name, start, end, open) => {
    const card = block(start, end);
    expect(card).toContain('tabindex="0"');
    expect(card).toContain(`@keydown.enter.self="${open}"`);
    expect(card).toContain('data-art');
  });

  it('similar titles: tooltip, hover colour, no empty year line', () => {
    const card = block('<!-- Similar Items -->', '</Section>');
    expect(card).toContain(':title="sim.title"');
    expect(card).toContain('xl:group-hover:text-accent-purple-light');
    expect(card).toMatch(/<div v-if="sim.year"/);
  });
});

// Lot 4 cross-task fixes: offline series tabs, stale watched marks, the season download link, specials offline.
describe('ItemDetailsPage series tabs offline and after changes', () => {
  const src = readFileSync(resolve(__dirname, 'ItemDetailsPage.vue'), 'utf8');

  it('looks up cached artwork for the episodes of each opened tab', () => {
    expect(src).toMatch(/watch\(tabEpisodes, \(eps\) => void addCachedArtwork\(eps\.map\(\(ep\) => ep\.id\)\)\)/);
  });

  it('refreshes the open tab and the next-up episode after a watched change on a series page', () => {
    expect(src).toMatch(/async function refreshSeriesProgress\(\)[\s\S]*?seasonTabs\.refresh\(\)[\s\S]*?nextEpisode\(/);
    expect(src.match(/await refreshSeriesProgress\(\)/g)?.length).toBe(2); // hero and episode toggles
  });

  it('offers « Télécharger la saison » only online and while something is left to download', () => {
    expect(src).toMatch(/<button v-if="shownSeason && seasonLeftToDownload && !isTv" /);
    expect(src).toMatch(/const seasonLeftToDownload = computed\(\(\) => offlineStore\.isFullyOnline\s*&& tabEpisodes\.value\.some\(\(ep\) => !offlineStore\.isItemDownloaded\(ep\.id\)\)\)/);
  });

  it('names season 0 « Spéciaux » offline', () => {
    expect(src).toMatch(/seasonNumber === 0 \? t\('detail\.specials'\)/);
  });
});
