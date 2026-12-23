import type { RouteLocationNormalizedLoaded } from 'vue-router';

import type { ServerConnection } from '@/domain';

/** Step of the television's sign-in page for an account its server refuses: a new code. */
export function signInAgainQuery(account: ServerConnection): Record<string, string> {
  return account.kind === 'plex' ? { step: 'plex' } : { step: 'code', server: account.baseUrl, name: account.serverName };
}

/** First sign-in page: nothing behind it, unless Settings opened it. Back quits Vela there. */
export function isSignInRoot({ name, query }: Pick<RouteLocationNormalizedLoaded, 'name' | 'query'>): boolean {
  return name === 'login' && !query.step && query.switch !== 'server' && query.switch !== 'profile';
}
