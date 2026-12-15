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
    const sections = src.slice(src.indexOf('SECTIONS'), src.indexOf('SECTIONS') + 200);
    expect(sections).toContain('xl:max-w-none xl:px-gutter-desktop');
  });
});
