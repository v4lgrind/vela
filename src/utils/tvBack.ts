import { isInMenu, isPopupOpen, menuEntry } from './tvFocus';

interface TvNavigation {
  isHome: boolean;
  canGoBack: boolean;
  back(): void;
  goHome(): void;
  exit(): void;
}

/** The remote's Back: close what is open, else the previous page; on the home page open the menu, then quit. */
export function tvBack({ isHome, canGoBack, back, goHome, exit }: TvNavigation): void {
  if (isPopupOpen()) {
    (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    return;
  }
  if (!isHome) return canGoBack ? back() : goHome();
  const entry = isInMenu(document.activeElement) ? null : menuEntry();
  if (entry) entry.focus();
  else exit();
}
