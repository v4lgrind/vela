/** Choices of the settings pages; labels are i18n keys, except resolutions. */
export const LANGUAGES = [
  { code: '',    label: 'settings.lang.none' },
  { code: 'eng', label: 'settings.lang.eng' },
  { code: 'fra', label: 'settings.lang.fra' },
  { code: 'spa', label: 'settings.lang.spa' },
  { code: 'deu', label: 'settings.lang.deu' },
  { code: 'ita', label: 'settings.lang.ita' },
  { code: 'jpn', label: 'settings.lang.jpn' },
  { code: 'kor', label: 'settings.lang.kor' },
  { code: 'por', label: 'settings.lang.por' },
  { code: 'rus', label: 'settings.lang.rus' },
  { code: 'zho', label: 'settings.lang.zho' },
  { code: 'ara', label: 'settings.lang.ara' },
];

export const SUBTITLE_LANGUAGES = [
  { code: '',    label: 'settings.lang.off' },
  ...LANGUAGES.slice(1),
];

export const SUBTITLE_SIZES = [
  { value: 0.75, label: 'settings.size.small' },
  { value: 1.0,  label: 'settings.size.normal' },
  { value: 1.25, label: 'settings.size.large' },
  { value: 1.5,  label: 'settings.size.xl' },
  { value: 2.0,  label: 'settings.size.huge' },
];

export const QUALITY_PRESETS = [
  { bitrate: 0,          label: 'settings.themeAuto' },
  { bitrate: 80_000_000, label: '4K' },
  { bitrate: 20_000_000, label: '1080p' },
  { bitrate:  8_000_000, label: '720p' },
  { bitrate:  3_000_000, label: '480p' },
  { bitrate:  1_500_000, label: '360p' },
];

// Above the limit (e.g. FLAC on a 320 kbps cap) the server transcodes to MP3.
export const MUSIC_QUALITY_PRESETS = [
  { bitrate: 0,       label: 'settings.original' },
  { bitrate: 320_000, label: '320 kbps' },
  { bitrate: 192_000, label: '192 kbps' },
  { bitrate: 128_000, label: '128 kbps' },
];
