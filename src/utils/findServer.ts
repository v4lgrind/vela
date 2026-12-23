/**
 * Time left to a better address once one has answered. Longer for a public name: on the internet, a slow https
 * must not lose to http, which sends the password in clear.
 */
const BETTER_ADDRESS_MS = 1000;
const BETTER_PUBLIC_ADDRESS_MS = 5000;
const isLocal = (host: string) => /^[\d.]+$|^\[/.test(host) || !host.includes('.') || /\.(local|lan|home|internal)$/.test(host);

/** The addresses to try for what was typed, best first: with a remote nobody types « http:// » nor the port. */
export function serverCandidates(typed: string): string[] {
  const text = typed.trim();
  const isComplete = /^https?:\/\//i.test(text);
  const read = (url: string) => {
    try {
      const { protocol, host, pathname } = new URL(url);
      return `${protocol}//${host}${pathname}`.replace(/\/+$/, '');
    } catch {
      return null;
    }
  };
  if (!text || /\s/.test(text) || (!isComplete && text.includes('://'))) return [];
  if (isComplete) return [read(text)].filter((url) => url !== null);
  const [host, ...path] = text.split('/');
  const addresses = /:\d+$/.test(host) ? [`https://${host}`, `http://${host}`] : [`https://${host}`, `http://${host}:8096`, `http://${host}`];
  return addresses.map((address) => read([address, ...path].join('/'))).filter((url) => url !== null);
}

/** Asks every address at once and keeps the best one that answers; null if none does. */
export async function findServer<T>(typed: string, probe: (url: string) => Promise<T>): Promise<{ address: string; info: T } | null> {
  const candidates = serverCandidates(typed);
  const answers = new Map<string, T>();
  const attempts = candidates.map(async (url) => { answers.set(url, await probe(url)); });
  // The first that answers, or all of them having failed.
  await new Promise<void>((resolve) => {
    attempts.forEach((attempt) => { attempt.then(resolve, () => undefined); });
    void Promise.all(attempts.map((attempt) => attempt.catch(() => undefined))).then(() => resolve());
  });
  if (!answers.size) return null;
  if (!answers.has(candidates[0])) {
    const patience = isLocal(new URL(candidates[0]).hostname) ? BETTER_ADDRESS_MS : BETTER_PUBLIC_ADDRESS_MS;
    await Promise.race([attempts[0].catch(() => undefined), new Promise((resolve) => { setTimeout(resolve, patience); })]);
  }
  const address = candidates.find((url) => answers.has(url))!;
  return { address, info: answers.get(address)! };
}
