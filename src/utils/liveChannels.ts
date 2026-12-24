import type { Channel, MediaBackend } from '@/domain';

/** The channels page fills it, so that the player knows the neighbours of a channel at once. */
const lists = new WeakMap<MediaBackend, Channel[]>();

export function rememberChannels(backend: MediaBackend, channels: Channel[]): void {
  lists.set(backend, channels);
}

export const knownChannels = (backend: MediaBackend | null | undefined): Channel[] => (backend && lists.get(backend)) || [];
