import { beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, ref } from 'vue';

import type { Channel, MediaBackend } from '@/domain';

const platform = vi.hoisted(() => ({ isTv: false }));
const replace = vi.hoisted(() => vi.fn());
vi.mock('@/composables/usePlatform', () => ({ usePlatform: () => platform }));
vi.mock('vue-router', () => ({ useRouter: () => ({ replace }) }));

import { rememberChannels } from '@/utils/liveChannels';

import { useChannelZapping } from './useChannelZapping';
import type { PlayerSession } from './usePlayerSession';

const channels = ['c1', 'c2', 'c3'].map((id) => ({ id, kind: 'channel', title: id.toUpperCase() }) as Channel);
const list = vi.fn(async () => channels);
let backend: MediaBackend;
let scope = effectScope();

function open(itemId: string) {
  const session = { backend, itemId, item: ref(null), mediaTitle: ref(''), isClosed: ref(false) } as unknown as PlayerSession;
  scope = effectScope();
  return { session, zapping: scope.run(() => useChannelZapping(session))! };
}

function press(key: string) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  document.body.dispatchEvent(event);
  return event.defaultPrevented;
}

const opened = () => replace.mock.calls.map(([to]) => to.params.id);

beforeEach(() => {
  scope.stop();
  vi.useFakeTimers({ now: Date.now() + 60_000 });
  vi.advanceTimersByTime(60_000);
  platform.isTv = false;
  replace.mockClear();
  list.mockClear();
  backend = { live: { channels: list } } as unknown as MediaBackend;
  rememberChannels(backend, channels);
});

describe('channel zapping', () => {
  it('follows the order of the channels page and goes round at both ends', () => {
    open('c3').zapping.zap(1);
    vi.advanceTimersByTime(300);
    scope.stop();
    open('c1').zapping.zap(-1);
    vi.advanceTimersByTime(300);
    scope.stop();
    open('c2').zapping.zap(1);
    expect(opened()).toEqual(['c1', 'c3', 'c3']);
  });

  it('names the channel before the server answers', () => {
    const { session } = open('c2');
    expect(session.item.value).toEqual(channels[1]);
    expect(session.mediaTitle.value).toContain('C2');
  });

  it('keeps the arrows for the television', () => {
    open('c1');
    expect(press('ArrowUp')).toBe(false);
    expect(press('PageUp')).toBe(true);
    scope.stop();
    vi.advanceTimersByTime(300);
    platform.isTv = true;
    open('c2');
    expect(press('ArrowDown')).toBe(true);
    expect(opened()).toEqual(['c2', 'c1']);
  });

  it('gets the arrows that the television navigation stops', () => {
    platform.isTv = true;
    const navigation = (e: Event) => e.stopPropagation();
    window.addEventListener('keydown', navigation, { capture: true });
    open('c1');
    press('ArrowUp');
    window.removeEventListener('keydown', navigation, { capture: true });
    expect(opened()).toEqual(['c2']);
  });

  it('slows a held key down', () => {
    open('c1');
    press('PageUp');
    vi.advanceTimersByTime(30);
    press('PageUp');
    expect(opened()).toEqual(['c2']);
  });

  it('leaves the keys alone when the video is not a channel', async () => {
    const { session, zapping } = open('film');
    session.item.value = { id: 'film', kind: 'movie', title: 'Film' } as never;
    await zapping.loadChannels();
    expect(press('PageUp')).toBe(false);
    expect(list).not.toHaveBeenCalled();
  });

  it('asks the server for the list when the channels page was not opened', async () => {
    backend = { live: { channels: list } } as unknown as MediaBackend;
    const { session, zapping } = open('c1');
    expect(zapping.canZap.value).toBe(false);
    session.item.value = channels[0];
    await zapping.loadChannels();
    expect(zapping.canZap.value).toBe(true);
  });

  it('opens at once a channel picked on its page, and only the last one of a series of zaps', async () => {
    await expect(open('c1').zapping.settle()).resolves.toBe(true);
    const first = open('c1');
    first.zapping.zap(1);
    const second = open('c2');
    const settled = second.zapping.settle();
    second.session.isClosed.value = true;
    await vi.advanceTimersByTimeAsync(500);
    await expect(settled).resolves.toBe(false);
  });
});
