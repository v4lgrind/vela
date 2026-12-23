<template>
  <div class="h-dvh bg-background text-text-body">
    <div data-tv-start class="h-full w-[540px] overflow-y-auto scroll-py-24 pb-12 pl-7 pr-2 pt-7 scrollbar-hide" @focusin="onFocus">
      <h1 class="text-[36px] font-bold leading-tight text-text-heading">{{ t('settings.title') }}</h1>
      <section v-for="section in sections" :key="section.title" class="mt-5">
        <h2 class="mb-2.5 text-[19px] font-semibold text-text-body">{{ t(section.title) }}</h2>
        <div class="flex flex-col gap-2">
          <TvLine v-for="line in section.lines" :key="line.key" :label="line.label" :value="line.value" :data-focus-key="line.key" @click="press(line)" />
        </div>
      </section>
    </div>
    <!-- About the line under the focus -->
    <aside v-if="focused" class="fixed right-12 top-28 w-[270px]" aria-live="polite">
      <h2 class="text-[22px] font-semibold leading-7 text-text-heading">{{ focused.label }}</h2>
      <p v-if="focused.help" class="mt-2 whitespace-pre-line text-lg leading-[1.45]">{{ focused.help }}</p>
      <div v-if="focused.key === 'subtitleSize'" class="mt-5 flex h-36 items-end justify-center overflow-hidden rounded-xl bg-gradient-to-br from-[#3b3b42] to-[#0b0b0e] p-3">
        <p class="subtitle text-center font-semibold leading-snug text-white" :style="{ fontSize: `${Math.round(16 * preferences.subtitleSize)}px` }">{{ t('tv.settings.subtitleSample') }}</p>
      </div>
    </aside>
    <TvChoices v-model:open="isChoosing" :title="chosen?.label ?? ''" :groups="[chosen?.choices ?? []]" @pick="pick" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';

import TvChoices from '@/components/tv/TvChoices.vue';
import TvLine from '@/components/tv/TvLine.vue';
import { useTvFocusRestore } from '@/composables/useTvFocusRestore';
import { AppLocale } from '@/plugins/AppLocalePlugin';
import { useAppUpdateStore } from '@/store/app-update-store';
import { usePreferencesStore } from '@/store/preferences-store';
import { useSessionStore } from '@/store/session-store';
import { logger } from '@/utils/logger';
import { LANGUAGES, QUALITY_PRESETS, SUBTITLE_LANGUAGES, SUBTITLE_SIZES } from '@/utils/settingsOptions';

interface Line {
  key: string;
  label: string;
  value?: string;
  help?: string;
  /** What OK does: open these choices, or `run`. */
  choices?: { value: string; label: string; selected: boolean }[];
  pick?: (value: string) => unknown;
  run?: () => unknown;
}

const { t, locale } = useI18n();
const router = useRouter();
const session = useSessionStore();
const preferences = usePreferencesStore();
const updates = useAppUpdateStore();
useTvFocusRestore(ref(true));

/** Empty: the language of the television. */
const appLanguage = ref('');
AppLocale.getChoice().then(({ locale }) => { appLanguage.value = locale.split('-')[0]; })
  .catch((error) => logger.warn('[Settings] Cannot read the app language:', error));
async function setAppLanguage(locale: string) {
  await AppLocale.setChoice({ locale });
  appLanguage.value = locale;
}

/** A line whose value is picked in a list. */
function choice(key: string, label: string, help: string | undefined, options: { value: string; label: string }[], current: string, set: (value: string) => unknown): Line {
  const choices = options.map((option) => ({ ...option, selected: option.value === current }));
  return { key, label, help, choices, value: choices.find(({ selected }) => selected)?.label, pick: set };
}
/** The options shared with the other settings page: only their words need a translation. */
const optionsOf = (list: { label: string }[], valueOf: (index: number) => string | number) =>
  list.map(({ label }, i) => ({ value: String(valueOf(i)), label: label.startsWith('settings.') ? t(label) : label }));

const accountLines = computed((): Line[] => {
  const { active } = session;
  if (!active) return [];
  return [
    {
      key: 'account', label: active.user.name, value: t('tv.settings.switchAccount'), help: t('tv.settings.accountHelp', { server: active.serverName }),
      run: () => router.push({ name: 'login', query: { switch: 'server' } }),
    },
    ...(active.accountKey ? [{
      key: 'profile', label: t('settings.switchProfile'), help: t('tv.settings.profileHelp'), run: () => router.push({ name: 'login', query: { switch: 'profile' } }),
    }] : []),
    { key: 'signOut', label: t('settings.signOut'), help: t('tv.settings.signOutHelp'), run: signOut },
  ];
});

/** The player's own panel has steps this list has not. */
const subtitleSizes = computed(() => {
  const sizes = optionsOf(SUBTITLE_SIZES, (i) => SUBTITLE_SIZES[i].value);
  const size = preferences.subtitleSize;
  if (SUBTITLE_SIZES.some(({ value }) => value === size)) return sizes;
  return [...sizes, { value: String(size), label: size.toLocaleString(locale.value, { style: 'percent' }) }].sort((a, b) => Number(a.value) - Number(b.value));
});

const languageLines = computed((): Line[] => [
  choice('appLanguage', t('tv.settings.appLanguage'), t('tv.settings.appLanguageHelp'), [
    { value: '', label: t('tv.settings.sameAsTv') }, { value: 'en', label: 'English' }, { value: 'fr', label: 'Français' },
  ], appLanguage.value, setAppLanguage),
  choice('audio', t('settings.audioLanguage'), t('tv.settings.audioHelp'), optionsOf(LANGUAGES, (i) => LANGUAGES[i].code),
    preferences.preferredAudioLanguage, (code) => { preferences.preferredAudioLanguage = code; }),
  choice('subtitles', t('settings.subtitleLanguage'), t('tv.settings.subtitleHelp'), optionsOf(SUBTITLE_LANGUAGES, (i) => SUBTITLE_LANGUAGES[i].code),
    preferences.preferredSubtitleLanguage, (code) => { preferences.preferredSubtitleLanguage = code; }),
  choice('subtitleSize', t('settings.subtitleSize'), undefined, subtitleSizes.value,
    String(preferences.subtitleSize), (size) => { preferences.subtitleSize = Number(size); }),
]);

const playbackLines = computed((): Line[] => [
  choice('resolution', t('settings.maxResolution'), t('tv.settings.resolutionHelp'), optionsOf(QUALITY_PRESETS, (i) => QUALITY_PRESETS[i].bitrate),
    String(preferences.preferredBitrate), (bitrate) => { preferences.preferredBitrate = Number(bitrate); }),
  {
    key: 'nextEpisode', label: t('settings.autoplayNextEpisode'), value: t(preferences.autoplayNextEpisode ? 'tv.settings.on' : 'tv.settings.off'),
    help: t('settings.autoplayNextEpisodeHint'), run: () => { preferences.autoplayNextEpisode = !preferences.autoplayNextEpisode; },
  },
]);

const updateValue = computed(() => {
  if (updates.status === 'checking') return t('update.checking');
  if (updates.status === 'upToDate') return t('update.upToDate');
  return updates.installedVersion;
});
const appLines = computed((): Line[] => [
  ...(updates.supported ? [{
    key: 'update', label: updates.update ? t('update.updateTo', { version: updates.update.version }) : t('update.check'), value: updateValue.value,
    help: [t('tv.settings.version', { version: updates.installedVersion }), updates.error ? t('update.errors.check_failed') : t('tv.settings.updateHelp')].join('\n'),
    run: update,
  }] : []),
  { key: 'logs', label: t('settings.debugLogs'), help: t('tv.settings.logsHelp'), run: () => router.push({ name: 'logs' }) },
]);

const sections = computed(() => [
  { title: 'settings.account', lines: accountLines.value },
  { title: 'settings.languages', lines: languageLines.value },
  { title: 'settings.playback', lines: playbackLines.value },
  { title: 'tv.settings.app', lines: appLines.value },
]);
const lineOf = (key: string | null) => sections.value.flatMap(({ lines }) => lines).find((line) => line.key === key);

const focusedKey = ref<string | null>(null);
const focused = computed(() => lineOf(focusedKey.value));
function onFocus(e: FocusEvent) {
  focusedKey.value = (e.target as HTMLElement).dataset.focusKey ?? null;
}

const chosenKey = ref<string | null>(null);
const chosen = computed(() => lineOf(chosenKey.value));
const isChoosing = ref(false);
function press(line: Line) {
  if (line.run) return line.run();
  chosenKey.value = line.key;
  isChoosing.value = true;
}
async function pick(value: string) {
  isChoosing.value = false;
  await chosen.value?.pick?.(value);
}

function signOut() {
  session.signOut();
  return router.push({ name: 'login' });
}

/** A version already found has its own window, which « Later » had closed. */
function update() {
  if (updates.update) updates.dismissedVersion = '';
  else return updates.checkForUpdate({ force: true });
}
</script>

<style scoped>
/* What the player draws: white, outlined in black. */
.subtitle {
  text-shadow: -1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000, 0 0 4px #000;
}
</style>
