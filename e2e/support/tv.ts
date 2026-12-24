import type { Page } from '@playwright/test';

import { expect, type TestUser } from './fixtures';
import { jellyfinEnv } from './jellyfin';

/** The remote's buttons. In a browser, Escape stands for Back (App.vue). */
const KEYS = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', ok: 'Enter', back: 'Escape' } as const;
export type Button = keyof typeof KEYS;

/** What a viewer would complain about: nothing selected, selected off screen, hidden, or not highlighted. */
function focusProblem(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return 'nothing has the focus';
    const name = `"${(el.getAttribute('aria-label') || el.textContent || el.id).trim().slice(0, 60)}"`;
    const box = el.getBoundingClientRect();
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    if (box.left < -1 || box.right > innerWidth + 1 || y < 0 || y > innerHeight) return `${name} has the focus off the screen`;
    const field = el.closest('[data-tv-field]');
    const hit = document.elementFromPoint(x, y);
    if (!hit || !(el.contains(hit) || field?.contains(hit))) return `${name} has the focus behind something else`;

    const probe = document.body.appendChild(document.createElement('i'));
    probe.style.color = 'var(--color-text-heading)';
    const highlight = getComputedStyle(probe).color;
    probe.remove();
    const highlighted = [el, ...el.querySelectorAll('*'), ...(field ? [field] : [])].some((part) => {
      const style = getComputedStyle(part);
      return style.backgroundColor === highlight || (style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 3);
    });
    return highlighted ? null : `${name} has the focus but does not show it`;
  });
}

export async function expectFocusVisible(page: Page): Promise<void> {
  await expect.poll(() => focusProblem(page), { message: 'focus on the television', timeout: 5000 }).toBeNull();
}

/** Presses the remote, and checks after each press that the viewer still sees where they are. */
export async function press(page: Page, ...buttons: Button[]): Promise<void> {
  for (const button of buttons) {
    await page.keyboard.press(KEYS[button]);
    await expectFocusVisible(page);
  }
}

/** OK held down: a television repeats the key without ever releasing it. */
export async function holdOk(page: Page): Promise<void> {
  await page.keyboard.down('Enter');
  await page.waitForTimeout(500);
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
}

/** Focused element, by its text or label. */
export async function expectFocusOn(page: Page, name: string | RegExp): Promise<void> {
  const label = () => page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    return el === document.body ? '' : (el?.getAttribute('aria-label') || el?.textContent || '').trim().replace(/\s+/g, ' ');
  });
  if (typeof name === 'string') await expect.poll(label, { timeout: 10_000 }).toContain(name);
  else await expect.poll(label, { timeout: 10_000 }).toMatch(name);
  await expectFocusVisible(page);
}

/** From the first page to the address typed: ends on the code. */
export async function typeServer(page: Page, address = jellyfinEnv().url): Promise<void> {
  await expect(page.locator('[data-focus-key="address"]')).toBeFocused();
  await press(page, 'ok');
  await expect(page.locator('#serverUrl')).toBeFocused();
  await page.keyboard.type(address);
  await page.keyboard.press('Enter');
}

/** Signs in with the remote only, whatever the language. */
export async function signInTv(page: Page, user: TestUser): Promise<void> {
  await page.goto('/?tv=1');
  await typeServer(page);
  await expect(page.getByLabel(/^\d{6}$/)).toBeVisible();
  await usePassword(page, user.name, user.password);
  await expect(page).toHaveURL(/#\/libraries$/);
  await expectFocusOn(page, /./);
}

export async function usePassword(page: Page, name: string, password: string): Promise<void> {
  await expect(page.locator('[data-tv-row] button').first()).toBeFocused();
  await press(page, 'ok');
  await expect(page.locator('input').first()).toBeFocused();
  await page.keyboard.type(name);
  await page.keyboard.press('Enter');
  await expect(page.locator('input[type="password"]')).toBeFocused();
  await page.keyboard.type(password);
  await page.keyboard.press('Enter');
}

/**
 * Elements of the page no arrow leads to. From each element reached so far,
 * tries the four arrows; the side menu, which every row leads to, is left out.
 */
export async function unreachable(page: Page): Promise<string[]> {
  return page.evaluate(async () => {
    const FOCUSABLE = '[tabindex="0"]:not([disabled]), button:not([disabled]), a[href], input:not([disabled]), select:not([disabled])';
    const all = () => [...document.querySelectorAll<HTMLElement>(FOCUSABLE)]
      .filter((el) => !el.closest('[data-tv-menu], [hidden], [inert], [aria-hidden="true"]') && el.checkVisibility());
    const settle = () => new Promise((resolve) => { requestAnimationFrame(() => setTimeout(resolve)); });
    const start = document.activeElement as HTMLElement;
    const seen = new Set<HTMLElement>([start]);
    for (const from of seen) {
      for (const key of ['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft']) {
        if (!from.isConnected) break;
        from.focus();
        for (const type of ['keydown', 'keyup']) (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent(type, { key, bubbles: true, cancelable: true }));
        await settle();
        const to = document.activeElement as HTMLElement;
        if (to !== document.body && !to.closest('[data-tv-menu]')) seen.add(to);
        if (all().every((el) => seen.has(el))) return [];
      }
    }
    // A box around buttons that were reached is not something to select.
    const isBox = (el: HTMLElement) => [...seen].some((inner) => el.contains(inner));
    return all().filter((el) => !isBox(el)).map((el) => (el.getAttribute('aria-label') || el.textContent || el.id).trim().slice(0, 60));
  });
}
