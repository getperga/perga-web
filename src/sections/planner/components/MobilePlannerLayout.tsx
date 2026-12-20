import type { ReactNode } from 'react';
import { CalendarDays, ListChecks } from 'lucide-react';

interface MobilePlannerLayoutProps {
  leftPane: ReactNode;
  rightPane: ReactNode;
}

const sectionClassName =
  'relative flex flex-1 cursor-pointer flex-col items-center justify-center gap-1 py-2 text-xs font-medium text-text-muted has-checked:text-text-main has-checked:font-semibold has-focus-visible:outline-2 has-focus-visible:-outline-offset-2';

export const MobilePlannerLayout = ({ leftPane, rightPane }: MobilePlannerLayoutProps) => {
  return (
    <div className="group/planner flex h-[calc(100dvh-4rem)] flex-col">
      <section
        id="planner-days"
        aria-label="Days"
        className="flex min-h-0 flex-1 flex-col group-has-[#show-agendas:checked]/planner:hidden"
      >
        {leftPane}
      </section>
      <section
        id="planner-agendas"
        aria-label="Agendas"
        className="hidden min-h-0 flex-1 overflow-y-auto overscroll-contain group-has-[#show-agendas:checked]/planner:block"
      >
        {rightPane}
      </section>
      <footer className="flex shrink-0 border-t border-text-main/15 bg-bg-main pb-[env(safe-area-inset-bottom)]">
        <label className={sectionClassName}>
          <input
            type="radio"
            name="planner-section"
            className="sr-only"
            aria-controls="planner-days"
            defaultChecked
          />
          <CalendarDays size={22} aria-hidden="true" />
          Days
        </label>
        <label className={sectionClassName}>
          <input
            type="radio"
            name="planner-section"
            id="show-agendas"
            className="sr-only"
            aria-controls="planner-agendas"
          />
          <ListChecks size={22} aria-hidden="true" />
          Agendas
        </label>
      </footer>
    </div>
  );
};
