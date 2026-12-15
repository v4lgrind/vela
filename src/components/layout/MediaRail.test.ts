import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

import { i18n } from '@/i18n';

import MediaRail from './MediaRail.vue';

describe('MediaRail person shape', () => {
  it('turns on the fluid desktop rail', () => {
    const rail = mount(MediaRail, { props: { shape: 'person' }, slots: { default: '<div>Zendaya</div>' }, global: { plugins: [i18n] } });
    const root = rail.get('[data-shape]');
    expect(root.classes()).toContain('rail-fluid');
    expect(root.attributes('data-shape')).toBe('person');
  });

  // CSS is not laid out in jsdom: the rule itself is the contract (10 round photos of 120 px+, 8 then 6 when narrower).
  it('fits 10 people of 120 px+, then 8 under 1404 px and 6 under 1020 px of content', () => {
    const css = readFileSync(resolve(__dirname, 'MediaRail.vue'), 'utf8');
    expect(css).toMatch(/\.rail-fluid\[data-shape='person'\] \{ --n: 10; --min: 120px; \}/);
    expect(css).toMatch(/@container \(max-width: 1403px\) \{ \.rail-fluid\[data-shape='person'\] \.rail-row \{ --n: 8; \} \}/);
    expect(css).toMatch(/@container \(max-width: 1019px\) \{ \.rail-fluid\[data-shape='person'\] \.rail-row \{ --n: 6; \} \}/);
  });
});
