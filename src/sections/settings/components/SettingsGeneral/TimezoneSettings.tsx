import React, { useEffect, useState } from 'react';

import { updatePreferences } from '@api/preferences';
import { useAuth } from '@common/contexts/auth/useAuth';
import { useToast } from '@common/contexts/toast/useToast';

import { TimezoneSelect } from './TimezoneSelect';

const browserTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

export const TimezoneSettings: React.FC = () => {
  const { preferences, fetchUser } = useAuth();
  const { showToast, showError } = useToast();
  const [timezone, setTimezone] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (preferences) {
      setTimezone(preferences.timezone ?? browserTimezone);
    }
  }, [preferences]);

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!preferences) {
      return;
    }

    try {
      // validate before making a request; the API also checks its timezone database
      new Intl.DateTimeFormat('en', { timeZone: timezone });
    } catch {
      showError('Choose a valid timezone, such as Europe/Belgrade.');
      return;
    }

    setIsSaving(true);
    try {
      await updatePreferences({ timezone });
      await fetchUser();
      showToast('Timezone saved', 'success');
    } catch {
      showError('Failed to save timezone. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="mt-5 max-md:scroll-mt-20 md:mt-10" id="timezone">
      <fieldset className="border border-gray-400 rounded p-8">
        <legend className="px-2 text-text-main">Timezone</legend>
        <label htmlFor="profile-timezone" className="block text-sm text-text-main mb-2">
          Your timezone
        </label>
        <TimezoneSelect
          id="profile-timezone"
          value={timezone}
          savedTimezone={preferences?.timezone ?? null}
          disabled={!preferences || isSaving}
          onChange={setTimezone}
        />
        <button
          type="submit"
          disabled={!preferences || isSaving || timezone === preferences.timezone}
          className="bg-blue-500 hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed text-white text-sm rounded py-1.5 px-8 mt-6"
        >
          {isSaving ? 'Saving...' : 'Save Timezone'}
        </button>
      </fieldset>
    </form>
  );
};
