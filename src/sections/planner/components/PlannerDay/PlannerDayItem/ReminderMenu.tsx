import { useContext, useId, useLayoutEffect, useRef, useState } from 'react';
import { isAxiosError } from 'axios';
import { X } from 'lucide-react';

import type { PlannerDayItemDTO } from '@api/planner';
import { TimeInput } from '@common/components/TimeInput';

import {
  formatLocalMinute,
  getActiveReminderTime,
  getReminderDateLabel,
  getReminderInstant,
  ReminderClock,
} from './reminderTime';

const FUTURE_DAY_QUICK_TIMES = ['09:00', '13:00', '18:00'];
const TODAY_OFFSETS_MINUTES = [60, 90, 120];
const EDGE_GAP = 8;
const MINUTE_MS = 60_000;

const getQuickTimes = (day: string, today: string, now: number, timezone: string) => {
  if (day !== today) {
    return FUTURE_DAY_QUICK_TIMES.filter((time) => {
      return !!getReminderInstant(day, time, timezone);
    });
  }

  const currentMinute = Math.floor(now / MINUTE_MS) * MINUTE_MS;
  const times: string[] = [];
  for (const minutes of TODAY_OFFSETS_MINUTES) {
    const target = currentMinute + minutes * MINUTE_MS;
    const localMinute = formatLocalMinute(target, timezone);
    if (!localMinute.startsWith(day)) {
      continue;
    }
    const time = localMinute.slice(-5);
    const instant = getReminderInstant(day, time, timezone);
    if (instant?.timestamp === target) {
      times.push(time);
    }
  }
  return times;
};

interface ReminderMenuProps {
  item: PlannerDayItemDTO;
  anchor: HTMLElement;
  onSave: (time: string | null) => void | Promise<void>;
  onClose: () => void;
}

export const ReminderMenu = ({ item, anchor, onSave, onClose }: ReminderMenuProps) => {
  const { now, timezone, isEmailAvailable } = useContext(ReminderClock);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputId = useId();
  const reminderTime = getActiveReminderTime(item);
  const [time, setTime] = useState(reminderTime ?? '');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const systemZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const today = formatLocalMinute(now, timezone || systemZone).slice(0, 10);
  const nextMinute = formatLocalMinute(now + MINUTE_MS, timezone || systemZone);
  const instant = timezone && getReminderInstant(item.day, time, timezone);
  const isFuture = !!instant && instant.timestamp > now;
  const hasTimeLeft = item.day >= nextMinute.slice(0, 10);
  const canSchedule = isEmailAvailable && !!timezone && hasTimeLeft;
  const minTime = item.day === today ? nextMinute.slice(-5) : undefined;
  const quickTimes = canSchedule ? getQuickTimes(item.day, today, now, timezone) : [];
  const isEditing = !!reminderTime;

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    dialog.showModal();
    const positionDialog = () => {
      const rect = anchor.getBoundingClientRect();
      const left = Math.min(
        rect.right - dialog.offsetWidth,
        window.innerWidth - dialog.offsetWidth - EDGE_GAP,
      );
      const bottomLimit = window.innerHeight - dialog.offsetHeight - EDGE_GAP;
      const top =
        rect.bottom + EDGE_GAP <= bottomLimit
          ? rect.bottom + EDGE_GAP
          : rect.top - dialog.offsetHeight - EDGE_GAP;
      dialog.style.left = Math.max(EDGE_GAP, left) + 'px';
      dialog.style.top = Math.max(EDGE_GAP, Math.min(top, bottomLimit)) + 'px';
    };
    positionDialog();
    const observer = new ResizeObserver(positionDialog);
    observer.observe(dialog);
    window.addEventListener('resize', positionDialog);
    dialog.querySelector('input')?.focus();
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', positionDialog);
      dialog.close();
    };
  }, [anchor]);

  const saveReminder = async (value: string | null) => {
    if (isSaving || (value !== null && (!canSchedule || !isFuture))) {
      return;
    }
    setIsSaving(true);
    try {
      await onSave(value);
      onClose();
    } catch (requestError) {
      const detail = isAxiosError(requestError) && requestError.response?.data?.detail;
      setError(
        typeof detail === 'string'
          ? detail
          : 'Could not confirm the reminder. Check your connection and try again.',
      );
      setIsSaving(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={inputId + '-title'}
      className="fixed inset-auto m-0 max-h-[calc(100dvh-1rem)] w-80 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-xl border border-border-main bg-bg-main text-sm text-text-main shadow-xl backdrop:bg-transparent"
      onCancel={(event) => {
        event.preventDefault();
        if (!isSaving) {
          onClose();
        }
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && !isSaving) {
          onClose();
        }
      }}
    >
      <form
        className="space-y-4 p-4"
        onSubmit={(event) => {
          event.preventDefault();
          void saveReminder(time);
        }}
      >
        <div className="flex items-center justify-between">
          <strong id={inputId + '-title'}>Remind me by email</strong>
          <button
            type="button"
            aria-label="Close"
            disabled={isSaving}
            onClick={onClose}
            className="rounded p-1 hover:bg-bg-hover"
          >
            <X size={18} />
          </button>
        </div>
        {!isEmailAvailable ? (
          <p>Email reminders are unavailable</p>
        ) : !timezone ? (
          <a className="text-link underline" href="/settings/general/#timezone">
            Settings → General → Timezone
          </a>
        ) : !canSchedule ? (
          <p>{item.day < today ? 'This day has passed.' : 'No time left today.'}</p>
        ) : (
          <>
            <div className="flex items-start justify-between gap-2">
              <label className="pt-2" htmlFor={inputId}>
                {getReminderDateLabel(item.day, today)}
              </label>
              <div className="w-36">
                <TimeInput
                  id={inputId}
                  label="Choose reminder time"
                  value={time}
                  disabled={isSaving}
                  isInline
                  min={minTime}
                  onChange={(value) => {
                    setTime(value);
                    setError('');
                  }}
                />
              </div>
            </div>
            {(timezone !== systemZone || (instant && instant.isRepeated)) && (
              <p className="text-text-muted">
                {timezone} {instant && instant.offset}
              </p>
            )}
            <div className="flex gap-2 empty:hidden">
              {quickTimes.map((value) => {
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={time === value}
                    disabled={isSaving}
                    className="flex-1 rounded border border-border-main py-2 hover:bg-bg-hover aria-pressed:bg-bg-hover disabled:opacity-40"
                    onClick={() => {
                      setTime(value);
                      setError('');
                    }}
                  >
                    {value}
                  </button>
                );
              })}
            </div>
            {time && !isFuture && (
              <p role="alert">
                {instant ? 'Choose a future time' : 'This time does not exist in your timezone'}
              </p>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="flex items-center justify-end gap-3">
          {isEditing && (
            <button
              type="button"
              disabled={isSaving}
              className="mr-auto py-2 text-red-500"
              onClick={() => {
                void saveReminder(null);
              }}
            >
              Remove
            </button>
          )}
          {canSchedule && (
            <button
              type="submit"
              disabled={!isFuture || isSaving}
              className="rounded-md bg-blue-600 px-3 py-2 font-medium text-white disabled:opacity-50"
            >
              {isEditing ? 'Save' : 'Set reminder'}
            </button>
          )}
        </div>
      </form>
    </dialog>
  );
};
