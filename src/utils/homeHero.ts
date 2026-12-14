import type { MediaItem } from '@/domain';

/** Desktop home hero: the latest item in progress (the resume list is most recent first); none when nothing is. */
export function pickHomeHero(resume: MediaItem[]): MediaItem | null {
  return resume[0] ?? null;
}

/** The "Continue watching" rail; on desktop it leaves out the item already shown in the hero. */
export function resumeRailItems(resume: MediaItem[], hero: MediaItem | null, desktop: boolean): MediaItem[] {
  if (!desktop || !hero) return resume;
  return resume.filter((candidate) => candidate.id !== hero.id);
}
