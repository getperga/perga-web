import { useMemo } from 'react';

import { TwoPaneLayout } from '@common/components/TwoPaneLayout';
import { useAuth } from '@common/contexts/auth/useAuth';
import { useIsMobile } from '@common/hooks/useIsMobile';
import { getStartOfWeek } from '@common/utils/date_utils';
import { StorageKeys } from '@common/utils/storage_keys';
import { useNotes } from '@notes/context';
import {
  indexPlannerNotes,
  PlannerNotesContext,
} from '@planner/components/PlannerItemText/plannerNotes';
import { MobilePlannerLayout } from '@planner/components/MobilePlannerLayout';
import PlannerAgendas from '@planner/components/PlannerAgendas/PlannerAgendas';
import PlannerConfig from '@planner/components/PlannerConfig/PlannerConfig';
import PlannerDateSelector from '@planner/components/PlannerDateSelector/PlannerDateSelector';
import {
  getSupportedReminderTimezone,
  ReminderClock,
} from '@planner/components/PlannerDay/PlannerDayItem/reminderTime';
import PlannerView from '@planner/components/PlannerView/PlannerView';
import { usePlannerAgendas } from '@planner/hooks/usePlannerAgendas';
import { usePlannerDays } from '@planner/hooks/usePlannerDays';
import { usePlannerViewMode } from '@planner/hooks/usePlannerViewMode';
import { useSelectedDate } from '@planner/hooks/useSelectedDate';

const DEFAULT_LEFT_PANE_WIDTH_PERCENT = 66.6667; // w-2/3
const MIN_LEFT_PANE_WIDTH_PERCENT = 30;
const MAX_LEFT_PANE_WIDTH_PERCENT = 70;

const Planner = () => {
  const { rootFolder, recentNotes } = useNotes();
  const noteIndex = useMemo(() => {
    return indexPlannerNotes(rootFolder, recentNotes);
  }, [rootFolder, recentNotes]);
  const isMobile = useIsMobile();
  const PlannerLayout = isMobile ? MobilePlannerLayout : TwoPaneLayout;
  const { preferences } = useAuth();
  const reminderTimezone = useMemo(() => {
    return getSupportedReminderTimezone(preferences?.timezone);
  }, [preferences?.timezone]);
  const weekStartDay = preferences?.week_start_day || 'monday';
  const { viewMode, setViewMode } = usePlannerViewMode();
  const { selectedDate, setSelectedDate } = useSelectedDate();

  const {
    plannerAgendas,
    plannerAgendaItems,
    dragAgendaItem,
    handleDragStartAgendaItem,
    handleDragEndAgendaItem,
    handleReorderAgendaItems,
    handleAddAgendaItem,
    handleUpdateAgendaItem,
    handleDeleteAgendaItem,
    handleCopyAgendaItem,
    handleMoveAgendaItem,
    copyAgendasMap,
    fetchAgendasBySelectedDate,
  } = usePlannerAgendas(selectedDate);

  const startDate = useMemo(
    () => (viewMode === 'daily' ? selectedDate : getStartOfWeek(selectedDate, weekStartDay)),
    [viewMode, selectedDate, weekStartDay],
  );
  const {
    now,
    daysItems,
    dragDayItem,
    handleDayItemDragStart,
    handleDayItemDragEnd,
    getItemsForDate,
    handleReorderDayItems,
    handleAddDayItem,
    handleUpdateDayItem,
    handleDeleteDayItem,
    handleCopyDayItem,
    handleSnoozeDayItem,
  } = usePlannerDays(startDate);

  return (
    <PlannerNotesContext.Provider value={noteIndex}>
      <PlannerLayout
        storageKey={StorageKeys.PlannerLeftPaneWidth}
        defaultLeftWidthPercent={DEFAULT_LEFT_PANE_WIDTH_PERCENT}
        minLeftWidthPercent={MIN_LEFT_PANE_WIDTH_PERCENT}
        maxLeftWidthPercent={MAX_LEFT_PANE_WIDTH_PERCENT}
        leftPane={
          <>
            <div className="flex items-center justify-center relative z-10">
              <div className="flex items-center text-text-main justify-center w-full max-w-md px-2 py-2 md:w-auto md:max-w-none md:p-5 md:gap-3">
                <PlannerDateSelector
                  isMobile={isMobile}
                  selectedDate={selectedDate}
                  onDateChange={setSelectedDate}
                  viewMode={viewMode}
                />
              </div>
              <div className="absolute right-5 top-1/2 -translate-y-1/2">
                {!isMobile && <PlannerConfig viewMode={viewMode} onViewModeChange={setViewMode} />}
              </div>
            </div>

            <ReminderClock.Provider
              value={{
                now,
                timezone: reminderTimezone,
                isEmailAvailable: !!preferences?.is_email_available,
              }}
            >
              <PlannerView
                key={isMobile ? selectedDate.toISOString() : undefined}
                viewMode={viewMode}
                selectedDate={selectedDate}
                preferences={preferences}
                daysItems={daysItems}
                dragDayItem={dragDayItem}
                handleDayItemDragStart={handleDayItemDragStart}
                handleDayItemDragEnd={handleDayItemDragEnd}
                getItemsForDate={getItemsForDate}
                handleReorderDayItems={handleReorderDayItems}
                handleAddDayItem={handleAddDayItem}
                handleUpdateDayItem={handleUpdateDayItem}
                handleDeleteDayItem={handleDeleteDayItem}
                handleCopyDayItem={handleCopyDayItem}
                handleSnoozeDayItem={handleSnoozeDayItem}
                useCompactActions={isMobile}
              />
            </ReminderClock.Provider>
          </>
        }
        rightPane={
          <PlannerAgendas
            plannerAgendas={plannerAgendas}
            plannerAgendaItems={plannerAgendaItems}
            dragAgendaItem={dragAgendaItem}
            onDragStartAgendaItem={handleDragStartAgendaItem}
            onDragEndAgendaItem={handleDragEndAgendaItem}
            onReorderAgendaItems={handleReorderAgendaItems}
            onAddAgendaItem={handleAddAgendaItem}
            onUpdateAgendaItem={handleUpdateAgendaItem}
            onDeleteAgendaItem={handleDeleteAgendaItem}
            onCopyAgendaItem={handleCopyAgendaItem}
            onMoveAgendaItem={handleMoveAgendaItem}
            onCopyAgendaItemToDay={handleAddDayItem}
            selectedDate={selectedDate}
            copyAgendasMap={copyAgendasMap}
            fetchAgendasBySelectedDate={fetchAgendasBySelectedDate}
          />
        }
      />
    </PlannerNotesContext.Provider>
  );
};

export default Planner;
