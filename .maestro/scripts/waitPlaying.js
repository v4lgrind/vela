// Attend que Jellyfin voie EXPECT_ITEM en lecture ET que sa position avance
// d'au moins 2 s pendant ce scénario (le lecteur natif rapporte toutes les ~5 s).
// Env : JF_URL, JF_TOKEN, EXPECT_ITEM, TIMEOUT_S (défaut 45),
//       MIN_S (optionnel : attendre aussi que la position atteigne MIN_S secondes).
// Écrit output.playing (bool), output.session et output.firstTicks (1re position vue).
function state() {
  const res = http.get(JF_URL + '/Sessions?ActiveWithinSeconds=120', {
    headers: { Authorization: 'MediaBrowser Token="' + JF_TOKEN + '"' },
  });
  const s = json(res.body).find(function (x) {
    return x.Client !== 'vela-e2e' && x.NowPlayingItem && x.NowPlayingItem.Name === EXPECT_ITEM;
  });
  if (!s) return { found: false, positionTicks: 0, isPaused: true, audioIndex: -1, subtitleIndex: -1 };
  const p = s.PlayState || {};
  return {
    found: true,
    positionTicks: p.PositionTicks || 0,
    isPaused: !!p.IsPaused,
    audioIndex: p.AudioStreamIndex === undefined || p.AudioStreamIndex === null ? -1 : p.AudioStreamIndex,
    subtitleIndex: p.SubtitleStreamIndex === undefined || p.SubtitleStreamIndex === null ? -1 : p.SubtitleStreamIndex,
  };
}
function pause(ms) { const end = Date.now() + ms; while (Date.now() < end) { /* attente active */ } }

const timeoutS = typeof TIMEOUT_S === 'undefined' ? 45 : Number(TIMEOUT_S);
const minTicks = typeof MIN_S === 'undefined' ? 0 : Number(MIN_S) * 10000000;
const deadline = Date.now() + timeoutS * 1000;
let first = null;
let s = state();
output.playing = false;
while (Date.now() < deadline) {
  if (s.found && !s.isPaused) {
    if (first === null) first = s.positionTicks;
    else if (s.positionTicks >= first + 20000000 && s.positionTicks >= minTicks) { output.playing = true; break; }
  }
  pause(1000);
  s = state();
}
output.session = s;
output.firstTicks = first === null ? -1 : first;
console.log('waitPlaying ' + EXPECT_ITEM + ': ' + JSON.stringify(s) + ' first=' + first + ' playing=' + output.playing);
