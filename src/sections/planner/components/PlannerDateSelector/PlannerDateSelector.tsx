import React, { useMemo } from 'react';

import { Dropdown } from '@common/components/Dropdown';
import { Icon } from '@common/components/Icon';
import { useAuth } from '@common/contexts/auth/useAuth';
import {
  formatDateForDisplay,
  formatDateWeekDayShort,
  getNextDay,
  getPrevDay,
  isSameDay,
  getStartOfWeek,
  getEndOfWeek,
  getNextWeek,
  getPrevWeek,
  formatWeekRange,
} from '@common/utils/date_utils';
import PlannerCalendar from '@planner/components/PlannerCalendar/PlannerCalendar';
import { DATE_SELECTOR_DAYS_COUNT } from '@planner/const';
import { PlannerViewMode } from '@planner/types';

const arrowButtonClassName =
  'md:mt-1 max-md:grid max-md:place-items-center max-md:h-12 max-md:flex-1 text-text-muted hover:text-text-main transition-colors';

interface DateSelectorProps {
  isMobile: boolean;
  selectedDate: Date;
  onDateChange: (date: Date) => void;
  viewMode: PlannerViewMode;
}

const PlannerDateSelector: React.FC<DateSelectorProps> = ({
  isMobile,
  selectedDate,
  onDateChange,
  viewMode,
}) => {
  const { preferences } = useAuth();
  const weekStartDay = preferences?.week_start_day || 'monday';

  const datesList = useMemo(() => {
    const count = Math.max(1, DATE_SELECTOR_DAYS_COUNT);
    const dates: Date[] = [];

    const start = new Date(selectedDate);
    start.setDate(start.getDate() - 1);
    for (let i = 0; i < count; i++) {
      const date = new Date(start);
      date.setDate(start.getDate() + i);
      dates.push(date);
    }
    return dates;
  }, [selectedDate]);

  const handlePickDate = (date: Date) => {
    let newDate = date;
    if (preferences?.merge_weekends && date.getDay() === 0) {
      newDate = new Date(date);
      newDate.setDate(date.getDate() - 1);
    }
    onDateChange(newDate);
  };

  const handlePrevClick = () => {
    if (viewMode === 'daily') {
      onDateChange(getPrevDay(selectedDate));
    } else {
      const prevWeek = getPrevWeek(selectedDate);
      onDateChange(getStartOfWeek(prevWeek, weekStartDay));
    }
  };
  const handleNextClick = () => {
    if (viewMode === 'daily') {
      onDateChange(getNextDay(selectedDate));
    } else {
      const nextWeek = getNextWeek(selectedDate);
      onDateChange(getStartOfWeek(nextWeek, weekStartDay));
    }
  };

  const weekRangeTitle = useMemo(() => {
    const start = getStartOfWeek(selectedDate, weekStartDay);
    const end = getEndOfWeek(selectedDate, weekStartDay);
    return formatWeekRange(start, end);
  }, [selectedDate, weekStartDay]);

  return (
    <>
      {/* Left arrow */}
      <button
        onClick={handlePrevClick}
        className={arrowButtonClassName}
        aria-label={viewMode === 'daily' ? 'Previous day' : 'Previous week'}
        title={viewMode === 'daily' ? 'Previous day' : 'Previous week'}
      >
        <div className="transform rotate-180">
          <Icon name="rightChevron" size={20} />
        </div>
      </button>

      {/* Dates or Week Title */}
      {viewMode === 'daily' ? (
        <div className="flex items-center justify-center max-md:flex-3 md:gap-2">
          {datesList.map((date) => {
            const isSelected = isSameDay(date, selectedDate);
            const dayLabel = formatDateWeekDayShort(date);
            const dateLabel = date.getDate();
            const selectedColor = isSelected ? 'text-text-main' : 'text-text-muted';

            return (
              <button
                key={date.toLocaleDateString()}
                onClick={() => {
                  let dateToSet = date;
                  if (preferences?.merge_weekends && date.getDay() === 0) {
                    // show saturday items as weekend items
                    dateToSet = new Date(date);
                    dateToSet.setDate(date.getDate() - 1);
                  }

                  if (!isSameDay(dateToSet, selectedDate)) {
                    onDateChange(dateToSet);
                  }
                }}
                className={`flex flex-col items-center justify-center h-12 max-md:flex-1 max-md:nth-4:hidden md:w-10
                     max-md:aria-[current=date]:rounded-lg max-md:aria-[current=date]:bg-bg-hover
                     ${selectedColor} hover:text-text-main transition-colors`}
                aria-current={isSelected ? 'date' : undefined}
                title={formatDateForDisplay(date)}
              >
                <span className={`text-xs ${isSelected ? 'font-semibold' : ''}`}>{dayLabel}</span>
                <div className="flex items-center gap-1">
                  <span
                    className={`text-base md:text-lg leading-none ${isSelected ? 'font-semibold' : ''}`}
                  >
                    {dateLabel}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="flex items-center justify-center py-2">
          <span className="text-base md:text-lg text-text-main mt-1">{weekRangeTitle}</span>
        </div>
      )}

      <Dropdown
        buttonIcon={<Icon name="planner" size={20} fill="currentColor" />}
        buttonTitle="Open calendar"
        className="md:mt-2 md:mx-1 max-md:static max-md:flex-1 text-text-muted hover:text-text-main transition-colors"
        buttonClassName="max-md:h-12 max-md:w-full max-md:items-center max-md:justify-center"
        dropdownClassName="max-md:top-full max-md:right-1 max-md:max-h-[calc(100dvh-13rem-env(safe-area-inset-bottom))] max-md:overflow-y-auto"
      >
        <PlannerCalendar
          selectedDate={selectedDate}
          onDateChange={handlePickDate}
          predefinedDates={[{ label: 'Today', date: new Date() }]}
        />
      </Dropdown>

      <button
        onClick={handleNextClick}
        className={arrowButtonClassName}
        aria-label={viewMode === 'daily' ? 'Next day' : 'Next week'}
        title={viewMode === 'daily' ? 'Next day' : 'Next week'}
      >
        <Icon name="rightChevron" size={20} />
      </button>

      {isMobile && (
        <button
          type="button"
          onClick={() => {
            handlePickDate(new Date());
          }}
          className={`h-12 w-14 rounded-lg bg-link/10 text-sm font-semibold active:bg-link/20
            ${isSameDay(selectedDate, new Date()) ? 'text-text-main' : 'text-text-muted'}`}
        >
          Today
        </button>
      )}
    </>
  );
};

export default PlannerDateSelector;
