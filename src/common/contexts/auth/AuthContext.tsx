import React, { useState, useEffect, ReactNode, useCallback } from 'react';

import type {
  UserDTO,
  UserSignupDTO,
  UserSigninDTO,
  UserUpdateDTO,
  UpdatePasswordDTO,
  GoogleSigninDTO,
} from '@api/auth';
import {
  signin,
  signup,
  googleSignin,
  updateUser,
  getUser,
  updatePassword,
  endBrowserSession,
  restoreBrowserSession,
} from '@api/auth';
import { getPreferences, updatePreferences } from '@api/preferences';
import type { PreferencesDTO } from '@api/preferences';

import { AuthContext } from './AuthContext.types';

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [user, setUser] = useState<UserDTO | null>(null);
  const [preferences, setPreferences] = useState<PreferencesDTO | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const handleFetchUser = useCallback(async () => {
    const [userResponse, preferencesResponse] = await Promise.all([getUser(), getPreferences()]);
    let loadedPreferences = preferencesResponse.data;
    if (loadedPreferences.timezone === null) {
      try {
        const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (timezone) {
          const response = await updatePreferences({ timezone });
          loadedPreferences = response.data;
        }
      } catch (error) {
        console.error('Failed to save browser timezone:', error);
      }
    }
    setUser(userResponse.data);
    setPreferences(loadedPreferences);
  }, []);

  // Check if user is authenticated on initial load
  useEffect(() => {
    const checkAuth = async () => {
      setIsLoading(true);

      if (await restoreBrowserSession()) {
        try {
          await handleFetchUser();
        } catch (error) {
          console.error('Failed to fetch user data:', error);
        }
      }

      setIsLoading(false);
    };

    void checkAuth();
  }, [handleFetchUser]);

  const handleSignin = async (credentials: UserSigninDTO) => {
    setIsLoading(true);
    try {
      await signin(credentials);

      await handleFetchUser();
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignin = async (data: GoogleSigninDTO) => {
    setIsLoading(true);
    try {
      await googleSignin(data);

      await handleFetchUser();
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignup = async (userData: UserSignupDTO) => {
    setIsLoading(true);
    try {
      await signup(userData);

      // automatically signin new user
      await handleSignin({
        username: userData.username,
        password: userData.password,
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogout = () => {
    void endBrowserSession();
    setUser(null);
    setPreferences(null);
  };

  const handleUpdateUser = async (userData: UserUpdateDTO) => {
    await updateUser(userData);
    // Fetch updated user data to refresh the local state
    await handleFetchUser();
  };

  const handleUpdatePassword = async (data: UpdatePasswordDTO) => {
    await updatePassword(data);
    handleLogout();
  };

  const value = {
    isAuthenticated: Boolean(user),
    user,
    preferences,
    signin: handleSignin,
    signup: handleSignup,
    googleSignin: handleGoogleSignin,
    logout: handleLogout,
    fetchUser: handleFetchUser,
    updateUser: handleUpdateUser,
    updatePassword: handleUpdatePassword,
    isLoading,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
