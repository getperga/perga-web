import React, { useState, useMemo } from 'react';

import { useDropdown } from '@common/components/Dropdown';
import { Icon } from '@common/components/Icon';
import { formatDateForDisplay, formatDateMonthName } from '@common/utils/date_utils';
import { useAuth } from '@common/contexts/auth/useAuth';
import { WEEKDAY_SHORT_NAMES } from '@planner/const';

interface CalendarProps {
  selectedDate: Date;
  onDateChange: (date: Date) => void;
  title?: string;
  predefinedDates?: Array<{
    label: string;
    date: Date;
  }>;
}

const PlannerCalendar: React.FC<CalendarProps> = ({
  selectedDate,
  onDateChange,
  title,
  predefinedDates,
}) => {
  const [currentMonth, setCurrentMonth] = useState<Date>(() => new Date(selectedDate));
  const { preferences } = useAuth();
  const dropdown = useDropdown();

  // Reorder day names based on user's week start day preference
  const orderedDayNames = useMemo(() => {
    if (preferences?.week_start_day === 'monday') {
      // Start with Monday: move Sunday to the end
      return [...WEEKDAY_SHORT_NAMES.slice(1), WEEKDAY_SHORT_NAMES[0]];
    }
    // Default to Sunday start
    return WEEKDAY_SHORT_NAMES;
  }, [preferences?.week_start_day]);

  const handlePreviousMonth = () => {
    const newMonth = new Date(currentMonth);
    newMonth.setMonth(newMonth.getMonth() - 1);
    setCurrentMonth(newMonth);
  };

  const handleNextMonth = () => {
    const newMonth = new Date(currentMonth);
    newMonth.setMonth(newMonth.getMonth() + 1);
    setCurrentMonth(newMonth);
  };

  const handleDateClick = (day: number) => {
    const newDate = new Date(currentMonth);
    newDate.setDate(day);
    onDateChange(newDate);
    dropdown?.close();
  };

  // Get days in month
  const getDaysInMonth = (date: Date) => {
    const year = date.getFullYear();
    const month = date.getMonth();
    return new Date(year, month + 1, 0).getDate();
  };

  // Get day of week for first day of month adjusted for week start preference
  const getFirstDayOfMonth = (date: Date) => {
    const year = date.getFullYear();
    const month = date.getMonth();
    const dayOfWeek = new Date(year, month, 1).getDay();

    // If week starts on Monday, adjust the day of week
    if (preferences?.week_start_day === 'monday') {
      // Convert from 0-6 (Sun-Sat) to 1-7 (Mon-Sun)
      // Sunday (0) becomes 7, Monday (1) becomes 1, etc.
      return dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    }

    return dayOfWeek;
  };

  return (
    <>
      {(title || predefinedDates?.length) && (
        <div className="border-gray-200 border-b">
          {title && (
            <>
              <div className="px-4 py-3 text-xs uppercase text-text-main text-center">{title}</div>
            </>
          )}

          <div className="border-t border-gray-200" />
          {predefinedDates?.length && (
            <div className="grid grid-cols-1 gap-2">
              {predefinedDates.map((predefinedDate: { label: string; date: Date }) => (
                <button
                  key={predefinedDate.label}
                  onClick={() => {
                    onDateChange(predefinedDate.date);
                    dropdown?.close();
                  }}
                  className="text-sm px-4 py-3 hover:bg-bg-hover text-left"
                >
                  {predefinedDate.label} ({formatDateForDisplay(predefinedDate.date)})
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="p-4 w-64 origin-top-right">
        <div className="flex justify-between items-center mb-2 text-text-main">
          <button onClick={handlePreviousMonth} className="p-1">
            <div className="transform rotate-180">
              <Icon name="rightChevron" size={16} />
            </div>
          </button>

          <div>{formatDateMonthName(currentMonth)}</div>

          <button onClick={handleNextMonth} className="p-1">
            <Icon name="rightChevron" size={16} />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center">
          {orderedDayNames.map((day, index) => (
            <div key={index} className="text-xs font-medium text-text-main py-1">
              {day}
            </div>
          ))}

          {/* Empty cells for days before the first day of month */}
          {Array.from({ length: getFirstDayOfMonth(currentMonth) }).map((_, index) => (
            <div key={`empty-${index}`} className="h-8"></div>
          ))}

          {Array.from({ length: getDaysInMonth(currentMonth) }).map((_, index) => {
            const day = index + 1;
            const date = new Date(currentMonth);
            date.setDate(day);

            const isSelected =
              selectedDate.getDate() === day &&
              selectedDate.getMonth() === currentMonth.getMonth() &&
              selectedDate.getFullYear() === currentMonth.getFullYear();

            return (
              <button
                key={day}
                onClick={() => handleDateClick(day)}
                className={`h-8 w-8 flex items-center justify-center rounded text-sm transition-colors
                              ${isSelected ? 'bg-blue-500 text-white' : 'hover:bg-bg-hover text-text-main '}`}
              >
                {day}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
};

export default PlannerCalendar;
