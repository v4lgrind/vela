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

  // CSS is not laid out in jsdom: the rule itself is the contract. A step holds n whole photos of 120 px + 24 px gaps,
  // so its breakpoint is n × 120 + (n − 1) × 24 − 1 (10: 1416, 8: 1128, 6: 840, 5: 696).
  it('steps down so every photo is whole: 10, then 8, 6, 5 and 4', () => {
    const css = readFileSync(resolve(__dirname, 'MediaRail.vue'), 'utf8');
    expect(css).toMatch(/\.rail-fluid\[data-shape='person'\] \{ --n: 10; --min: 120px; \}/);
    for (const [max, n] of [[1415, 8], [1127, 6], [839, 5], [695, 4]]) {
      expect(css).toContain(`@container (max-width: ${max}px) { .rail-fluid[data-shape='person'] .rail-row { --n: ${n}; } }`);
    }
    const whole = (n: number) => n * 120 + (n - 1) * 24;
    expect([whole(10), whole(8), whole(6), whole(5)]).toEqual([1416, 1128, 840, 696]);
  });
});
