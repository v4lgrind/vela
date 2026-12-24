import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Channel, GuideProgram } from '@/domain';
import { i18n } from '@/i18n';

import LiveGuide from './LiveGuide.vue';

const push = vi.hoisted(() => vi.fn());
const guide = vi.hoisted(() => vi.fn());
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/composables/usePlatform', async (original) => ({ ...await original<object>(), usePlatform: () => ({ isTv: false }) }));
vi.mock('@/composables/useBackend', () => ({ useBackend: () => ({ value: { live: { guide } } }), useImageUrl: () => () => '' }));

const channels = ['1', '2'].map((id) => ({ id, kind: 'channel', number: id, title: `Chaîne ${id}`, images: {} }) as unknown as Channel);
const program = (id: string, channelId: string, from: string, to: string): GuideProgram =>
  ({ id, channelId, title: id, summary: `Résumé ${id}`, startAt: `2026-12-24T${from}:00Z`, endAt: `2026-12-24T${to}:00Z` });

async function open() {
  const wrapper = mount(LiveGuide, { props: { channels, isShown: true }, attachTo: document.body, global: { plugins: [i18n], stubs: { RouterLink: true } } });
  await flushPromises();
  return { wrapper, block: (title: string) => wrapper.findAll('button').find((button) => button.text().startsWith(title))! };
}
const px = (style: string | undefined, name: string) => Number(new RegExp(`${name}: ([\\d.]+)px`).exec(style ?? '')?.[1]);

enableAutoUnmount(afterEach);
beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-24T11:20:00Z'), toFake: ['Date', 'setInterval', 'clearInterval'] });
  push.mockReset();
  guide.mockReset().mockResolvedValue([
    program('Journal', '1', '10:50', '11:30'), program('Film', '1', '11:30', '13:00'), program('Plus tard', '2', '12:00', '12:30'),
    program('Autre chaîne', '9', '11:00', '12:00'),
  ]);
});
afterEach(() => { vi.useRealTimers(); });

describe('live guide', () => {
  it('places the programmes by their time, from the current half-hour', async () => {
    const { block } = await open();
    const [journal, film] = [block('Journal'), block('Film')].map((b) => b.attributes('style'));
    // On air since before the grid starts: cut to 30 minutes.
    expect(px(film, 'left') - px(journal, 'left')).toBeCloseTo(px(film, 'width') / 3, -1);
    expect(guide.mock.calls[0][1].toISOString()).toBe('2026-12-25T11:00:00.000Z');
    expect(document.body.textContent).not.toContain('Autre chaîne');
  });

  it('plays the channel of a programme on air, shows the summary of a later one', async () => {
    const { block } = await open();
    await block('Journal').trigger('click');
    expect(push).toHaveBeenCalledWith({ name: 'Player', params: { id: '1' } });
    push.mockClear();
    await block('Film').trigger('click');
    await flushPromises();
    expect(push).not.toHaveBeenCalled();
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('Résumé Film');
  });

  it('keeps a channel without a programme on air playable', async () => {
    const { wrapper } = await open();
    const gap = wrapper.findAll('li')[1].findAll('button')[0];
    expect(gap.text()).toContain(i18n.global.t('live.noProgram'));
    await gap.trigger('click');
    expect(push).toHaveBeenCalledWith({ name: 'Player', params: { id: '2' } });
  });

  it('asks again at the next half-hour, and keeps the guide when that fails', async () => {
    const { block } = await open();
    guide.mockRejectedValue(new Error('down'));
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(guide).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(6 * 60_000);
    expect(guide.mock.calls.length).toBeGreaterThan(1);
    expect(block('Film').exists()).toBe(true);
  });
});
