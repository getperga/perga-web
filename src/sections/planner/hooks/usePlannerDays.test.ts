import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { PlannerDayItemDTO } from '@api/planner';
import { triggerRefresh } from '@common/events';

import { clearPlannerDaysCache, usePlannerDays } from './usePlannerDays';

const apiMocks = vi.hoisted(() => ({
  getItemsByRange: vi.fn(),
  createItem: vi.fn(),
  updateItem: vi.fn(),
  snoozeItem: vi.fn(),
  copyItem: vi.fn(),
  deleteItem: vi.fn(),
  reorderItems: vi.fn(),
}));

const auth = vi.hoisted(() => {
  return { user: { email: 'first@example.test' } };
});

const preferences = vi.hoisted(() => ({ merge_weekends: false, timezone: 'UTC' }));

vi.mock('@api/planner', () => ({
  getItemsByRange: apiMocks.getItemsByRange,
  createPlannerDayItem: apiMocks.createItem,
  updatePlannerDayItem: apiMocks.updateItem,
  deletePlannerDayItem: apiMocks.deleteItem,
  reorderPlannerDayItems: apiMocks.reorderItems,
  copyPlannerDayItem: apiMocks.copyItem,
  snoozePlannerDayItem: apiMocks.snoozeItem,
}));

vi.mock('@common/contexts/auth/useAuth', () => ({
  useAuth: () => {
    return { user: auth.user, preferences };
  },
}));

vi.mock('@common/contexts/toast/useToast', () => ({
  useToast: () => ({ showError: vi.fn() }),
}));

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
};

describe('usePlannerDays request ordering', () => {
  beforeEach(() => {
    clearPlannerDaysCache();
    vi.clearAllMocks();
    auth.user = { email: 'first@example.test' };
    preferences.merge_weekends = false;
  });

  it('reloads the range when a new item is saved before the first load finishes', async () => {
    const date = new Date(2026, 0, 1);
    const existing = { id: 1, day: '2026-01-01', text: 'Existing', state: 'todo', index: 0 };
    const created = { ...existing, id: 2, text: 'New', index: 1 };
    const initialLoad = deferred<{ data: Record<string, (typeof existing)[]> }>();
    apiMocks.getItemsByRange
      .mockReturnValueOnce(initialLoad.promise)
      .mockResolvedValueOnce({ data: { [existing.day]: [existing, created] } });
    apiMocks.createItem.mockResolvedValueOnce({ data: created });
    const { result } = renderHook(() => {
      return usePlannerDays(date);
    });

    await act(async () => {
      await result.current.handleAddDayItem(date, { text: created.text });
    });
    await act(async () => {
      initialLoad.resolve({ data: { [existing.day]: [existing] } });
    });

    expect(apiMocks.getItemsByRange).toHaveBeenCalledTimes(2);
    expect(result.current.daysItems).toEqual([existing, created]);
    expect(result.current.isDaysRefreshing).toBe(false);
  });

  const sourceItem: PlannerDayItemDTO = {
    id: 1,
    day: '2026-01-01',
    text: 'Dinner',
    state: 'todo',
    index: 0,
    reminder_time: '18:15',
    is_reminder_sent: false,
  };
  const destinationItem = { ...sourceItem, id: 2, day: '2026-01-02' };
  const destinationDate = new Date(2026, 0, 2);

  const renderDays = () => {
    return renderHook(
      (date: Date) => {
        return usePlannerDays(date);
      },
      { initialProps: new Date(2026, 0, 1) },
    );
  };

  it.each(['create', 'copy', 'snooze'] as const)(
    'applies a late %s to the destination range exactly once',
    async (operation) => {
      const pending = deferred<{ data: typeof destinationItem }>();
      const existingItem = { ...destinationItem, id: 3, text: 'Lunch' };
      const saveItem = apiMocks[`${operation}Item`];
      saveItem.mockReturnValueOnce(pending.promise);
      apiMocks.getItemsByRange
        .mockResolvedValueOnce({ data: { [sourceItem.day]: [sourceItem] } })
        .mockResolvedValueOnce({ data: { [destinationItem.day]: [existingItem] } });
      const { result, rerender } = renderDays();
      await waitFor(() => {
        expect(result.current.daysItems).toEqual([sourceItem]);
      });

      const request = startCreation(result.current, operation);
      await waitFor(() => {
        expect(saveItem).toHaveBeenCalledTimes(1);
      });
      rerender(destinationDate);
      await waitFor(() => {
        expect(result.current.daysItems).toEqual([existingItem]);
      });
      await act(async () => {
        pending.resolve({ data: destinationItem });
        await request;
      });

      expect(result.current.daysItems).toEqual([existingItem, destinationItem]);
      expect(apiMocks.getItemsByRange).toHaveBeenCalledTimes(2);
    },
  );

  const startCreation = (
    planner: ReturnType<typeof usePlannerDays>,
    operation: 'create' | 'copy' | 'snooze',
  ) => {
    if (operation === 'create') {
      return planner.handleAddDayItem(destinationDate, { text: destinationItem.text });
    }
    if (operation === 'copy') {
      return planner.handleCopyDayItem(sourceItem.id, destinationDate);
    }
    return planner.handleSnoozeDayItem(sourceItem.id, destinationDate);
  };

  it.each(['create', 'copy', 'snooze'] as const)(
    'preserves the refreshed item when the %s response arrives later',
    async (operation) => {
      const pending = deferred<{ data: typeof destinationItem }>();
      const original =
        operation === 'snooze'
          ? { ...sourceItem, state: 'snoozed', reminder_time: null }
          : sourceItem;
      const refreshedItem = { ...destinationItem, text: 'Updated dinner' };
      const saveItem = apiMocks[`${operation}Item`];
      saveItem.mockReturnValueOnce(pending.promise);
      apiMocks.getItemsByRange
        .mockResolvedValueOnce({ data: { [sourceItem.day]: [sourceItem] } })
        .mockResolvedValueOnce({
          data: { [sourceItem.day]: [original], [destinationItem.day]: [refreshedItem] },
        });
      const { result } = renderDays();
      await waitFor(() => {
        expect(result.current.daysItems).toEqual([sourceItem]);
      });

      const request = startCreation(result.current, operation);
      await waitFor(() => {
        expect(saveItem).toHaveBeenCalledTimes(1);
      });
      await act(async () => {
        triggerRefresh();
      });
      await act(async () => {
        pending.resolve({ data: destinationItem });
        await request;
      });

      expect(result.current.daysItems).toEqual([original, refreshedItem]);
    },
  );

  it.each(['update', 'delete'] as const)(
    'applies a late %s after switching to week view',
    async (operation) => {
      const pending = deferred<unknown>();
      const updatedItem = { ...sourceItem, text: 'Lunch' };
      apiMocks[`${operation}Item`].mockReturnValueOnce(pending.promise);
      apiMocks.getItemsByRange
        .mockResolvedValueOnce({ data: { [sourceItem.day]: [sourceItem] } })
        .mockResolvedValueOnce({
          data: { [sourceItem.day]: [sourceItem], [destinationItem.day]: [destinationItem] },
        });
      const { result, rerender } = renderDays();
      await waitFor(() => {
        expect(result.current.daysItems).toEqual([sourceItem]);
      });
      let request!: Promise<void>;
      act(() => {
        request =
          operation === 'delete'
            ? result.current.handleDeleteDayItem(sourceItem.id)
            : result.current.handleUpdateDayItem(sourceItem.id, { text: updatedItem.text });
      });
      rerender(new Date(2025, 11, 29));
      await waitFor(() => {
        expect(result.current.daysItems).toEqual([sourceItem, destinationItem]);
      });
      await act(async () => {
        pending.resolve({ data: updatedItem });
        await request;
      });
      expect(result.current.daysItems).toEqual(
        operation === 'delete' ? [destinationItem] : [updatedItem, destinationItem],
      );
    },
  );

  it('keeps the new order and fresh data when switching to a week during reorder', async () => {
    const secondItem = { ...sourceItem, id: 3, text: 'Lunch', index: 1 };
    const refreshedItem = { ...secondItem, text: 'Updated lunch' };
    const pending = deferred<unknown>();
    apiMocks.reorderItems.mockReturnValueOnce(pending.promise);
    apiMocks.getItemsByRange
      .mockResolvedValueOnce({ data: { [sourceItem.day]: [sourceItem, secondItem] } })
      .mockResolvedValueOnce({
        data: {
          [sourceItem.day]: [sourceItem, refreshedItem],
          [destinationItem.day]: [destinationItem],
        },
      });
    const { result, rerender } = renderDays();
    await waitFor(() => {
      expect(result.current.daysItems).toEqual([sourceItem, secondItem]);
    });
    act(() => {
      result.current.handleDayItemDragStart(secondItem);
    });
    act(() => {
      result.current.handleReorderDayItems([secondItem, sourceItem]);
    });
    act(() => {
      result.current.handleDayItemDragEnd();
    });
    expect(apiMocks.reorderItems).toHaveBeenCalledWith([3, 1]);
    rerender(new Date(2025, 11, 29));
    await waitFor(() => {
      expect(result.current.daysItems).toEqual([sourceItem, refreshedItem, destinationItem]);
    });
    await act(async () => {
      pending.resolve({});
    });
    expect(result.current.daysItems).toEqual([refreshedItem, sourceItem, destinationItem]);
  });

  it('does not insert late items outside the active range', async () => {
    const pending = deferred<{ data: typeof destinationItem }>();
    const unrelatedItem = { ...sourceItem, day: '2026-01-15', id: 4 };
    apiMocks.copyItem.mockReturnValueOnce(pending.promise);
    apiMocks.getItemsByRange
      .mockResolvedValueOnce({ data: { [sourceItem.day]: [sourceItem] } })
      .mockResolvedValueOnce({ data: { [unrelatedItem.day]: [unrelatedItem] } });
    const { result, rerender } = renderDays();
    await waitFor(() => {
      expect(result.current.daysItems).toEqual([sourceItem]);
    });
    const request = startCreation(result.current, 'copy');
    rerender(new Date(2026, 0, 15));
    await waitFor(() => {
      expect(result.current.daysItems).toEqual([unrelatedItem]);
    });
    await act(async () => {
      pending.resolve({ data: destinationItem });
      await request;
    });
    expect(result.current.daysItems).toEqual([unrelatedItem]);
  });

  it('removes an item moved past the end of the loaded week', async () => {
    const moved = { ...sourceItem, day: '2026-01-08' };
    apiMocks.getItemsByRange.mockResolvedValueOnce({ data: { [sourceItem.day]: [sourceItem] } });
    apiMocks.updateItem.mockResolvedValueOnce({ data: moved });
    const { result } = renderDays();
    await waitFor(() => {
      expect(result.current.daysItems).toEqual([sourceItem]);
    });
    await act(async () => {
      await result.current.handleUpdateDayItem(sourceItem.id, { day: moved.day });
    });
    expect(result.current.daysItems).toEqual([]);
  });

  it('ignores a late response from a previous account', async () => {
    const pending = deferred<{ data: typeof destinationItem }>();
    apiMocks.createItem.mockReturnValueOnce(pending.promise);
    apiMocks.getItemsByRange
      .mockResolvedValueOnce({ data: { [sourceItem.day]: [sourceItem] } })
      .mockResolvedValueOnce({ data: {} });
    const { result, rerender } = renderDays();
    await waitFor(() => {
      expect(result.current.daysItems).toEqual([sourceItem]);
    });
    const request = startCreation(result.current, 'create');
    auth.user = { email: 'second@example.test' };
    rerender(new Date(2026, 0, 1));
    await waitFor(() => {
      expect(result.current.isDaysRefreshing).toBe(false);
    });
    await act(async () => {
      pending.resolve({ data: destinationItem });
      await request;
    });
    expect(result.current.daysItems).toEqual([]);
  });

  it('serializes a reminder behind an unfinished text save', async () => {
    const item = {
      id: 1,
      day: '2026-01-01',
      text: 'old',
      state: 'todo',
      index: 0,
      reminder_time: null,
    };
    const textSave = deferred<{ data: typeof item }>();
    apiMocks.getItemsByRange.mockResolvedValueOnce({ data: { [item.day]: [item] } });
    apiMocks.updateItem.mockReturnValueOnce(textSave.promise).mockResolvedValueOnce({
      data: { ...item, text: 'new', reminder_time: '18:15' },
    });
    const { result } = renderHook(() => {
      return usePlannerDays(new Date(2026, 0, 1));
    });
    await waitFor(() => {
      expect(result.current.daysItems).toHaveLength(1);
    });
    await act(async () => {
      const first = result.current.handleUpdateDayItem(1, { text: 'new' });
      const second = result.current.handleUpdateDayItem(1, { reminder_time: '18:15' });
      expect(apiMocks.updateItem).toHaveBeenCalledTimes(1);
      textSave.resolve({ data: { ...item, text: 'new' } });
      await Promise.all([first, second]);
    });
    expect(result.current.daysItems[0]).toMatchObject({ text: 'new', reminder_time: '18:15' });
  });

  it('updates sent reminders on planner refresh without polling', async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-01-01T18:14:30Z'));
      const item = {
        id: 1,
        day: '2026-01-01',
        state: 'todo',
        reminder_time: '18:15',
        is_reminder_sent: false,
      };
      const pending = { data: { [item.day]: [item] } };
      apiMocks.getItemsByRange
        .mockResolvedValueOnce(pending)
        .mockResolvedValueOnce({ data: { [item.day]: [{ ...item, is_reminder_sent: true }] } });
      const { result } = renderHook(() => {
        return usePlannerDays(new Date(2026, 0, 1));
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(120_000);
      });
      expect(apiMocks.getItemsByRange).toHaveBeenCalledTimes(1);
      expect(result.current.daysItems[0].is_reminder_sent).toBe(false);

      await act(async () => {
        triggerRefresh();
      });
      expect(apiMocks.getItemsByRange).toHaveBeenCalledTimes(2);
      expect(result.current.daysItems[0].is_reminder_sent).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps the reminder time without polling for delivery on return', async () => {
    const item = {
      id: 1,
      day: '2026-01-01',
      text: 'Dinner',
      state: 'todo',
      index: 0,
      reminder_time: '18:15',
    };
    apiMocks.getItemsByRange.mockResolvedValueOnce({ data: { [item.day]: [item] } });
    const { result } = renderHook(() => {
      return usePlannerDays(new Date(2026, 0, 1));
    });
    await waitFor(() => {
      expect(result.current.daysItems[0]?.reminder_time).toBe('18:15');
    });
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(apiMocks.getItemsByRange).toHaveBeenCalledTimes(1);
  });

  it('uses separate preferences to merge weekend items', async () => {
    preferences.merge_weekends = true;
    apiMocks.getItemsByRange.mockResolvedValueOnce({
      data: {
        '2026-01-03': [{ id: 1, day: '2026-01-03', text: 'Saturday', state: 'todo', index: 0 }],
        '2026-01-04': [{ id: 2, day: '2026-01-04', text: 'Sunday', state: 'todo', index: 0 }],
      },
    });
    const saturday = new Date(2026, 0, 3);
    const { result, rerender } = renderHook(() => {
      return usePlannerDays(saturday);
    });
    await waitFor(() => {
      expect(result.current.daysItems).toHaveLength(2);
    });
    expect(
      result.current.getItemsForDate(saturday).map((item) => {
        return item.id;
      }),
    ).toEqual([1, 2]);

    preferences.merge_weekends = false;
    rerender();
    expect(
      result.current.getItemsForDate(saturday).map((item) => {
        return item.id;
      }),
    ).toEqual([1]);
  });

  it('aborts the previous request when the selected range changes', async () => {
    const first = deferred<{ data: Record<string, unknown[]> }>();
    const second = deferred<{ data: Record<string, unknown[]> }>();
    apiMocks.getItemsByRange.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);

    const { result, rerender } = renderHook(({ date }) => usePlannerDays(date), {
      initialProps: { date: new Date(2026, 0, 1) },
    });
    await waitFor(() => expect(apiMocks.getItemsByRange).toHaveBeenCalledTimes(1));

    rerender({ date: new Date(2026, 0, 2) });
    await waitFor(() => expect(apiMocks.getItemsByRange).toHaveBeenCalledTimes(2));
    expect(apiMocks.getItemsByRange.mock.calls[0]?.[2].aborted).toBe(true);
    await act(async () =>
      second.resolve({
        data: {
          '2026-01-02': [{ id: 2, day: '2026-01-02', text: 'new', state: 'todo', index: 0 }],
        },
      }),
    );
    expect(result.current.daysItems.map((item) => item.id)).toEqual([2]);
  });

  it.each(['success', 'failure'])(
    'preserves the newer cache after an unmounted planner receives a late save %s',
    async (outcome) => {
      const savedItem = { ...sourceItem, text: 'Updated dinner' };
      const pendingSave = deferred<void>();
      apiMocks.updateItem.mockImplementationOnce(async () => {
        await pendingSave.promise;
        if (outcome === 'failure') {
          throw new Error('Save failed');
        }
        return { data: savedItem };
      });
      const freshItems = [outcome === 'success' ? savedItem : sourceItem, destinationItem];
      apiMocks.getItemsByRange
        .mockResolvedValueOnce({ data: { [sourceItem.day]: [sourceItem] } })
        .mockResolvedValueOnce({
          data: { [sourceItem.day]: [freshItems[0]], [destinationItem.day]: [destinationItem] },
        });

      const first = renderDays();
      await waitFor(() => {
        expect(first.result.current.daysItems).toEqual([sourceItem]);
      });
      let request!: Promise<void>;
      act(() => {
        request = first.result.current.handleUpdateDayItem(sourceItem.id, { text: savedItem.text });
      });
      first.unmount();

      const second = renderDays();
      await waitFor(() => {
        expect(second.result.current.daysItems).toEqual(freshItems);
      });
      await act(async () => {
        pendingSave.resolve();
        await request;
      });
      expect(apiMocks.getItemsByRange).toHaveBeenCalledTimes(2);
      second.unmount();

      const nextLoad = deferred<unknown>();
      apiMocks.getItemsByRange.mockReturnValueOnce(nextLoad.promise);
      const third = renderDays();
      expect(third.result.current.daysItems).toEqual(freshItems);
      third.unmount();
    },
  );

  it('restores cached items immediately and revalidates them in the background', async () => {
    const freshResponse = deferred<{ data: Record<string, unknown[]> }>();
    apiMocks.getItemsByRange
      .mockResolvedValueOnce({
        data: {
          '2026-01-01': [{ id: 1, day: '2026-01-01', text: 'cached', state: 'todo', index: 0 }],
        },
      })
      .mockReturnValueOnce(freshResponse.promise);

    const firstRender = renderHook(() => usePlannerDays(new Date(2026, 0, 1)));
    await waitFor(() => expect(firstRender.result.current.daysItems[0]?.id).toBe(1));
    firstRender.unmount();

    const secondRender = renderHook(() => usePlannerDays(new Date(2026, 0, 1)));
    expect(secondRender.result.current.daysItems[0]?.id).toBe(1);
    await waitFor(() => expect(apiMocks.getItemsByRange).toHaveBeenCalledTimes(2));
    expect(secondRender.result.current.isDaysRefreshing).toBe(true);

    await act(async () =>
      freshResponse.resolve({
        data: {
          '2026-01-01': [{ id: 2, day: '2026-01-01', text: 'fresh', state: 'todo', index: 0 }],
        },
      }),
    );
    expect(secondRender.result.current.daysItems[0]?.id).toBe(2);
    expect(secondRender.result.current.isDaysRefreshing).toBe(false);
  });
});
