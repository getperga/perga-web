import { useEffect, type RefObject } from 'react';
import { CalendarDays, LogOut, NotebookText, RefreshCw, Search, Settings, X } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';

import { triggerRefresh } from '@common/events';

import { useMobileSidebarSwipe } from './useMobileSidebarSwipe';
import './mobile_sidebar.css';

interface MobileSidebarProps {
  dialogRef: RefObject<HTMLDialogElement | null>;
  onSearch: () => void;
  onLogout: () => void;
}

const itemClassName =
  'flex min-h-12 w-full items-center gap-5 rounded-lg px-3 text-sm font-medium hover:bg-bg-sidebar-hover active:bg-bg-sidebar-hover aria-[current=page]:bg-bg-sidebar-hover aria-[current=page]:text-text-sidebar-hover focus-visible:outline-2 focus-visible:-outline-offset-2';

export const MobileSidebar = ({ dialogRef, onSearch, onLogout }: MobileSidebarProps) => {
  const { pathname, key } = useLocation();
  const swipe = useMobileSidebarSwipe({
    anchorRef: dialogRef,
    edge: 'left',
    isOpen: () => {
      return Boolean(dialogRef.current?.open);
    },
    onOpenChange: (isOpen) => {
      if (isOpen) {
        dialogRef.current?.showModal();
      } else {
        dialogRef.current?.close();
      }
    },
  });

  const close = () => {
    dialogRef.current?.close();
  };

  useEffect(() => {
    if (dialogRef.current?.open) {
      dialogRef.current.close();
    }
  }, [dialogRef, key]);

  return (
    <dialog
      id="mobile-sidebar"
      ref={dialogRef}
      aria-label="Main menu"
      data-no-sidebar-swipe
      data-opening={swipe.isOpening || undefined}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-hidden overscroll-none bg-transparent text-text-sidebar backdrop:bg-transparent"
    >
      <nav
        aria-label="Main navigation"
        style={swipe.panelStyle}
        className="relative z-10 flex h-full w-[min(260px,calc(100%-3.5rem))] touch-pan-y touch-pinch-zoom flex-col overflow-y-auto overscroll-contain bg-bg-sidebar px-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-xl"
      >
        <div className="flex h-16 shrink-0 items-center gap-2.5">
          <button
            type="button"
            aria-label="Close menu"
            onClick={close}
            className="grid size-11 place-items-center rounded-lg hover:bg-bg-sidebar-hover"
          >
            <X size={24} aria-hidden="true" />
          </button>
          <span className="text-lg font-semibold">Perga</span>
        </div>

        <Link
          to="/planner/"
          aria-current={pathname.startsWith('/planner') ? 'page' : undefined}
          onClick={close}
          className={itemClassName}
        >
          <CalendarDays size={20} aria-hidden="true" />
          Planner
        </Link>
        <Link
          to="/notes/"
          aria-current={pathname.startsWith('/notes') ? 'page' : undefined}
          onClick={close}
          className={itemClassName}
        >
          <NotebookText size={20} aria-hidden="true" />
          Notes
        </Link>
        <button type="button" onClick={onSearch} className={itemClassName}>
          <Search size={20} aria-hidden="true" />
          Search
        </button>

        <div className="mt-auto pt-4">
          <button
            type="button"
            onClick={() => {
              close();
              triggerRefresh();
            }}
            className={itemClassName}
          >
            <RefreshCw size={20} aria-hidden="true" />
            Refresh
          </button>
          <Link
            to="/settings/general/"
            aria-current={pathname.startsWith('/settings') ? 'page' : undefined}
            onClick={close}
            className={itemClassName}
          >
            <Settings size={20} aria-hidden="true" />
            Settings
          </Link>
          <button type="button" onClick={onLogout} className={itemClassName}>
            <LogOut size={20} aria-hidden="true" />
            Logout
          </button>
        </div>
      </nav>
      <button
        type="button"
        aria-label="Dismiss menu"
        tabIndex={-1}
        onClick={close}
        className="absolute inset-0 touch-none"
      />
    </dialog>
  );
};
