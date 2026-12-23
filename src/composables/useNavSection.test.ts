import { describe, it, expect } from 'vitest';

import { resolveNavLibrary, resolveNavSection } from './useNavSection';

describe('resolveNavSection', () => {
  it('maps tab routes to their own section', () => {
    expect(resolveNavSection('libraries', 'search')).toBe('home');
    expect(resolveNavSection('libraryItem', 'home')).toBe('library');
    expect(resolveNavSection('offline', null)).toBe('downloads');
    expect(resolveNavSection('logs', null)).toBe('settings');
  });

  it('keeps the section a detail page was opened from', () => {
    expect(resolveNavSection('ItemDetails', 'library')).toBe('library');
    expect(resolveNavSection('PersonDetail', 'search')).toBe('search');
  });

  it('falls back to Home for a detail page opened directly', () => {
    expect(resolveNavSection('ItemDetails', null)).toBe('home');
    expect(resolveNavSection(undefined, null)).toBe('home');
  });

  it('restores the section stored on a history entry when going back to it', () => {
    // Library → detail → Settings → back: the detail entry remembers Library.
    expect(resolveNavSection('ItemDetails', 'settings', 'library')).toBe('library');
  });

  it('ignores a stored section on tab routes', () => {
    expect(resolveNavSection('settings', 'library', 'library')).toBe('settings');
  });
});

describe('resolveNavLibrary', () => {
  const list = (id: string, isLibrary = true) => ({ name: 'libraryItem', id, isLibrary });
  const page = (name: string) => ({ name, id: 'x', isLibrary: false });

  it('is the library whose list is open', () => {
    expect(resolveNavLibrary(list('l1'), 'library', null)).toBe('l1');
    expect(resolveNavLibrary(list('l1'), 'library', 'l3', 'l3')).toBe('l1');
  });

  it('stays the same on the pages opened from it, collections included', () => {
    expect(resolveNavLibrary(page('ItemDetails'), 'library', 'l1')).toBe('l1');
    expect(resolveNavLibrary(page('PersonDetail'), 'library', 'l1')).toBe('l1');
    expect(resolveNavLibrary(list('saga', false), 'library', 'l1')).toBe('l1');
  });

  it('is the one stored on the history entry when going back to it, even none', () => {
    expect(resolveNavLibrary(page('ItemDetails'), 'library', 'l3', 'l1')).toBe('l1');
    expect(resolveNavLibrary(page('ItemDetails'), 'library', 'l3', null)).toBeNull();
  });

  it('trusts the address while the libraries are not known', () => {
    expect(resolveNavLibrary(list('l1', false), 'library', null)).toBe('l1');
  });

  it('is none for a page of another section', () => {
    expect(resolveNavLibrary(page('ItemDetails'), 'home', 'l1')).toBeNull();
    expect(resolveNavLibrary(page('search'), 'search', 'l1', 'l1')).toBeNull();
    expect(resolveNavLibrary(page('libraryList'), 'library', 'l1')).toBeNull();
  });
});
