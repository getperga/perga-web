import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useLocation } from 'react-router-dom';

import { Icon } from '@common/components/Icon';
import { useIsMobile } from '@common/hooks/useIsMobile';
import { PinnedNotesPanel } from '@notes/components/PinnedNotesPanel';

import { useMobileSidebarSwipe } from './useMobileSidebarSwipe';
import './mobile_sidebar.css';

interface MobileHeaderProps {
  toggleSidebar: () => void;
}

export const MobileHeader = ({ toggleSidebar }: MobileHeaderProps) => {
  const location = useLocation();
  const isMobile = useIsMobile();
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const [isPinnedNotesOpen, setIsPinnedNotesOpen] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const pinnedNotesButtonRef = useRef<HTMLButtonElement>(null);
  const isNotesRoute = location.pathname.startsWith('/notes');

  const closePinnedNotes = () => {
    setIsClosing(window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches ?? false);
    setIsPinnedNotesOpen(false);
    pinnedNotesButtonRef.current?.focus();
  };

  const swipe = useMobileSidebarSwipe({
    anchorRef: pinnedNotesButtonRef,
    edge: 'right',
    isEnabled: isMobile && isNotesRoute,
    isOpen: () => {
      return isPinnedNotesOpen;
    },
    onOpenChange: (isOpen) => {
      if (isOpen) {
        setIsPinnedNotesOpen(true);
      } else {
        closePinnedNotes();
      }
    },
  });

  useEffect(() => {
    if (!isPinnedNotesOpen) {
      return;
    }

    closeButtonRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closePinnedNotes();
      }
    };

    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isPinnedNotesOpen]);

  // Get the current section name based on the route
  const getSectionName = () => {
    const path = location.pathname;

    let sectionName: string;
    if (path.startsWith('/planner')) {
      sectionName = 'Planner';
    } else if (isNotesRoute) {
      sectionName = 'Notes';
    } else if (path.includes('settings')) {
      sectionName = 'Settings';
    } else {
      sectionName = 'Perga';
    }

    return sectionName;
  };

  return (
    <header className="md:hidden bg-bg-sidebar text-text-sidebar h-16 px-4 flex items-center gap-2.5 fixed top-0 left-0 right-0 z-40">
      <button
        onClick={toggleSidebar}
        className="-ml-1.5 grid size-11 shrink-0 place-items-center"
        aria-label="Toggle sidebar"
        aria-haspopup="dialog"
        aria-controls="mobile-sidebar"
        title="Toggle sidebar"
      >
        <Icon name="hamburger" size={24} className="h-6 w-6" />
      </button>
      <h1 className="min-w-0 truncate text-lg font-semibold">{getSectionName()}</h1>
      {isNotesRoute && (
        <button
          ref={pinnedNotesButtonRef}
          type="button"
          onClick={() => {
            setIsPinnedNotesOpen(true);
          }}
          aria-label="Open pinned notes"
          aria-expanded={isPinnedNotesOpen}
          aria-controls="mobile-pinned-notes-drawer"
          className="ml-auto flex min-h-11 shrink-0 items-center rounded-md text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <span className="rounded-md bg-text-sidebar/10 px-3 py-1.5 active:bg-text-sidebar/20">
            Pinned notes
          </span>
        </button>
      )}

      {isNotesRoute && (isMobile || isPinnedNotesOpen) && (
        <div
          data-no-sidebar-swipe
          onTransitionEnd={(event) => {
            if (event.target === event.currentTarget) {
              setIsClosing(false);
            }
          }}
          hidden={!isPinnedNotesOpen && !swipe.isOpening}
          inert={!isPinnedNotesOpen}
          aria-hidden={!isPinnedNotesOpen}
          className="mobile-pinned-notes-overlay fixed inset-0 z-50 overflow-hidden bg-black/50 md:hidden"
        >
          <button
            type="button"
            onClick={closePinnedNotes}
            aria-label="Dismiss pinned notes"
            className="absolute inset-0 h-full w-full cursor-default touch-none"
          />
          <aside
            id="mobile-pinned-notes-drawer"
            style={swipe.panelStyle}
            role="dialog"
            aria-modal="true"
            aria-labelledby="mobile-pinned-notes-title"
            className="absolute inset-y-0 right-0 flex w-[min(22rem,calc(100%-3.5rem))] touch-pan-y touch-pinch-zoom flex-col border-l border-border-main bg-bg-main text-text-main shadow-xl"
          >
            <div className="flex min-h-14 shrink-0 items-center justify-between border-b border-border-main px-4">
              <h2 id="mobile-pinned-notes-title" className="font-medium">
                Pinned notes
              </h2>
              <button
                type="button"
                onClick={closePinnedNotes}
                aria-label="Close pinned notes"
                title="Close pinned notes"
                ref={closeButtonRef}
                className="flex min-h-11 min-w-11 items-center justify-center rounded text-text-muted transition-colors hover:bg-bg-hover hover:text-text-main"
              >
                <X size={22} />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              {(isPinnedNotesOpen || swipe.isOpening || isClosing) && (
                <PinnedNotesPanel onNoteOpen={closePinnedNotes} />
              )}
            </div>
          </aside>
        </div>
      )}
    </header>
  );
};
