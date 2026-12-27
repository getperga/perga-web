import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { triggerRefresh } from '@common/events';

import { clearPlannerDaysCache, usePlannerDays } from './usePlannerDays';

const apiMocks = vi.hoisted(() => ({
  getItemsByRange: vi.fn(),
  updateItem: vi.fn(),
}));

const preferences = vi.hoisted(() => ({ merge_weekends: false, timezone: 'UTC' }));

vi.mock('@api/planner', () => ({
  getItemsByRange: apiMocks.getItemsByRange,
  createPlannerDayItem: vi.fn(),
  updatePlannerDayItem: apiMocks.updateItem,
  deletePlannerDayItem: vi.fn(),
  reorderPlannerDayItems: vi.fn(),
  copyPlannerDayItem: vi.fn(),
  snoozePlannerDayItem: vi.fn(),
}));

vi.mock('@common/contexts/auth/useAuth', () => ({
  useAuth: () => {
    return { user: null, preferences };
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
    preferences.merge_weekends = false;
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
