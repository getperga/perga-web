import React from 'react';

import type {
  PlannerItemContentDTO,
  PlannerDayItemUpdateDTO,
  PlannerDayItemDTO,
} from '@api/planner';
import { getStartOfWeek } from '@common/utils/date_utils';
import PlannerDay from '@planner/components/PlannerDay/PlannerDay';
import { PLANNER_DAYS_COUNT } from '@planner/const';
import { PlannerViewMode } from '@planner/types';
import type { PreferencesDTO } from '@api/preferences';

interface PlannerViewProps {
  viewMode: PlannerViewMode;
  selectedDate: Date;
  preferences: PreferencesDTO | null;
  daysItems: PlannerDayItemDTO[];
  dragDayItem: PlannerDayItemDTO | null;
  handleDayItemDragStart: (item: PlannerDayItemDTO) => void;
  handleDayItemDragEnd: () => void;
  getItemsForDate: (date: Date) => PlannerDayItemDTO[];
  handleReorderDayItems: (items: PlannerDayItemDTO[]) => void;
  handleAddDayItem: (date: Date, itemContent: PlannerItemContentDTO) => void;
  handleUpdateDayItem: (itemId: number, changes: PlannerDayItemUpdateDTO) => void | Promise<void>;
  handleDeleteDayItem: (itemId: number) => void;
  handleCopyDayItem: (itemId: number, date: Date) => void;
  handleSnoozeDayItem: (itemId: number, date: Date) => void;
  useCompactActions?: boolean;
}

const PlannerView: React.FC<PlannerViewProps> = ({
  viewMode,
  selectedDate,
  preferences,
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
  useCompactActions,
}) => {
  if (viewMode === 'weekly') {
    // Weekly View Mode
    const weekStartDay = preferences?.week_start_day || 'monday';
    const startDate = getStartOfWeek(selectedDate, weekStartDay);

    // weekly view has 6 cells (saturday and sunday in last cell) and always starts with monday
    const daysElements = [];
    for (let index = 0; index < 6; index++) {
      const plannerDay = new Date(startDate);
      plannerDay.setDate(startDate.getDate() + index);

      let cell: React.ReactNode;

      const isSaturday = plannerDay.getDay() === 6;
      if (isSaturday) {
        if (preferences?.merge_weekends) {
          // place saturday and sunday in single PlannerDay
          cell = (
            <PlannerDay
              key={plannerDay.toISOString()}
              date={plannerDay}
              daysItems={daysItems}
              dragDayItem={dragDayItem}
              onDragStartDayItem={handleDayItemDragStart}
              onDragEndDayItem={handleDayItemDragEnd}
              getItemsForDate={getItemsForDate}
              onReorderDayItems={handleReorderDayItems}
              onAddDayItem={handleAddDayItem}
              onUpdateDayItem={handleUpdateDayItem}
              onDeleteDayItem={handleDeleteDayItem}
              onCopyDayItem={handleCopyDayItem}
              onSnoozeDayItem={handleSnoozeDayItem}
              useCompactActions={true}
              isMergedWeekend={true}
              extraClassName="min-h-[40vh]"
            />
          );
        } else {
          // place saturday and sunday in separate PlannerDays in one cell
          const sunday = new Date(plannerDay);
          sunday.setDate(plannerDay.getDate() + 1);

          cell = (
            <div key={plannerDay.toISOString() + '-column'} className="min-h-[45vh]">
              <PlannerDay
                date={plannerDay}
                daysItems={daysItems}
                dragDayItem={dragDayItem}
                onDragStartDayItem={handleDayItemDragStart}
                onDragEndDayItem={handleDayItemDragEnd}
                getItemsForDate={getItemsForDate}
                onReorderDayItems={handleReorderDayItems}
                onAddDayItem={handleAddDayItem}
                onUpdateDayItem={handleUpdateDayItem}
                onDeleteDayItem={handleDeleteDayItem}
                onCopyDayItem={handleCopyDayItem}
                onSnoozeDayItem={handleSnoozeDayItem}
                useCompactActions={true}
              />
              <PlannerDay
                date={sunday}
                daysItems={daysItems}
                dragDayItem={dragDayItem}
                onDragStartDayItem={handleDayItemDragStart}
                onDragEndDayItem={handleDayItemDragEnd}
                getItemsForDate={getItemsForDate}
                onReorderDayItems={handleReorderDayItems}
                onAddDayItem={handleAddDayItem}
                onUpdateDayItem={handleUpdateDayItem}
                onDeleteDayItem={handleDeleteDayItem}
                onCopyDayItem={handleCopyDayItem}
                onSnoozeDayItem={handleSnoozeDayItem}
                useCompactActions={true}
              />
            </div>
          );
        }
      } else {
        cell = (
          <PlannerDay
            key={plannerDay.toISOString()}
            date={plannerDay}
            daysItems={daysItems}
            dragDayItem={dragDayItem}
            onDragStartDayItem={handleDayItemDragStart}
            onDragEndDayItem={handleDayItemDragEnd}
            getItemsForDate={getItemsForDate}
            onReorderDayItems={handleReorderDayItems}
            onAddDayItem={handleAddDayItem}
            onUpdateDayItem={handleUpdateDayItem}
            onDeleteDayItem={handleDeleteDayItem}
            onCopyDayItem={handleCopyDayItem}
            onSnoozeDayItem={handleSnoozeDayItem}
            useCompactActions={true}
            extraClassName="min-h-[45vh]"
          />
        );
      }

      daysElements.push(cell);
    }

    return <div className="grid grid-cols-3">{daysElements}</div>;
  }

  // Daily View Mode
  let days = Array.from({ length: PLANNER_DAYS_COUNT }, (_, index) => {
    const plannerDay = new Date(selectedDate);
    plannerDay.setDate(selectedDate.getDate() + index);
    return plannerDay;
  });
  if (preferences?.merge_weekends) {
    // exclude sundays from dates array
    days = days.filter((plannerDay) => plannerDay.getDay() !== 0);
  }

  return (
    <div className="flex flex-col max-md:min-h-0 max-md:flex-1 max-md:overflow-y-auto max-md:overscroll-contain">
      {days.map((plannerDay) => {
        const isSaturday = plannerDay.getDay() === 6;
        const isMergedWeekend = preferences?.merge_weekends && isSaturday;

        return (
          <PlannerDay
            key={plannerDay.toISOString()}
            date={plannerDay}
            daysItems={daysItems}
            dragDayItem={dragDayItem}
            onDragStartDayItem={handleDayItemDragStart}
            onDragEndDayItem={handleDayItemDragEnd}
            getItemsForDate={getItemsForDate}
            onReorderDayItems={handleReorderDayItems}
            onAddDayItem={handleAddDayItem}
            onUpdateDayItem={handleUpdateDayItem}
            onDeleteDayItem={handleDeleteDayItem}
            onCopyDayItem={handleCopyDayItem}
            onSnoozeDayItem={handleSnoozeDayItem}
            useCompactActions={useCompactActions}
            isMergedWeekend={isMergedWeekend}
            extraClassName="min-h-40 md:min-h-[45vh] flex-none"
          />
        );
      })}
    </div>
  );
};

export default PlannerView;
