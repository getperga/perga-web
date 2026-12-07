import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Clock } from 'lucide-react';

import { Link } from 'react-router-dom';

import type { PreferencesUpdateDTO, WeekStartDayDTO } from '@api/preferences';
import { updatePreferences } from '@api/preferences';
import type { PlannerAgendaDTO } from '@api/planner';
import { Icon } from '@common/components/Icon';
import { Toggle, ToggleOption } from '@common/components/Toggle';
import { useAuth } from '@common/contexts/auth/useAuth';
import { useToast } from '@common/contexts/toast/useToast';
import { useIsMobile } from '@common/hooks/useIsMobile';
import { useSettingsAgendas } from '@planner/hooks/useSettingsAgendas';
import AgendaLine from '@settings/components/SettingsPlanner/AgendaLine/AgendaLine';

export const SettingsPlanner: React.FC = () => {
  const isMobile = useIsMobile();
  const { user, preferences, fetchUser } = useAuth();
  const { showToast, showError } = useToast();
  const {
    settingsAgendas,
    handleCreateAgenda,
    handleUpdateAgenda,
    handleDeleteAgenda,
    handleReorderAgendas,
  } = useSettingsAgendas();

  const [weekStartDay, setWeekStartDay] = useState<WeekStartDayDTO>('monday');
  const [mergeWeekends, setMergeWeekends] = useState(false);
  const [isPlannerDigestEnabled, setIsDigestEnabled] = useState(false);
  const [plannerDigestTime, setplannerDigestTime] = useState('');
  const digestTimeRef = useRef<HTMLInputElement>(null);
  const [isHelpVisible, setIsHelpVisible] = useState(false);
  const helpId = useId();
  const isEmailAvailable = preferences?.is_email_available === true;
  const hasTimezone = Boolean(preferences?.timezone);
  const isDigestUnavailable = !isEmailAvailable || !hasTimezone;
  const hasPlannerDigestChanges =
    Boolean(preferences) &&
    (isPlannerDigestEnabled !== preferences?.is_planner_digest_enabled ||
      plannerDigestTime !== preferences?.planner_digest_time.slice(0, 5));
  const isSaveUnavailable = isPlannerDigestEnabled && isDigestUnavailable && hasPlannerDigestChanges;
  const [isUpdatingSettings, setIsUpdatingSettings] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);

  useEffect(() => {
    if (preferences) {
      setWeekStartDay(preferences.week_start_day);
      setMergeWeekends(preferences.merge_weekends);
      setIsDigestEnabled(preferences.is_planner_digest_enabled);
      setplannerDigestTime(preferences.planner_digest_time.slice(0, 5));
    }
  }, [preferences]);

  useEffect(() => {
    if (preferences) {
      const hasFieldChanges =
        weekStartDay !== preferences.week_start_day ||
        mergeWeekends !== preferences.merge_weekends ||
        hasPlannerDigestChanges;

      setHasChanges(hasFieldChanges);
    }
  }, [preferences, weekStartDay, mergeWeekends, hasPlannerDigestChanges]);

  const handlePlannerSettingsUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!preferences || isUpdatingSettings || isSaveUnavailable) {
      return;
    }

    try {
      setIsUpdatingSettings(true);

      const settingsData: PreferencesUpdateDTO = {
        week_start_day: weekStartDay !== preferences?.week_start_day ? weekStartDay : undefined,
        merge_weekends: mergeWeekends !== preferences.merge_weekends ? mergeWeekends : undefined,
        is_planner_digest_enabled:
          isPlannerDigestEnabled !== preferences.is_planner_digest_enabled ? isPlannerDigestEnabled : undefined,
        planner_digest_time:
          plannerDigestTime !== preferences.planner_digest_time.slice(0, 5) ? plannerDigestTime : undefined,
      };

      if (Object.values(settingsData).some((value) => value !== undefined)) {
        await updatePreferences(settingsData);
        showToast('Planner settings updated successfully', 'success');
        await fetchUser();
      } else {
        showError('No changes to update.');
      }
    } catch (err) {
      showError('Failed to update planner settings. Please try again.');
      console.error('Error updating planner settings:', err);
    } finally {
      setIsUpdatingSettings(false);
    }
  };

  const weekStartDayOptions = useMemo<ToggleOption<WeekStartDayDTO>[]>(
    () => [
      { value: 'sunday', label: 'Sunday' },
      { value: 'monday', label: 'Monday' },
    ],
    [],
  );

  const [showArchived, setShowArchived] = useState(false);

  const emptyAgendaLine: PlannerAgendaDTO = {
    id: -1,
    name: '',
    agenda_type: 'custom',
    index: -1,
    todo_items_cnt: 0,
    completed_items_cnt: 0,
  };

  const handleEmptyAgendaLineEdit = (_agendaId: number, changes: { name?: string }) => {
    if (changes.name?.trim()) {
      void handleCreateAgenda(changes.name);
    }
  };

  const confirmAndDelete = (agendaId: number) => {
    if (window.confirm('Delete this agenda? This cannot be undone.')) {
      void handleDeleteAgenda(agendaId);
    }
  };

  // Local view state for optimistic drag-and-drop reorder without spamming API
  const [agendasView, setAgendasView] = useState<PlannerAgendaDTO[]>(settingsAgendas);
  const draggingAgendaRef = useRef<PlannerAgendaDTO | null>(null);
  const initialOrderRef = useRef<number[] | null>(null);

  // Keep local view in sync with server when not dragging
  useEffect(() => {
    if (!draggingAgendaRef.current) {
      setAgendasView(settingsAgendas);
      initialOrderRef.current = settingsAgendas.map((agenda) => agenda.id);
    }
  }, [settingsAgendas]);

  const handleDragStart = (agenda: PlannerAgendaDTO) => {
    draggingAgendaRef.current = agenda;
    initialOrderRef.current = agendasView.map((agenda) => agenda.id);
  };

  const handleDragOverAgenda = (target: PlannerAgendaDTO) => {
    const dragging = draggingAgendaRef.current;
    if (!dragging || dragging.id === target.id) {
      return;
    }

    setAgendasView((prev) => {
      const current = [...prev];
      const fromIndex = current.findIndex((agenda) => agenda.id === dragging.id);
      const toIndex = current.findIndex((agenda) => agenda.id === target.id);
      if (fromIndex === -1 || toIndex === -1 || fromIndex === toIndex) {
        return prev;
      }

      const updated = [...current];
      const [moved] = updated.splice(fromIndex, 1);
      updated.splice(toIndex, 0, moved);
      return updated;
    });
  };

  const handleDragEnd = () => {
    const updatedOrder = agendasView.map((agenda) => agenda.id);
    const initialOrder = initialOrderRef.current;
    draggingAgendaRef.current = null;

    if (
      initialOrder &&
      (initialOrder.length !== updatedOrder.length ||
        !initialOrder.every((id, idx) => id === updatedOrder[idx]))
    ) {
      void handleReorderAgendas(agendasView);
    } else {
      // ensure we reflect latest server order
      setAgendasView(settingsAgendas);
    }
  };

  return (
    <div className="flex flex-col gap-10 w-full md:max-w-2/5">
      <form onSubmit={handlePlannerSettingsUpdate}>
        <fieldset className="border border-gray-400 rounded p-8">
          <legend className="px-2 text-text-main">Preferences</legend>

          <div className="flex flex-col md:flex-row md:items-center justify-between mt-4 mb-6 gap-4">
            <h4 className="text-text-main text-sm font-medium">Week Starts On</h4>

            <Toggle
              options={weekStartDayOptions}
              value={weekStartDay}
              onChange={setWeekStartDay}
              orientation={isMobile ? 'vertical' : 'horizontal'}
            />
          </div>

          <div className="flex items-center justify-between mt-8 mb-6">
            <label htmlFor="mergeWeekends" className="text-text-main text-sm font-medium">
              Merge Weekends
            </label>

            <input
              id="mergeWeekends"
              type="checkbox"
              checked={mergeWeekends}
              onChange={(event) => setMergeWeekends(event.target.checked)}
              className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
            />
          </div>

          {isEmailAvailable && (
            <div className="mt-8 mb-6">
              <div className="flex items-center justify-between gap-4 mb-5">
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="planner-digest-enabled"
                    className="text-sm text-text-main font-medium"
                  >
                    Planner Digest
                  </label>
                  <span
                    className="relative inline-flex"
                    onMouseEnter={() => {
                      setIsHelpVisible(true);
                    }}
                    onMouseLeave={() => {
                      setIsHelpVisible(false);
                    }}
                  >
                    <button
                      type="button"
                      aria-label="About Planner Digest"
                      aria-describedby={isHelpVisible ? helpId : undefined}
                      onFocus={() => {
                        setIsHelpVisible(true);
                      }}
                      onBlur={() => {
                        setIsHelpVisible(false);
                      }}
                      onClick={() => {
                        setIsHelpVisible(true);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Escape') {
                          setIsHelpVisible(false);
                        }
                      }}
                      className="text-text-muted hover:text-text-main rounded focus-visible:outline-2 focus-visible:outline-blue-500"
                    >
                      <Icon name="question" size={18} />
                    </button>
                    {isHelpVisible && (
                      <span
                        id={helpId}
                        role="tooltip"
                        className="absolute -left-24 bottom-full z-20 mb-2 w-60 rounded border border-border-main bg-bg-main p-3 text-sm text-text-main shadow-lg"
                      >
                        Receive your daily plan by email at the selected local time, including
                        weekends and days with no tasks. Sent to {user?.email}.
                      </span>
                    )}
                  </span>
                </div>
                <input
                  id="planner-digest-enabled"
                  type="checkbox"
                  checked={isPlannerDigestEnabled}
                  disabled={
                    !preferences ||
                    isUpdatingSettings ||
                    (!isPlannerDigestEnabled && isDigestUnavailable)
                  }
                  onChange={(event) => {
                    setIsDigestEnabled(event.target.checked);
                  }}
                  className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                />
              </div>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <label htmlFor="planner-digest-time" className="text-sm text-text-main">
                  Planner digest time
                </label>
                <div className="relative">
                  <input
                    id="planner-digest-time"
                    ref={digestTimeRef}
                    type="time"
                    required
                    step={60}
                    value={plannerDigestTime}
                    disabled={!isPlannerDigestEnabled || isDigestUnavailable || isUpdatingSettings}
                    onChange={(event) => {
                      setplannerDigestTime(event.target.value);
                    }}
                    className="w-full border border-border-main rounded bg-bg-main py-1.5 px-2 text-text-main text-sm scheme-light dark:scheme-dark [&::-webkit-calendar-picker-indicator]:opacity-0"
                  />
                  <button
                    type="button"
                    aria-label="Choose digest time"
                    disabled={!isPlannerDigestEnabled || isDigestUnavailable || isUpdatingSettings}
                    onClick={() => {
                      const input = digestTimeRef.current;
                      if (!input) {
                        return;
                      }

                      if (input.showPicker) {
                        input.showPicker();
                        return;
                      }

                      input.focus();
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-text-muted rounded focus-visible:outline-2 focus-visible:outline-blue-500"
                  >
                    <Clock size={16} aria-hidden="true" />
                  </button>
                </div>
              </div>
              <p className="text-sm text-text-muted mt-3">
                Timezone: {preferences?.timezone ?? 'not set'}.{' '}
                <Link to="/settings/general/#timezone" className="text-blue-500 underline">
                  {hasTimezone ? 'Change timezone' : 'Choose timezone'}
                </Link>
              </p>
            </div>
          )}

          <div className="flex">
            <button
              type="submit"
              disabled={isUpdatingSettings || !hasChanges || isSaveUnavailable}
              className={`${hasChanges && !isSaveUnavailable ? 'bg-blue-500 hover:bg-blue-700' : 'bg-gray-400 cursor-not-allowed'}
                              text-white font-medium py-1.5 px-8 rounded focus:outline-none focus:shadow-outline 
                                text-sm`}
            >
              {isUpdatingSettings ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </fieldset>
      </form>

      <fieldset className="border border-gray-400 rounded p-8">
        <legend className="px-2 text-text-main">Agendas</legend>

        <p className="text-sm text-text-muted mb-10">
          Create and manage custom agendas to organize your tasks. A&nbsp;monthly agenda is created
          automatically for each month.
        </p>

        <div className="flex items-center justify-end mb-3">
          <button
            type="button"
            onClick={() => setShowArchived((prev) => !prev)}
            className="text-sm text-text-main hover:underline focus:outline-none focus-visible:ring-2
                           focus-visible:ring-gray-400"
          >
            <span className="inline-flex items-center gap-1">
              <Icon name="filter" size={16} className="h-4 w-4" />
              <span className="grid">
                <span
                  className={`col-start-1 row-start-1 ${showArchived ? 'opacity-0' : 'opacity-100'}`}
                  aria-hidden={showArchived}
                >
                  Show archived
                </span>
                <span
                  className={`col-start-1 row-start-1 ${showArchived ? 'opacity-100' : 'opacity-0'}`}
                  aria-hidden={!showArchived}
                >
                  Hide archived
                </span>
              </span>
            </span>
          </button>
        </div>

        <div className="space-y-1">
          {agendasView
            .filter((agenda) => agenda.agenda_type === 'custom')
            .map((agenda: PlannerAgendaDTO) => (
              <div key={agenda.id}>
                <AgendaLine
                  agenda={agenda}
                  onUpdateAgenda={handleUpdateAgenda}
                  onDeleteAgenda={confirmAndDelete}
                  onDragStart={handleDragStart}
                  onDragEnd={handleDragEnd}
                  onDragOverAgenda={handleDragOverAgenda}
                />
              </div>
            ))}
          {showArchived &&
            agendasView
              .filter((agenda) => agenda.agenda_type === 'archived')
              .map((agenda: PlannerAgendaDTO) => (
                <div key={agenda.id}>
                  <AgendaLine
                    agenda={agenda}
                    onUpdateAgenda={handleUpdateAgenda}
                    onDeleteAgenda={confirmAndDelete}
                    onDragStart={handleDragStart}
                    onDragEnd={handleDragEnd}
                    onDragOverAgenda={handleDragOverAgenda}
                  />
                </div>
              ))}

          <AgendaLine agenda={emptyAgendaLine} onUpdateAgenda={handleEmptyAgendaLineEdit} />
        </div>
      </fieldset>
    </div>
  );
};
