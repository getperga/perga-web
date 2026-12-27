import { useState, useEffect, useCallback, useMemo, useRef } from 'react';

import type {
  PlannerItemStateDTO,
  PlannerItemContentDTO,
  PlannerDayItemUpdateDTO,
  PlannerDayItemDTO,
} from '@api/planner';
import {
  getItemsByRange,
  createPlannerDayItem,
  updatePlannerDayItem,
  deletePlannerDayItem,
  reorderPlannerDayItems,
  copyPlannerDayItem,
  snoozePlannerDayItem,
} from '@api/planner';
import { useAuth } from '@common/contexts/auth/useAuth';
import { useToast } from '@common/contexts/toast/useToast';
import { REFRESH_EVENT } from '@common/events';
import { formatDateForAPI, getNextDay } from '@common/utils/date_utils';
import { TtlCache } from '@common/utils/ttl_cache';
import { getActiveReminderTime } from '@planner/components/PlannerDay/PlannerDayItem/reminderTime';
import { PLANNER_DAYS_COUNT } from '@planner/const';

const CLOCK_REFRESH_MS = 30_000;
const plannerDaysCache = new TtlCache<PlannerDayItemDTO[]>();

export const clearPlannerDaysCache = () => plannerDaysCache.clear();

export const usePlannerDays = (selectedDate: Date) => {
  const { user, preferences } = useAuth();
  const selectedDateStr = formatDateForAPI(selectedDate);
  const cacheKey = useMemo(
    () => `${user?.email}:${selectedDateStr}:${PLANNER_DAYS_COUNT}`,
    [selectedDateStr, user?.email],
  );
  const [daysItems, setDaysItems] = useState<PlannerDayItemDTO[]>(
    () => plannerDaysCache.get(cacheKey) ?? [],
  );
  const [now, setNow] = useState(Date.now);
  const [isDaysRefreshing, setIsDaysRefreshing] = useState(false);
  const [dragDayItem, setDragDayItem] = useState<PlannerDayItemDTO | null>(null);
  const daysAbortControllerRef = useRef<AbortController | null>(null);

  const updatesById = useRef(new Map<number, Promise<void>>());
  const activeRange = useRef(cacheKey);
  const mutationVersion = useRef(0);
  const { showError } = useToast();

  // Reorder management refs (for optimistic reorder + single API request)
  const currentItemsOrder = useRef<number[] | null>(null);
  const updatedItemsOrder = useRef<number[] | null>(null);

  const setDaysItemsAndCache = useCallback(
    (
      updater: PlannerDayItemDTO[] | ((currentItems: PlannerDayItemDTO[]) => PlannerDayItemDTO[]),
      invalidateOtherRanges = false,
    ) => {
      if (activeRange.current !== cacheKey) {
        plannerDaysCache.clear();
        return;
      }
      if (invalidateOtherRanges) {
        mutationVersion.current++;
      }
      setDaysItems((currentItems) => {
        const nextItems = typeof updater === 'function' ? updater(currentItems) : updater;
        if (invalidateOtherRanges) {
          plannerDaysCache.deleteAllExcept(cacheKey);
        }
        plannerDaysCache.set(cacheKey, nextItems);
        return nextItems;
      });
    },
    [cacheKey],
  );

  // Fetch items for PLANNER_DAYS_COUNT days starting from selected date
  const fetchDaysItems = useCallback(async () => {
    daysAbortControllerRef.current?.abort();

    const version = mutationVersion.current;
    const requestController = new AbortController();
    daysAbortControllerRef.current = requestController;
    setIsDaysRefreshing(true);

    try {
      const response = await getItemsByRange(
        selectedDateStr,
        PLANNER_DAYS_COUNT,
        requestController.signal,
      );

      const combinedItems: PlannerDayItemDTO[] = [];
      Object.values(response.data).forEach((items) => {
        combinedItems.push(...items);
      });

      if (!requestController.signal.aborted && version === mutationVersion.current) {
        setDaysItemsAndCache(combinedItems);
      }
    } catch (error) {
      if (!requestController.signal.aborted) {
        console.error('Error fetching all days:', error);
      }
    } finally {
      if (daysAbortControllerRef.current === requestController) {
        setIsDaysRefreshing(false);
      }
    }
  }, [selectedDateStr, setDaysItemsAndCache]);

  const handleAddDayItem = async (date: Date, itemContent: PlannerItemContentDTO) => {
    if (!itemContent.text.trim()) {
      return;
    }

    try {
      const response = await createPlannerDayItem({
        ...itemContent,
        day: formatDateForAPI(date),
      });
      setDaysItemsAndCache((currentItems) => [...currentItems, response.data], true);
    } catch (error) {
      console.error('Error adding day item:', error);
      showError('Failed to add item, please try again');
    }
  };

  const handleDeleteDayItem = async (id: number) => {
    try {
      await deletePlannerDayItem(id);
      setDaysItemsAndCache((currentItems) => currentItems.filter((item) => item.id !== id), true);
    } catch (error) {
      console.error('Error deleting day item:', error);
    }
  };

  const handleUpdateDayItem = async (itemId: number, changes: PlannerDayItemUpdateDTO) => {
    if (changes.text?.trim() === '') {
      return;
    }
    const previousUpdate = updatesById.current.get(itemId);
    const saveChanges = async () => {
      const isReminderUpdate = 'reminder_time' in changes;
      const previousItem = daysItems.find((item) => {
        return item.id === itemId;
      });
      if (!isReminderUpdate) {
        setDaysItemsAndCache((items) => {
          return items.map((item) => {
            return item.id === itemId ? { ...item, ...changes } : item;
          });
        }, true);
      }
      try {
        const { data } = await updatePlannerDayItem(itemId, changes);
        setDaysItemsAndCache((items) => {
          return items.map((item) => {
            return item.id === itemId ? data : item;
          });
        }, true);
        if (
          changes.day &&
          !isReminderUpdate &&
          previousItem &&
          getActiveReminderTime(previousItem) &&
          !data.reminder_time
        ) {
          showError('Reminder removed. Choose a new time.');
        }
      } catch (error) {
        if (activeRange.current === cacheKey) {
          if (previousItem && !isReminderUpdate && !previousUpdate) {
            setDaysItemsAndCache((items) => {
              return items.map((item) => {
                return item.id === itemId ? previousItem : item;
              });
            }, true);
          }
          await fetchDaysItems();
        }
        if (isReminderUpdate) {
          throw error;
        }
        showError('Failed to update item, please try again');
      }
    };
    const update = previousUpdate ? previousUpdate.then(saveChanges, saveChanges) : saveChanges();
    updatesById.current.set(itemId, update);
    try {
      await update;
    } finally {
      if (updatesById.current.get(itemId) === update) {
        updatesById.current.delete(itemId);
      }
    }
  };

  const handleCopyDayItem = async (itemId: number, day: Date) => {
    try {
      await updatesById.current.get(itemId);
      const response = await copyPlannerDayItem(itemId, formatDateForAPI(day));

      // Add the new item to the current state if its date is currently shown
      const isDateVisible = Array.from({ length: PLANNER_DAYS_COUNT }).some((_, index) => {
        const plannerDay = new Date(selectedDate);
        plannerDay.setDate(plannerDay.getDate() + index);
        return formatDateForAPI(plannerDay) === response.data.day;
      });

      if (isDateVisible) {
        setDaysItemsAndCache((currentItems) => [...currentItems, response.data], true);
      } else {
        setDaysItemsAndCache((currentItems) => currentItems, true);
      }
    } catch (error) {
      console.error('Error copying day item:', error);
    }
  };

  const handleSnoozeDayItem = async (itemId: number, day: Date) => {
    try {
      await updatesById.current.get(itemId);
      const response = await snoozePlannerDayItem(itemId, formatDateForAPI(day));

      // Add the new item to the current state if its date is currently shown
      const isDateVisible = Array.from({ length: PLANNER_DAYS_COUNT }).some((_, index) => {
        const plannerDay = new Date(selectedDate);
        plannerDay.setDate(plannerDay.getDate() + index);
        return formatDateForAPI(plannerDay) === response.data.day;
      });

      setDaysItemsAndCache((items) => {
        const updatedItems = items.map((item) => {
          return item.id === itemId
            ? {
                ...item,
                state: 'snoozed' as PlannerItemStateDTO,
                reminder_time: null,
                is_reminder_sent: false,
              }
            : item;
        });
        return isDateVisible ? [...updatedItems, response.data] : updatedItems;
      }, true);
      if (
        !response.data.reminder_time &&
        daysItems.some((item) => {
          return item.id === itemId && !!getActiveReminderTime(item);
        })
      ) {
        showError('Reminder removed. Choose a new time.');
      }
    } catch (error) {
      console.error('Error snoozing day item:', error);
    }
  };

  const handleDayItemDragStart = (item: PlannerDayItemDTO) => {
    setDragDayItem(item);
  };

  const handleDayItemDragEnd = () => {
    if (!dragDayItem) {
      return;
    }

    setDragDayItem(null);
    void applyUpdatedItemsOrder();
  };

  // Optimistic reorder that is called frequently during item drag
  // Update state without API request and save it to ref
  const handleReorderDayItems = (items: PlannerDayItemDTO[]) => {
    currentItemsOrder.current = daysItems.map((item) => item.id);
    setDaysItemsAndCache(items, true);
    updatedItemsOrder.current = items.map((item) => item.id);
  };

  const applyUpdatedItemsOrder = async () => {
    const updatedOrder = updatedItemsOrder.current;
    if (!updatedOrder) {
      return;
    }

    // Skip if items order hasn't changed
    const currentOrder = currentItemsOrder.current;
    if (
      currentOrder &&
      currentOrder.length === updatedOrder.length &&
      currentOrder.every((id, index) => id === updatedOrder[index])
    ) {
      return;
    }

    try {
      await reorderPlannerDayItems(updatedOrder);
      currentItemsOrder.current = updatedOrder;
    } catch (error) {
      console.error('Error reordering items:', error);
      showError('Failed to save new order, restoring…');
      await fetchDaysItems();
    }
  };

  const getItemsForDate = (date: Date) => {
    const dateStr = formatDateForAPI(date);
    const items = daysItems.filter((item) => item.day === dateStr);

    if (preferences?.merge_weekends && date.getDay() === 6) {
      // If Saturday and merge_weekends is true, also include Sunday's items
      const sunday = getNextDay(date);
      const sundayStr = formatDateForAPI(sunday);
      const sundayItems = daysItems.filter((item) => item.day === sundayStr);
      return [...items, ...sundayItems];
    }

    return items;
  };

  // Fetch items when selected date changes
  useEffect(() => {
    activeRange.current = cacheKey;
    setDaysItems(plannerDaysCache.get(cacheKey) ?? []);
    void fetchDaysItems();
  }, [cacheKey, fetchDaysItems]);

  // Abort pending requests on unmount
  useEffect(
    () => () => {
      daysAbortControllerRef.current?.abort();
    },
    [],
  );

  useEffect(() => {
    const refreshClock = () => {
      if (!document.hidden) {
        setNow(Date.now());
      }
    };
    const timer = window.setInterval(refreshClock, CLOCK_REFRESH_MS);
    document.addEventListener('visibilitychange', refreshClock);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshClock);
    };
  }, []);

  // Refresh listener
  useEffect(() => {
    const handler = () => {
      void fetchDaysItems();
    };
    window.addEventListener(REFRESH_EVENT, handler);
    return () => {
      window.removeEventListener(REFRESH_EVENT, handler);
    };
  }, [fetchDaysItems]);

  return {
    now,
    daysItems,
    isDaysRefreshing,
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
  };
};
