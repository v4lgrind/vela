import { expect, it } from 'vitest';

import { isSignInRoot } from './tvSignIn';

it.each([
  [{}, true], [{ switch: 'launch' }, true], [{ step: 'address' }, false], [{ switch: 'launch', step: 'servers' }, false],
  [{ switch: 'server' }, false], [{ switch: 'profile' }, false],
])('Back quits Vela from the sign-in page %j: %s', (query, expected) => {
  expect(isSignInRoot({ name: 'login', query })).toBe(expected);
  expect(isSignInRoot({ name: 'settings', query })).toBe(false);
});
