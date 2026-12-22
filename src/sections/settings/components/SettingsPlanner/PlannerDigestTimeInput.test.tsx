import '@testing-library/jest-dom/vitest';
import { useState } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';

import { PlannerDigestTimeInput } from './PlannerDigestTimeInput';

const TimeField = () => {
  const [time, setTime] = useState('08:37');
  return (
    <>
      <label htmlFor="time">Planner digest time</label>
      <PlannerDigestTimeInput id="time" value={time} disabled={false} onChange={setTime} />
    </>
  );
};

it('keeps the minute when changing hours and closes after picking a minute', async () => {
  const user = userEvent.setup();
  render(<TimeField />);
  const field = screen.getByLabelText('Planner digest time');
  await user.click(screen.getByRole('button'));
  const hours = within(screen.getByRole('radiogroup', { name: 'Hours' }));
  const minutes = within(screen.getByRole('radiogroup', { name: 'Minutes' }));
  expect(minutes.getByLabelText('37')).toBeChecked();
  await user.click(hours.getByLabelText('00'));
  expect(field).toHaveValue('00:37');
  await user.click(minutes.getByLabelText('59'));
  expect(field).toHaveValue('00:59');
  expect(screen.queryByRole('radiogroup')).toBeNull();
});

it('allows keyboard selection and returns focus on Escape', async () => {
  const user = userEvent.setup();
  render(<TimeField />);
  const trigger = screen.getByRole('button');
  await user.click(trigger);
  await user.tab();
  await user.keyboard('{ArrowDown}{Escape}');
  expect(screen.getByLabelText('Planner digest time')).toHaveValue('09:37');
  expect(trigger).toHaveFocus();
  expect(trigger).toHaveAttribute('aria-expanded', 'false');
});
