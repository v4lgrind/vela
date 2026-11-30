// Attend que Jellyfin voie EXPECT_ITEM en lecture ET que sa position avance
// d'au moins 2 s pendant ce scénario (le lecteur natif rapporte toutes les ~5 s).
// Env : JF_URL, JF_TOKEN, EXPECT_ITEM, TIMEOUT_S (défaut 45),
//       MIN_S (optionnel : attendre aussi que la position atteigne MIN_S secondes).
// Écrit output.playing (bool), output.session et output.firstTicks (1re position vue).
// Session la plus récente qui lit EXPECT_ITEM : une session laissée par un
// scénario précédent (app tuée sans arrêt) peut encore apparaître un moment.
function state() {
  const res = http.get(JF_URL + '/Sessions?ActiveWithinSeconds=120', {
    headers: { Authorization: 'MediaBrowser Token="' + JF_TOKEN + '"' },
  });
  const matches = json(res.body).filter(function (x) {
    return x.Client !== 'vela-e2e' && x.NowPlayingItem && x.NowPlayingItem.Name === EXPECT_ITEM;
  });
  matches.sort(function (a, b) { return String(b.LastActivityDate).localeCompare(String(a.LastActivityDate)); });
  const s = matches[0];
  if (!s) return { found: false, id: null, positionTicks: 0, isPaused: true, audioIndex: -1, subtitleIndex: -1 };
  const p = s.PlayState || {};
  return {
    found: true,
    id: s.Id,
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
// Position de départ mémorisée par session : la progression se mesure dans
// une même session, jamais entre deux sessions.
const firsts = {};
let first = null;
let s = state();
output.playing = false;
while (Date.now() < deadline) {
  if (s.found && !s.isPaused) {
    if (!(s.id in firsts)) firsts[s.id] = s.positionTicks;
    first = firsts[s.id];
    if (s.positionTicks >= first + 20000000 && s.positionTicks >= minTicks) { output.playing = true; break; }
  }
  pause(1000);
  s = state();
}
output.session = s;
output.firstTicks = first === null ? -1 : first;
console.log('waitPlaying ' + EXPECT_ITEM + ': ' + JSON.stringify(s) + ' first=' + first + ' playing=' + output.playing);
