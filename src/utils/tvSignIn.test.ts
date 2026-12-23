import { expect, it } from 'vitest';

import { isSignInRoot } from './tvSignIn';

it.each([
  [{}, true], [{ switch: 'launch' }, true], [{ step: 'address' }, false], [{ switch: 'launch', step: 'servers' }, false],
  [{ switch: 'server' }, false], [{ switch: 'profile' }, false],
])('Back quits Vela from the sign-in page %j: %s', (query, expected) => {
  expect(isSignInRoot({ name: 'login', query }, true)).toBe(expected);
  // Settings are closed to someone who has just removed the account in use.
  expect(isSignInRoot({ name: 'login', query }, false)).toBe(!('step' in query));
  expect(isSignInRoot({ name: 'settings', query }, true)).toBe(false);
});
