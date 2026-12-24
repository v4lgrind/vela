import { isInMenu, isPopupOpen, menuEntry } from './tvFocus';

interface TvNavigation {
  isHome: boolean;
  canGoBack: boolean;
  /** The menu has opened the current page over the one it was opened on. */
  menuMoved: boolean;
  back(): void;
  goHome(): void;
  exit(): void;
}

/** Back on any device: closes the dialog or menu on top, like Escape. False when nothing is open. */
export function closePopup(): boolean {
  if (!isPopupOpen()) return false;
  (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  return true;
}

/** The remote's Back: close what is open, else the previous page; on the home page open the menu, then quit. */
export function tvBack({ isHome, canGoBack, menuMoved, back, goHome, exit }: TvNavigation): void {
  if (closePopup()) return;
  const focused = document.activeElement as HTMLElement | null;
  const inMenu = isInMenu(focused);
  if (!isHome || (inMenu && menuMoved)) {
    if (inMenu) focused?.blur();
    return canGoBack ? back() : goHome();
  }
  const entry = inMenu ? null : menuEntry();
  if (entry) entry.focus();
  else exit();
}
