import { expect, type Page } from '@playwright/test';

/** The project's touch target (`size-11`, `min-h-11`), minus a pixel of rounding. */
const TOUCH = 43;

/**
 * What is wrong with the layout of the screen, in plain words. Each control is
 * scrolled to the middle of the screen, then hit-tested like a finger would:
 * a button under the nav bar, off the screen or too small is reported.
 * An open dialog or menu is checked alone.
 */
export function layoutProblems(page: Page, touch: boolean): Promise<string[]> {
  // The device's width, not `innerWidth`: a phone stretches it to fit what overflows.
  return page.evaluate(({ TOUCH, touch, screenWidth }) => {
    const CONTROLS = 'button, a[href], input, select, textarea, [role="button"], [role="switch"], [role="tab"], [role^="menuitem"], [tabindex="0"], .cursor-pointer';
    const problems = new Set<string>();
    const layers = [...document.querySelectorAll<HTMLElement>('[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]')]
      .filter((el) => el.checkVisibility());
    const root = layers.pop() ?? document.body;

    const nameOf = (el: Element) => {
      const text = el.getAttribute('aria-label') || el.textContent?.trim().replace(/\s+/g, ' ') || el.getAttribute('title') || el.id || el.className;
      return `<${el.tagName.toLowerCase()}> "${String(text).slice(0, 60)}"`;
    };
    const laidOut = (el: HTMLElement) => {
      const { width, height } = el.getBoundingClientRect();
      return width > 1 && height > 1 && !el.closest('[inert], [aria-hidden="true"]') && el.checkVisibility({ visibilityProperty: true });
    };
    const shown = (el: HTMLElement) => laidOut(el) && el.checkVisibility({ opacityProperty: true });
    /** Cut on purpose: inside something that scrolls sideways or hides what is too long. */
    const clipped = (el: Element) => {
      for (let up = el.parentElement; up && up !== document.body; up = up.parentElement) {
        if (getComputedStyle(up).overflowX !== 'visible' && up.getBoundingClientRect().right <= screenWidth + 1) return true;
      }
      return false;
    };

    if (document.documentElement.scrollWidth > screenWidth + 1) {
      problems.add(`the page scrolls sideways (${document.documentElement.scrollWidth} px wide for ${screenWidth})`);
    }
    for (const el of root.querySelectorAll<HTMLElement>('h1, h2, h3, h4, p, span, li, td, label')) {
      if (!el.textContent?.trim() || !shown(el) || clipped(el)) continue;
      const { left, right } = el.getBoundingClientRect();
      if (left < -1 || right > screenWidth + 1) problems.add(`${nameOf(el)} goes off the screen`);
    }

    // Before anything is scrolled: a button must be whole at first sight.
    // A row that runs to the edge of the screen may go on past it, like the posters do.
    for (const el of root.querySelectorAll<HTMLElement>('button, [role="tab"]')) {
      if (!shown(el)) continue;
      const { left, right } = el.getBoundingClientRect();
      for (let up = el.parentElement; up && up !== root; up = up.parentElement) {
        if (!/auto|scroll/.test(getComputedStyle(up).overflowX)) continue;
        const row = up.getBoundingClientRect();
        const cutBy = (edge: number) => edge > 1 && edge < screenWidth - 1 && left < edge - 1 && right > edge + 1;
        if (cutBy(row.left) || cutBy(row.right)) problems.add(`${nameOf(el)} is cut by the edge of its row`);
      }
    }

    for (const el of root.querySelectorAll<HTMLElement>(CONTROLS)) {
      if (!laidOut(el) || el.matches(':disabled')) continue;
      const visible = shown(el);
      el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
      const box = el.getBoundingClientRect();
      if (box.left < -1 || box.right > screenWidth + 1) {
        problems.add(`${nameOf(el)} goes off the screen`);
        continue;
      }
      // A text field is as big as the box drawn around it.
      // Cards show titles of any length; the words of a button are ours, and must fit.
      if (el.matches('button, [role="tab"], nav a') && [el, ...el.querySelectorAll<HTMLElement>('*')].some((part) =>
        shown(part) && getComputedStyle(part).textOverflow === 'ellipsis' && part.scrollWidth > part.clientWidth + 1)) {
        problems.add(`${nameOf(el)} has its text cut`);
      }
      const label = el.closest('label') ?? (el.matches('input') ? el.parentElement : null);
      const x = box.left + box.width / 2;
      // Taller than the screen: its middle can sit under a bar while the rest is within reach.
      const y = Math.min(Math.max(box.top + box.height / 2, 0), innerHeight - 1);
      const hits = (px: number, py: number) => {
        const hit = document.elementFromPoint(px, py);
        return hit !== null && (el.contains(hit) || (label?.contains(hit) ?? false));
      };
      if (!visible) {
        // Shown on hover only: a finger would press it without ever seeing it.
        if (touch && hits(x, y)) problems.add(`${nameOf(el)} is invisible but reacts to a tap`);
        continue;
      }
      if (!hits(x, y)) {
        const over = document.elementFromPoint(x, y);
        // A control inside a bigger one (play button on a poster) is checked on its own.
        if (!over || !over.closest(CONTROLS) || !el.parentElement?.contains(over)) {
          problems.add(`${nameOf(el)} is covered by ${over ? nameOf(over) : 'nothing (out of view)'}`);
        }
        continue;
      }
      // Sliders, drag strips and whole cards are not aimed at like a button.
      if (!touch || el.matches('[role="slider"], [role="group"].touch-none *, div, li, p')) continue;
      const reach = (dx: number, dy: number) => {
        let n = 0;
        while (n < TOUCH && hits(x + dx * (n + 1), y + dy * (n + 1))) n += 1;
        return n;
      };
      const width = reach(-1, 0) + reach(1, 0) + 1;
      const height = reach(0, -1) + reach(0, 1) + 1;
      if (width < TOUCH || height < TOUCH) problems.add(`${nameOf(el)} is too small for a finger (${width} x ${height} px)`);
    }
    return [...problems];
  }, { TOUCH, touch, screenWidth: page.viewportSize()!.width });
}

/** Retried: images and lists that are still loading move things around. */
export async function expectTidy(page: Page, { touch = true } = {}): Promise<void> {
  await expect(async () => {
    expect(await layoutProblems(page, touch), `layout of ${page.url()}`).toEqual([]);
  }).toPass({ timeout: 5000, intervals: [250, 500, 1000] });
}
