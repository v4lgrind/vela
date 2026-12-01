// Tests de .maestro/scripts/waitPlaying.js hors émulateur : le script est
// exécuté dans un contexte vm avec http / json / output simulés et une
// horloge factice. Lancer : node --test scripts/e2e/test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../../../.maestro/scripts/waitPlaying.js', import.meta.url), 'utf8');

/** sessionsAt(t) : liste des sessions Jellyfin renvoyées au temps t (ms). */
function run({ sessionsAt, env = {} }) {
  let now = 0;
  const FakeDate = { now: () => (now += 50) };
  const output = {};
  const context = {
    Date: FakeDate,
    JSON,
    Number,
    console: { log() {} },
    output,
    json: (body) => JSON.parse(body),
    http: { get: () => ({ body: JSON.stringify(sessionsAt(now)) }) },
    JF_URL: 'http://jf',
    JF_TOKEN: 't',
    EXPECT_ITEM: 'E2E Movie',
    TIMEOUT_S: '30',
    ...env,
  };
  vm.runInNewContext(source, context);
  return output;
}

const session = (id, positionS, extra = {}) => ({
  Id: id,
  Client: 'Vela',
  NowPlayingItem: { Name: 'E2E Movie' },
  PlayState: { PositionTicks: positionS * 10000000, IsPaused: false },
  LastActivityDate: extra.last ?? '2026-11-30T10:00:00Z',
  ...extra,
});

test('playing when the position advances in one session', () => {
  const out = run({ sessionsAt: (t) => [session('new', 2 + t / 1000)] });
  assert.equal(out.playing, true);
});

test('a stale session left by an earlier flow does not set the baseline', () => {
  // Session précédente (app tuée sans arrêt) : figée à 30 s, listée en premier.
  // Nouvelle session : démarre à 3 s et avance.
  const out = run({
    sessionsAt: (t) => [
      session('stale', 30, { last: '2026-11-30T09:59:00Z' }),
      ...(t > 2000 ? [session('new', 3 + (t - 2000) / 1000, { last: '2026-11-30T10:00:00Z' })] : []),
    ],
  });
  assert.equal(out.playing, true);
  assert.ok(out.firstTicks < 100000000, `firstTicks from the new session, got ${out.firstTicks}`);
});

test('not playing when only a frozen session matches', () => {
  const out = run({ sessionsAt: () => [session('stale', 30)] });
  assert.equal(out.playing, false);
});
