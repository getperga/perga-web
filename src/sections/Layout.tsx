import { useRef } from 'react';
import { Outlet } from 'react-router-dom';

import { ToastProvider } from '@common/contexts/toast';
import { NotesProvider } from '@notes/context';
import { useRefreshOnVisible } from '@common/hooks/useRefreshOnVisible';
import { MobileHeader } from '@sections/MobileHeader';
import { Sidebar } from '@sections/Sidebar';

export const Layout = () => {
  useRefreshOnVisible();
  const mobileSidebarRef = useRef<HTMLDialogElement>(null);

  const openSidebar = () => {
    mobileSidebarRef.current?.showModal();
  };

  return (
    <ToastProvider>
      <NotesProvider>
        <div
          data-sidebar-swipe-area
          className="h-screen max-w-full overflow-x-hidden text-text-main bg-bg-main"
        >
          <div className="relative z-50 md:z-30">
            <Sidebar mobileSidebarRef={mobileSidebarRef} />
          </div>
          <MobileHeader toggleSidebar={openSidebar} />
          <main className="bg-bg-main transition-all duration-300 md:ml-20 text-text-main overflow-x-hidden pt-16 md:pt-0 relative z-20 min-h-screen">
            <Outlet />
          </main>
        </div>
      </NotesProvider>
    </ToastProvider>
  );
};
