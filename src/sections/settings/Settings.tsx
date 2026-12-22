import { CalendarDays, NotebookText, Settings as SettingsIcon } from 'lucide-react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';

import { useIsMobile } from '@common/hooks/useIsMobile';

const sections = [
  { label: 'General', to: '/settings/general/', icon: SettingsIcon },
  { label: 'Planner', to: '/settings/planner/', icon: CalendarDays },
  { label: 'Notes', to: '/settings/notes/', icon: NotebookText },
];

export const Settings = () => {
  const isMobile = useIsMobile();
  const { pathname } = useLocation();

  return (
    <div className="container max-md:max-w-none">
      <div className="flex w-full max-md:h-[calc(100dvh-4rem)] max-md:flex-col">
        {!isMobile && (
          <aside className="w-56 min-h-screen bg-bg-settings-sidebar p-6 border-r-1 border-border-settings-sidebar">
            <nav className="space-y-1" aria-label="Settings sections">
              <h3 className="text-2xl mb-6">Settings</h3>
              {sections.map(({ label, to }) => {
                return (
                  <NavLink
                    key={to}
                    to={to}
                    className={({ isActive }) => {
                      return `block w-full text-left mb-2 px-3 py-2 rounded transition-colors text-sm ${
                        isActive
                          ? 'bg-bg-settings-sidebar-active text-text-settings-sidebar-active'
                          : 'bg-bg-settings-sidebar text-text-main'
                      }`;
                    }}
                  >
                    {label}
                  </NavLink>
                );
              })}
            </nav>
          </aside>
        )}

        <section
          key={pathname}
          className="w-full flex-1 max-md:min-h-0 max-md:overflow-y-auto max-md:overscroll-contain p-4 max-md:pb-10 md:px-10 md:py-6
                     max-md:[&_fieldset]:min-w-0 max-md:[&_fieldset]:p-4
                     max-md:[&_input:not([type=checkbox],[type=radio])]:text-base max-md:[&_input:not([type=checkbox],[type=radio])]:min-h-11
                     max-md:[&_button[type=submit]]:min-h-11 max-md:[&_button[type=submit]]:w-full"
        >
          <Outlet />
        </section>

        {isMobile && (
          <footer className="shrink-0 border-t border-text-main/15 bg-bg-main pb-[env(safe-area-inset-bottom)]">
            <nav className="flex" aria-label="Settings sections">
              {sections.map(({ label, to, icon: Icon }) => {
                return (
                  <NavLink
                    key={to}
                    to={to}
                    className="flex flex-1 flex-col items-center justify-center gap-1 py-2 text-xs font-medium text-text-muted aria-[current=page]:font-semibold aria-[current=page]:text-text-main focus-visible:outline-2 focus-visible:-outline-offset-2"
                  >
                    <Icon size={22} aria-hidden="true" />
                    {label}
                  </NavLink>
                );
              })}
            </nav>
          </footer>
        )}
      </div>
    </div>
  );
};
