import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { PlannerDayItemDTO } from '@api/planner';

import PlannerDayItem from './PlannerDayItem';
import { getReminderInstant, ReminderClock } from './reminderTime';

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
  await user.click(screen.getByText('18:00'));
  expect(time).toHaveValue('18:00');
  expect(update).not.toHaveBeenCalled();
  fireEvent.change(time, { target: { value: '18:15' } });
  await user.click(time);
  await user.keyboard('{Enter}');
  expect(update).toHaveBeenCalledWith(1, { reminder_time: '18:15' });
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('keeps the original badge and the edited value on failure, then removes it', async () => {
  const user = userEvent.setup();
  const update = vi.fn().mockRejectedValueOnce(new Error('offline'));
  render(
    <ReminderClock.Provider value={clock}>
      <PlannerDayItem
        item={{ ...plannerItem, day: '2026-01-03', reminder_time: '14:00' }}
        onUpdateItem={update}
      />
    </ReminderClock.Provider>,
  );
  await user.click(screen.getByText('14:00'));
  expect(screen.getByText('09:00')).toBeDisabled();
  await user.click(screen.getByText('13:00'));
  await user.click(screen.getByText('Save'));
  expect(await screen.findByRole('alert')).toHaveTextContent('connection');
  expect(screen.getByLabelText('Today')).toHaveValue('13:00');
  expect(screen.getByText('14:00')).toBeVisible();
  await user.click(screen.getByText('Remove'));
  expect(update).toHaveBeenLastCalledWith(1, { reminder_time: null });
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

it('links to the timezone setting when the profile has no timezone', async () => {
  const user = userEvent.setup();
  render(
    <ReminderClock.Provider value={{ ...clock, timezone: '' }}>
      <PlannerDayItem item={plannerItem} onUpdateItem={vi.fn()} />
    </ReminderClock.Provider>,
  );
  await user.click(screen.getByLabelText('Remind me'));
  expect(screen.getByRole('link')).toHaveAttribute('href', '/settings/general/#timezone');
  expect(screen.queryByText('Set reminder')).toBeNull();
});
