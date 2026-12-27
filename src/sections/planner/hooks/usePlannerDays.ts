import { useState, useEffect, useLayoutEffect, useCallback, useMemo, useRef } from 'react';

import type {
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

const orderVisibleItems = (items: PlannerDayItemDTO[], orderedIds: number[]) => {
  // keep refreshed item data and leave unrelated items in their current positions
  const itemsById = new Map(
    items.map((item) => {
      return [item.id, item] as const;
    }),
  );
  const orderedItems: PlannerDayItemDTO[] = [];
  for (const id of orderedIds) {
    const item = itemsById.get(id);
    if (item) {
      orderedItems.push(item);
    }
  }
  const reorderedIds = new Set(orderedIds);
  let nextIndex = 0;
  return items.map((item) => {
    return reorderedIds.has(item.id) ? orderedItems[nextIndex++] : item;
  });
};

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
  const currentItemsRef = useRef(daysItems);
  const [now, setNow] = useState(Date.now);
  const [isDaysRefreshing, setIsDaysRefreshing] = useState(false);
  const [dragDayItem, setDragDayItem] = useState<PlannerDayItemDTO | null>(null);
  const daysAbortControllerRef = useRef<AbortController | null>(null);
  const isMounted = useRef(false);

  useLayoutEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
      daysAbortControllerRef.current?.abort();
    };
  }, []);

  const updatesById = useRef(new Map<number, Promise<void>>());
  const mutationVersion = useRef(0);
  const { showError } = useToast();

  // Reorder management refs (for optimistic reorder + single API request)
  const reorderVersion = useRef(0);
  const currentItemsOrder = useRef<number[] | null>(null);
  const updatedItemsOrder = useRef<number[] | null>(null);

  const replaceRangeItems = useCallback((key: string, items: PlannerDayItemDTO[]) => {
    currentItemsRef.current = items;
    plannerDaysCache.set(key, items);
    setDaysItems(items);
  }, []);

  // fetch items for PLANNER_DAYS_COUNT days starting from selected date
  const fetchDaysItems = useCallback(async () => {
    if (!isMounted.current) {
      return;
    }
    daysAbortControllerRef.current?.abort();

    const requestController = new AbortController();
    daysAbortControllerRef.current = requestController;
    setIsDaysRefreshing(true);

    try {
      while (!requestController.signal.aborted) {
        const version = mutationVersion.current;
        const response = await getItemsByRange(
          selectedDateStr,
          PLANNER_DAYS_COUNT,
          requestController.signal,
        );
        if (requestController.signal.aborted) {
          return;
        }
        // a local change can invalidate the first load before the rest of the range is visible
        if (version !== mutationVersion.current) {
          continue;
        }
        const items = Object.values(response.data).flat();
        replaceRangeItems(cacheKey, items);
        return;
      }
    } catch (error) {
      if (!requestController.signal.aborted) {
        console.error('Error fetching all days:', error);
      }
    } finally {
      if (isMounted.current && daysAbortControllerRef.current === requestController) {
        setIsDaysRefreshing(false);
      }
    }
  }, [selectedDateStr, cacheKey, replaceRangeItems]);

  const range = useMemo(() => {
    const endDate = new Date(selectedDate);
    endDate.setDate(endDate.getDate() + PLANNER_DAYS_COUNT);
    const endDay = formatDateForAPI(endDate);
    return {
      cacheKey,
      userEmail: user?.email,
      fetchDaysItems,
      includesDay: (day: string) => {
        return day >= selectedDateStr && day < endDay;
      },
    };
  }, [cacheKey, selectedDate, selectedDateStr, user?.email, fetchDaysItems]);
  const activeRange = useRef(range);
  useEffect(() => {
    activeRange.current = range;
  }, [range]);

  const applyDayItemsChange = (
    updateItems: (
      items: PlannerDayItemDTO[],
      includesDay: typeof range.includesDay,
    ) => PlannerDayItemDTO[],
  ) => {
    const currentRange = activeRange.current;
    if (!isMounted.current || currentRange.userEmail !== user?.email) {
      return;
    }
    mutationVersion.current++;
    plannerDaysCache.deleteAllExcept(currentRange.cacheKey);
    const updatedItems = updateItems(currentItemsRef.current, currentRange.includesDay);
    replaceRangeItems(currentRange.cacheKey, updatedItems);
  };

  const applyCreatedItem = (createdItem: PlannerDayItemDTO, snoozedItemId?: number) => {
    applyDayItemsChange((items, includesDay) => {
      const hasCreatedItem = items.some((item) => {
        return item.id === createdItem.id;
      });
      if (hasCreatedItem) {
        return items;
      }

      const updatedItems =
        snoozedItemId === undefined
          ? items
          : items.map((item): PlannerDayItemDTO => {
              if (item.id !== snoozedItemId) {
                return item;
              }
              return { ...item, state: 'snoozed', reminder_time: null, is_reminder_sent: false };
            });
      return includesDay(createdItem.day) ? [...updatedItems, createdItem] : updatedItems;
    });
  };

  const handleAddDayItem = async (date: Date, itemContent: PlannerItemContentDTO) => {
    if (!itemContent.text.trim()) {
      return;
    }

    try {
      const response = await createPlannerDayItem({
        ...itemContent,
        day: formatDateForAPI(date),
      });
      applyCreatedItem(response.data);
    } catch (error) {
      console.error('Error adding day item:', error);
      showError('Failed to add item, please try again');
    }
  };

  const handleDeleteDayItem = async (id: number) => {
    try {
      await deletePlannerDayItem(id);
      applyDayItemsChange((items) => {
        return items.filter((item) => {
          return item.id !== id;
        });
      });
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
        applyDayItemsChange((items) => {
          return items.map((item) => {
            return item.id === itemId ? { ...item, ...changes } : item;
          });
        });
      }
      try {
        const { data } = await updatePlannerDayItem(itemId, changes);
        applyDayItemsChange((items, includesDay) => {
          if (!includesDay(data.day)) {
            return items.filter((item) => {
              return item.id !== itemId;
            });
          }
          const hasItem = items.some((item) => {
            return item.id === itemId;
          });
          if (!hasItem) {
            return changes.day ? [...items, data] : items;
          }
          return items.map((item) => {
            return item.id === itemId ? data : item;
          });
        });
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
        if (activeRange.current.cacheKey === cacheKey) {
          if (previousItem && !isReminderUpdate && !previousUpdate) {
            applyDayItemsChange((items) => {
              return items.map((item) => {
                return item.id === itemId ? previousItem : item;
              });
            });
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

      applyCreatedItem(response.data);
    } catch (error) {
      console.error('Error copying day item:', error);
    }
  };

  const handleSnoozeDayItem = async (itemId: number, day: Date) => {
    try {
      await updatesById.current.get(itemId);
      const response = await snoozePlannerDayItem(itemId, formatDateForAPI(day));

      applyCreatedItem(response.data, itemId);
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
    reorderVersion.current++;
    updatedItemsOrder.current = null;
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
    if (activeRange.current.cacheKey !== cacheKey) {
      return;
    }
    currentItemsOrder.current = daysItems.map((item) => {
      return item.id;
    });
    const orderedIds = items.map((item) => {
      return item.id;
    });
    updatedItemsOrder.current = orderedIds;
    applyDayItemsChange((currentItems) => {
      return orderVisibleItems(currentItems, orderedIds);
    });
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

    const version = reorderVersion.current;
    try {
      await reorderPlannerDayItems(updatedOrder);
      if (version !== reorderVersion.current) {
        return;
      }
      currentItemsOrder.current = updatedOrder;
      applyDayItemsChange((items) => {
        return orderVisibleItems(items, updatedOrder);
      });
    } catch (error) {
      const currentRange = activeRange.current;
      if (version !== reorderVersion.current || currentRange.userEmail !== user?.email) {
        return;
      }
      console.error('Error reordering items:', error);
      showError('Failed to save new order, restoring…');
      await currentRange.fetchDaysItems();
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
    currentItemsRef.current = plannerDaysCache.get(cacheKey) ?? [];
    setDaysItems(currentItemsRef.current);
    void fetchDaysItems();
  }, [cacheKey, fetchDaysItems]);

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
