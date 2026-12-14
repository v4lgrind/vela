import { ref, type Ref } from 'vue';

export type PlayerPanel = 'none' | 'queue' | 'lyrics';

// One panel for the whole app: the player bar opens it, the shell and the panel read it.
const panel = ref<PlayerPanel>('none');

export function usePlayerPanel(): { panel: Ref<PlayerPanel>; toggle(p: Exclude<PlayerPanel, 'none'>): void; close(): void } {
  return {
    panel,
    toggle(p) { panel.value = panel.value === p ? 'none' : p; },
    close() { panel.value = 'none'; },
  };
}
