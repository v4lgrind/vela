// Space the app shell (nav bar or rail, mini player) takes around the routed page.
// --sab/--sal are the measured insets (MainActivity), env() is the web fallback.
const SAB = 'var(--sab, env(safe-area-inset-bottom, 0px))';
const SAL = 'var(--sal, env(safe-area-inset-left, 0px))';
const RAIL = `calc(72px + ${SAL})`;
// Floating bar: 66px tall, 4px offset, 8px gap. Mini player: 64px.
const BAR_CLEAR = '86px';
const MINI = '64px';

type Shell = { navVisible: boolean; wide: boolean; miniVisible: boolean };

/**
 * Space reserved around the routed page so content never sits under the shell.
 * marginLeft goes on a wrapper (an inline padding on the page root would override its gutter);
 * paddingBottom goes on the page root so h-dvh pages keep their height.
 */
export function contentStyle({ navVisible, wide, miniVisible }: Shell): Record<string, string> {
  if (navVisible && wide) {
    return { marginLeft: RAIL, paddingBottom: miniVisible ? `calc(72px + ${SAB})` : SAB };
  }
  if (navVisible) {
    return { paddingBottom: miniVisible ? `calc(${BAR_CLEAR} + ${MINI} + ${SAB})` : `calc(${BAR_CLEAR} + ${SAB})` };
  }
  return miniVisible ? { paddingBottom: '72px' } : {};
}

/** Position of the mini player; undefined = pinned to the bottom edge by the template (no nav). */
export function miniPlayerStyle({ navVisible, wide }: Omit<Shell, 'miniVisible'>): Record<string, string> | undefined {
  if (!navVisible) return undefined;
  return wide ? { left: RAIL, bottom: SAB } : { bottom: `calc(78px + ${SAB})` };
}

/** Television: the closed side menu. */
export const TV_MENU = 72;

// Desktop shell (>= 1280px): sidebar, full-width player bar, queue/lyrics panel.
export const SIDEBAR_WIDE = 240;
export const SIDEBAR_ICONS = 72;
export const PLAYER_BAR = 88;
export const SIDE_PANEL = 360;

type DesktopShell = { sidebarWide: boolean; panelOpen: boolean; playerVisible: boolean };

/** Margins of the routed page on desktop, so it never sits under the sidebar, panel or player bar. */
export function desktopContentStyle({ sidebarWide, panelOpen, playerVisible }: DesktopShell): Record<string, string> {
  return {
    marginLeft: `calc(${sidebarWide ? SIDEBAR_WIDE : SIDEBAR_ICONS}px + ${SAL})`,
    marginRight: panelOpen ? `${SIDE_PANEL}px` : '0px',
    paddingBottom: playerVisible ? `calc(${PLAYER_BAR}px + ${SAB})` : SAB,
  };
}
