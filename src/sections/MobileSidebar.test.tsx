import type { ReactNode } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Layout } from './Layout';

vi.mock('@common/contexts/auth/useAuth', () => {
  return {
    useAuth: () => {
      return { logout: vi.fn() };
    },
  };
});
vi.mock('@notes/context', () => {
  const notes = { recentNotes: [], pinnedNotes: [] };
  return {
    NotesProvider: ({ children }: { children: ReactNode }) => {
      return children;
    },
    useNotes: () => {
      return notes;
    },
  };
});
vi.mock('@api/notes', () => {
  return { searchNotes: vi.fn() };
});

const renderPage = (path = '/notes/42') => {
  vi.stubGlobal('innerWidth', 390);
  const { container } = render(
    <MemoryRouter initialEntries={[path]}>
      <Layout />
    </MemoryRouter>,
  );

  // jsdom does not implement native dialog methods
  const dialog = container.querySelector('dialog')!;
  dialog.showModal = () => {
    dialog.open = true;
  };
  dialog.close = () => {
    dialog.open = false;
  };
  return dialog;
};

const renderMenu = (path = '/notes/42') => {
  renderPage(path);
  fireEvent.click(screen.getByRole('button', { name: 'Toggle sidebar' }));
  return screen.getByRole('dialog', { name: 'Main menu' });
};

describe('Mobile sidebar', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('highlights nested routes and closes after navigation', () => {
    const menu = renderMenu();
    expect(within(menu).getByRole('link', { name: 'Notes', current: 'page' })).toBeDefined();
    fireEvent.click(within(menu).getByRole('link', { name: 'Settings' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeDefined();
  });

  it.each(['Close menu', 'Dismiss menu'])('closes with %s without navigating', (name) => {
    const menu = renderMenu('/settings/planner/');
    expect(within(menu).getByRole('link', { name: 'Settings', current: 'page' })).toBeDefined();
    fireEvent.click(within(menu).getByRole('button', { name }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeDefined();
  });

  it('closes before focusing the search input', () => {
    const menu = renderMenu();
    fireEvent.click(within(menu).getByRole('button', { name: 'Search' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('textbox'));
  });

  it('previews an edge swipe and only opens the dialog on release', () => {
    const dialog = renderPage();
    const page = screen.getByRole('main');
    fireEvent.touchStart(page, { touches: [{ clientX: 12, clientY: 220 }] });
    fireEvent.touchMove(page, { touches: [{ clientX: 84, clientY: 230 }] });
    expect(dialog.dataset.opening).toBe('true');
    expect(dialog.open).toBe(false);

    const isTapAllowed = fireEvent.touchEnd(page, {
      changedTouches: [{ clientX: 92, clientY: 230 }],
    });
    expect(isTapAllowed).toBe(false);
    expect(dialog.dataset.opening).toBeUndefined();
    expect(screen.getByRole('dialog', { name: 'Main menu' })).toBe(dialog);
    expect(screen.getByRole('heading', { name: 'Notes' })).toBeDefined();
  });

  it.each([
    ['a swipe away from the edge', 50, 160, 215],
    ['a short edge swipe', 10, 44, 208],
    ['a vertical scroll', 12, 72, 340],
    ['a left swipe', 20, 1, 210],
  ])('keeps the sidebar closed after %s', (_, startX, clientX, clientY) => {
    const dialog = renderPage();
    const page = screen.getByRole('main');
    fireEvent.touchStart(page, { touches: [{ clientX: startX, clientY: 210 }] });
    fireEvent.touchMove(page, { touches: [{ clientX, clientY }] });
    fireEvent.touchEnd(page, { changedTouches: [{ clientX, clientY }] });
    expect(dialog.open).toBe(false);
    expect(dialog.dataset.opening).toBeUndefined();
  });

  it('cancels the preview when a second finger touches the screen', () => {
    const dialog = renderPage();
    const page = screen.getByRole('main');
    const point = { clientX: 120, clientY: 100 };
    fireEvent.touchStart(page, { touches: [{ clientX: 5, clientY: 100 }] });
    fireEvent.touchMove(page, { touches: [point] });
    fireEvent.touchStart(page, { touches: [point, { clientX: 200, clientY: 100 }] });
    fireEvent.touchEnd(page, { changedTouches: [point] });
    expect(dialog.dataset.opening).toBeUndefined();
    expect(dialog.open).toBe(false);
  });

  it('does not open over pinned notes', () => {
    const dialog = renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Open pinned notes' }));
    const backdrop = screen.getByRole('button', { name: 'Dismiss pinned notes' });
    fireEvent.touchStart(backdrop, { touches: [{ clientX: 10, clientY: 220 }] });
    fireEvent.touchEnd(backdrop, { changedTouches: [{ clientX: 110, clientY: 220 }] });
    expect(dialog.open).toBe(false);
  });

  it('opens pinned notes from the right edge and closes them with a right swipe', () => {
    const menu = renderPage();
    const page = screen.getByRole('main');
    const trigger = screen.getByRole('button', { name: 'Open pinned notes' });
    fireEvent.touchStart(page, { touches: [{ clientX: 380, clientY: 210 }] });
    fireEvent.touchMove(page, { touches: [{ clientX: 310, clientY: 213 }] });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.body.style.overflow).toBe('');
    expect(document.getElementById('mobile-pinned-notes-drawer')?.style.transform).toContain(
      '70px',
    );
    fireEvent.touchEnd(page, { changedTouches: [{ clientX: 300, clientY: 215 }] });

    const panel = screen.getByRole('dialog', { name: 'Pinned notes' });
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(document.body.style.overflow).toBe('hidden');
    expect(menu.open).toBe(false);

    fireEvent.touchStart(panel, { touches: [{ clientX: 140, clientY: 150 }] });
    fireEvent.touchMove(panel, { touches: [{ clientX: 220, clientY: 154 }] });
    expect(panel.style.transform).toBe('translateX(80px)');
    const isTapAllowed = fireEvent.touchEnd(panel, {
      changedTouches: [{ clientX: 250, clientY: 156 }],
    });
    expect(isTapAllowed).toBe(false);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.body.style.overflow).toBe('');
    expect(document.activeElement).toBe(trigger);
  });

  it.each([
    ['/notes/', 320, 210, 206],
    ['/notes/', 382, 350, 206],
    ['/notes/', 380, 305, 340],
    ['/planner/', 380, 250, 206],
    ['/settings/notes/', 380, 250, 206],
  ])('ignores an ineligible swipe on %s from %i to %i, %i', (path, startX, clientX, clientY) => {
    renderPage(path);
    const page = screen.getByRole('main');
    fireEvent.touchStart(page, { touches: [{ clientX: startX, clientY: 200 }] });
    fireEvent.touchMove(page, { touches: [{ clientX, clientY }] });
    fireEvent.touchEnd(page, { changedTouches: [{ clientX, clientY }] });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.body.style.overflow).toBe('');
  });

  it('does not open pinned notes when swiping the main menu closed from the right edge', () => {
    const menu = renderMenu();
    const backdrop = within(menu).getByRole('button', { name: 'Dismiss menu' });
    fireEvent.touchStart(backdrop, { touches: [{ clientX: 383, clientY: 230 }] });
    fireEvent.touchEnd(backdrop, { changedTouches: [{ clientX: 210, clientY: 230 }] });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps pinned notes open when scrolling vertically or cancelling a swipe', () => {
    renderPage('/notes/');
    fireEvent.click(screen.getByRole('button', { name: 'Open pinned notes' }));
    const panel = screen.getByRole('dialog', { name: 'Pinned notes' });
    const start = { clientX: 140, clientY: 120 };
    const end = { clientX: 200, clientY: 260 };
    fireEvent.touchStart(panel, { touches: [start] });
    expect(fireEvent.touchMove(panel, { touches: [end] })).toBe(true);
    fireEvent.touchEnd(panel, { changedTouches: [end] });
    fireEvent.touchStart(panel, { touches: [start] });
    fireEvent.touchMove(panel, { touches: [{ clientX: 240, clientY: 122 }] });
    fireEvent.touchCancel(panel);
    expect(panel.style.transform).toBe('');
    expect(screen.getByRole('dialog', { name: 'Pinned notes' })).toBe(panel);
  });

  it('follows a left swipe and closes without activating the link under the finger', () => {
    const menu = renderMenu();
    const link = within(menu).getByRole('link', { name: 'Settings' });
    const panel = within(menu).getByRole('navigation');
    fireEvent.touchStart(link, { touches: [{ clientX: 180, clientY: 300 }] });
    fireEvent.touchMove(link, { touches: [{ clientX: 110, clientY: 310 }] });
    expect(panel.style.transform).toBe('translateX(-70px)');

    const isTapAllowed = fireEvent.touchEnd(link, {
      changedTouches: [{ clientX: 90, clientY: 315 }],
    });
    expect(isTapAllowed).toBe(false);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Notes' })).toBeDefined();
  });

  it.each([
    ['a short drag', 155, 304],
    ['a right swipe', 250, 310],
    ['vertical scrolling', 115, 170],
  ])('keeps the menu open after %s', (_, clientX, clientY) => {
    const menu = renderMenu();
    const panel = within(menu).getByRole('navigation');
    fireEvent.touchStart(panel, { touches: [{ clientX: 180, clientY: 300 }] });
    fireEvent.touchMove(panel, { touches: [{ clientX, clientY }] });
    fireEvent.touchEnd(panel, { changedTouches: [{ clientX, clientY }] });
    expect(panel.style.transform).toBe('');
    expect(screen.getByRole('dialog')).toBe(menu);
  });

  it('resets a cancelled drag and allows a normal tap afterwards', () => {
    const menu = renderMenu();
    const panel = within(menu).getByRole('navigation');
    fireEvent.touchStart(panel, { touches: [{ clientX: 170, clientY: 100 }] });
    fireEvent.touchMove(panel, { touches: [{ clientX: 80, clientY: 100 }] });
    fireEvent.touchCancel(panel);
    expect(panel.style.transform).toBe('');

    const link = within(menu).getByRole('link', { name: 'Planner' });
    const point = { clientX: 80, clientY: 100 };
    fireEvent.touchStart(link, { touches: [point] });
    expect(fireEvent.touchEnd(link, { changedTouches: [point] })).toBe(true);
    fireEvent.click(link);
    expect(screen.getByRole('heading', { name: 'Planner' })).toBeDefined();
  });
});
