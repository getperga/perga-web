import { createContext } from 'react';

import type { PlannerDayItemDTO } from '@api/planner';

export const getActiveReminderTime = (item: PlannerDayItemDTO) => {
  return item.is_reminder_sent ? null : item.reminder_time;
};

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

export const ReminderClock = createContext({
  now: Date.now(),
  timezone: '',
  isEmailAvailable: false,
});

export const getSupportedReminderTimezone = (timezone?: string | null) => {
  if (!timezone) {
    return '';
  }

  try {
    new Intl.DateTimeFormat('sv-SE', { timeZone: timezone });
    return timezone;
  } catch (error) {
    if (error instanceof RangeError) {
      return '';
    }
    throw error;
  }
};

export const formatLocalMinute = (timestamp: number, timeZone: string) => {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(timestamp);
};

export const getReminderDateLabel = (day: string, today: string) => {
  if (today === day) {
    return 'Today';
  }
  const dayTimestamp = Date.parse(day);
  if (dayTimestamp - Date.parse(today) === DAY_MS) {
    return 'Tomorrow';
  }
  return new Date(dayTimestamp).toLocaleDateString('en-US', {
    timeZone: 'UTC',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
};

// test both sides of a possible clock change, choosing the earlier matching instant
export const getReminderInstant = (day: string, time: string, timezone: string) => {
  if (!time) {
    return null;
  }

  const localMinute = day + ' ' + time;
  const nominal = Date.parse(day + 'T' + time + ':00Z');
  const candidates = new Set<number>();
  for (const sample of [nominal - DAY_MS, nominal + DAY_MS]) {
    const localSample = formatLocalMinute(sample, timezone);
    const offset = Date.parse(localSample.replace(' ', 'T') + ':00Z') - sample;
    const candidate = nominal - offset;
    if (formatLocalMinute(candidate, timezone) === localMinute) {
      candidates.add(candidate);
    }
  }

  if (!candidates.size) {
    return null;
  }

  const timestamp = Math.min(...candidates);
  const offset = new Intl.DateTimeFormat('en', { timeZone: timezone, timeZoneName: 'longOffset' })
    .formatToParts(timestamp)
    .find((part) => {
      return part.type === 'timeZoneName';
    })?.value;
  return { timestamp, offset, isRepeated: candidates.size > 1 };
};
