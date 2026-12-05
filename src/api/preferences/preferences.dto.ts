export type WeekStartDayDTO = 'monday' | 'sunday';

export interface PreferencesDTO {
  timezone: string | null;
  week_start_day: WeekStartDayDTO;
  merge_weekends: boolean;

  is_email_available: boolean;

  is_planner_digest_enabled: boolean;
  planner_digest_time: string;
}

export interface PreferencesUpdateDTO {
  timezone?: string | null;
  week_start_day?: WeekStartDayDTO;
  merge_weekends?: boolean;

  is_planner_digest_enabled?: boolean;
  planner_digest_time?: string;
}
