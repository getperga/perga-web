import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { AuthProvider } from './AuthContext';
import { useAuth } from './useAuth';

const mocks = vi.hoisted(() => {
  return {
    getUser: vi.fn(),
    getPreferences: vi.fn(),
    updatePreferences: vi.fn(),
    restoreBrowserSession: vi.fn(),
    signin: vi.fn(),
  };
});

vi.mock('@api/auth', () => {
  return {
    ...mocks,
    signup: vi.fn(),
    googleSignin: vi.fn(),
    updateUser: vi.fn(),
    updatePassword: vi.fn(),
    endBrowserSession: vi.fn(),
  };
});
vi.mock('@api/preferences', () => {
  return { getPreferences: mocks.getPreferences, updatePreferences: mocks.updatePreferences };
});

const preferences = {
  timezone: null,
  week_start_day: 'monday',
  merge_weekends: false,
  is_email_available: true,
  is_planner_digest_enabled: false,
  planner_digest_time: '08:00:00',
};

const Consumer = () => {
  const { isLoading, user, preferences, signin, fetchUser } = useAuth();
  if (isLoading) {
    return <div>Loading</div>;
  }
  return (
    <>
      <div>{user?.username ?? 'Signed out'}</div>
      <div>{preferences?.timezone ?? 'No timezone'}</div>
      <button
        onClick={() => {
          void signin({ username: 'user', password: 'password' });
        }}
      >
        Sign in
      </button>
      <button
        onClick={() => {
          void fetchUser();
        }}
      >
        Refresh
      </button>
    </>
  );
};

beforeEach(() => {
  vi.resetAllMocks();
  const resolvedOptions = new Intl.DateTimeFormat().resolvedOptions();
  vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({
    ...resolvedOptions,
    timeZone: 'Europe/Belgrade',
  });
  mocks.restoreBrowserSession.mockResolvedValue(true);
  mocks.getUser.mockResolvedValue({ data: { username: 'user' } });
  mocks.getPreferences.mockResolvedValue({ data: preferences });
  mocks.updatePreferences.mockImplementation(async ({ timezone }) => {
    const data = { ...preferences, timezone };
    mocks.getPreferences.mockResolvedValue({ data });
    return { data };
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it('saves the browser timezone when restoring a session and keeps the saved value on refresh', async () => {
  render(
    <AuthProvider>
      <Consumer />
    </AuthProvider>,
  );
  await screen.findByText('Europe/Belgrade');
  expect(mocks.updatePreferences).toHaveBeenCalledExactlyOnceWith({ timezone: 'Europe/Belgrade' });
  fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
  await waitFor(() => {
    expect(mocks.getPreferences).toHaveBeenCalledTimes(2);
  });
  expect(mocks.updatePreferences).toHaveBeenCalledTimes(1);
});

it('saves the browser timezone after signing in', async () => {
  mocks.restoreBrowserSession.mockResolvedValue(false);
  render(
    <AuthProvider>
      <Consumer />
    </AuthProvider>,
  );
  await screen.findByText('Signed out');
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  await screen.findByText('Europe/Belgrade');
  expect(mocks.updatePreferences).toHaveBeenCalledExactlyOnceWith({ timezone: 'Europe/Belgrade' });
});

it('preserves an existing timezone even when the browser uses another zone', async () => {
  mocks.getPreferences.mockResolvedValue({ data: { ...preferences, timezone: 'Asia/Tokyo' } });
  render(
    <AuthProvider>
      <Consumer />
    </AuthProvider>,
  );
  await screen.findByText('Asia/Tokyo');
  expect(mocks.updatePreferences).not.toHaveBeenCalled();
});

it('still loads the user and preferences when saving the timezone fails', async () => {
  const error = new Error('Network error');
  mocks.updatePreferences.mockRejectedValue(error);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  render(
    <AuthProvider>
      <Consumer />
    </AuthProvider>,
  );
  await screen.findByText('user');
  expect(screen.getByText('No timezone')).toBeTruthy();
  expect(console.error).toHaveBeenCalledWith('Failed to save browser timezone:', error);
});

it('does not save an empty timezone if the browser cannot determine it', async () => {
  vi.mocked(Intl.DateTimeFormat.prototype.resolvedOptions).mockReturnValue({
    ...new Intl.DateTimeFormat().resolvedOptions(),
    timeZone: '',
  });
  render(
    <AuthProvider>
      <Consumer />
    </AuthProvider>,
  );
  await screen.findByText('user');
  expect(mocks.updatePreferences).not.toHaveBeenCalled();
});
