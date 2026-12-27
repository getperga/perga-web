import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { PlannerDayItemDTO } from '@api/planner';

import PlannerDayItem from './PlannerDayItem';
import { getReminderInstant, getSupportedReminderTimezone, ReminderClock } from './reminderTime';

const clock = { now: Date.parse('2026-01-03T12:00Z'), timezone: 'UTC', isEmailAvailable: true };
const plannerItem: PlannerDayItemDTO = {
  id: 1,
  text: 'Dinner at 19:00',
  day: '2026-01-04',
  state: 'todo',
  index: 0,
  reminder_time: null,
};

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
afterEach(() => {
  vi.unstubAllGlobals();
});

it('uses the actual Sunday in the compact menu and submits only the reminder', async () => {
  const user = userEvent.setup();
  const update = vi.fn();
  render(
    <ReminderClock.Provider value={clock}>
      <PlannerDayItem item={plannerItem} useCompactActions onUpdateItem={update} />
    </ReminderClock.Provider>,
  );
  await user.click(screen.getByLabelText('Extra actions'));
  await user.click(screen.getByLabelText('Remind me'));
  const time = screen.getByLabelText('Tomorrow');
  expect(screen.getByText('09:00')).toBeVisible();
  expect(screen.getByText('13:00')).toBeVisible();
  await user.click(screen.getByText('18:00'));
  expect(time).toHaveValue('18:00');
  expect(update).not.toHaveBeenCalled();
  fireEvent.change(time, { target: { value: '18:15' } });
  await user.click(time);
  await user.keyboard('{Enter}');
  expect(update).toHaveBeenCalledWith(1, { reminder_time: '18:15' });
  expect(screen.queryByRole('dialog')).toBeNull();
});

it.each([false, true])(
  'hides a sent reminder and allows another one (compact: %s)',
  async (useCompactActions) => {
    const user = userEvent.setup();
    const update = vi.fn();
    const item = {
      ...plannerItem,
      day: '2026-01-03',
      reminder_time: '11:00',
      is_reminder_sent: true,
    };
    const { container } = render(
      <ReminderClock.Provider value={clock}>
        <PlannerDayItem item={item} useCompactActions={useCompactActions} onUpdateItem={update} />
      </ReminderClock.Provider>,
    );
    expect(screen.queryByText('11:00')).toBeNull();
    expect(container.querySelector('[data-reminder]:not([aria-label="Remind me"])')).toBeNull();
    if (useCompactActions) {
      await user.click(screen.getByLabelText('Extra actions'));
    }
    await user.click(screen.getByLabelText('Remind me'));
    expect(screen.queryByText('Remove')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    await user.click(screen.getByText('13:30'));
    await user.click(screen.getByText('Set reminder'));
    expect(update).toHaveBeenCalledWith(1, { reminder_time: '13:30' });
  },
);

it('keeps the original badge and the edited value on failure, then removes it', async () => {
  const user = userEvent.setup();
  const update = vi.fn().mockRejectedValueOnce(new Error('offline'));
  render(
    <ReminderClock.Provider value={clock}>
      <PlannerDayItem
        item={{ ...plannerItem, day: '2026-01-03', reminder_time: '14:05' }}
        onUpdateItem={update}
      />
    </ReminderClock.Provider>,
  );
  await user.click(screen.getByText('14:05'));
  expect(screen.getByText('13:30')).toBeVisible();
  expect(screen.getByText('14:00')).toBeVisible();
  expect(screen.queryByText('18:00')).toBeNull();
  await user.click(screen.getByText('13:00'));
  await user.click(screen.getByText('Save'));
  expect(await screen.findByRole('alert')).toHaveTextContent('connection');
  expect(screen.getByLabelText('Today')).toHaveValue('13:00');
  expect(screen.getByText('14:05')).toBeVisible();
  await user.click(screen.getByText('Remove'));
  expect(update).toHaveBeenLastCalledWith(1, { reminder_time: null });
});

it('offers future shortcuts and lets the user pick a minute after 18:00', async () => {
  const user = userEvent.setup();
  const update = vi.fn();
  const evening = { ...clock, now: Date.parse('2026-01-04T20:10:30Z') };
  render(
    <ReminderClock.Provider value={evening}>
      <PlannerDayItem item={plannerItem} onUpdateItem={update} />
    </ReminderClock.Provider>,
  );
  await user.click(screen.getByLabelText('Remind me'));
  await user.click(screen.getByLabelText('Choose reminder time'));
  const hours = within(screen.getByRole('radiogroup', { name: 'Hours' }));
  const minutes = within(screen.getByRole('radiogroup', { name: 'Minutes' }));
  expect(hours.queryByLabelText('19')).toBeNull();
  expect(minutes.queryByLabelText('10')).toBeNull();
  await user.click(minutes.getByLabelText('11'));
  expect(screen.getByLabelText('Today')).toHaveValue('20:11');
  expect(screen.getByText('21:10')).toBeVisible();
  expect(screen.getByText('22:10')).toBeVisible();
  await user.click(screen.getByText('21:40'));
  await user.click(screen.getByText('Set reminder'));
  expect(update).toHaveBeenCalledWith(1, { reminder_time: '21:40' });
});

it('keeps quick times on the item day just before midnight', async () => {
  const user = userEvent.setup();
  const late = { ...clock, now: Date.parse('2026-01-04T23:58Z') };
  render(
    <ReminderClock.Provider value={late}>
      <PlannerDayItem item={plannerItem} onUpdateItem={vi.fn()} />
    </ReminderClock.Provider>,
  );
  await user.click(screen.getByLabelText('Remind me'));
  expect(screen.queryByRole('button', { pressed: false })).toBeNull();
  await user.click(screen.getByLabelText('Choose reminder time'));
  await user.click(screen.getByLabelText('59'));
  expect(screen.getByLabelText('Today')).toHaveValue('23:59');
});

it('hides actions on older APIs and past dates', () => {
  const { rerender } = render(
    <PlannerDayItem item={{ ...plannerItem, reminder_time: undefined }} onUpdateItem={vi.fn()} />,
  );
  expect(screen.queryByLabelText('Remind me')).toBeNull();
  rerender(<PlannerDayItem item={{ ...plannerItem, day: '2000-01-01' }} onUpdateItem={vi.fn()} />);
  expect(screen.queryByLabelText('Remind me')).toBeNull();
});

it('rejects skipped minutes and shows the first repeated offset', () => {
  expect(getReminderInstant('2026-03-29', '02:30', 'Europe/Berlin')).toBeNull();
  expect(getReminderInstant('2026-10-25', '02:30', 'Europe/Berlin')).toEqual({
    timestamp: Date.parse('2026-10-25T00:30Z'),
    offset: 'GMT+02:00',
    isRepeated: true,
  });
});

it('allows removal while email is unavailable', async () => {
  const user = userEvent.setup();
  const update = vi.fn();
  render(
    <ReminderClock.Provider value={{ ...clock, isEmailAvailable: false }}>
      <PlannerDayItem
        item={{
          ...plannerItem,
          reminder_time: '18:15',
        }}
        onUpdateItem={update}
      />
    </ReminderClock.Provider>,
  );
  await user.click(screen.getByRole('button', { name: '18:15' }));
  expect(screen.getByText('Email reminders are unavailable')).toBeVisible();
  expect(screen.queryByText('Save')).toBeNull();
  await user.click(screen.getByText('Remove'));
  expect(update).toHaveBeenCalledWith(1, { reminder_time: null });
});

it('preserves a supported reminder timezone', () => {
  expect(getSupportedReminderTimezone('Europe/Berlin')).toBe('Europe/Berlin');
});

it.each([null, 'Invalid/Timezone'])(
  'links to settings when the timezone is unavailable (%s)',
  async (savedTimezone) => {
    const timezone = getSupportedReminderTimezone(savedTimezone);
    const user = userEvent.setup();
    render(
      <ReminderClock.Provider value={{ ...clock, timezone }}>
        <PlannerDayItem item={plannerItem} onUpdateItem={vi.fn()} />
      </ReminderClock.Provider>,
    );
    await user.click(screen.getByLabelText('Remind me'));
    expect(screen.getByRole('link')).toHaveAttribute('href', '/settings/general/#timezone');
    expect(screen.queryByText('Set reminder')).toBeNull();
  },
);
