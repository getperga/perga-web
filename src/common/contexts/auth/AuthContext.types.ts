import { createContext } from 'react';

import type { PreferencesDTO } from '@api/preferences';

import {
  UserDTO,
  UserSigninDTO,
  UserSignupDTO,
  UserUpdateDTO,
  UpdatePasswordDTO,
  GoogleSigninDTO,
} from '@api/auth';

export interface AuthContextType {
  isAuthenticated: boolean;
  user: UserDTO | null;
  preferences: PreferencesDTO | null;
  signin: (credentials: UserSigninDTO) => Promise<void>;
  signup: (userData: UserSignupDTO) => Promise<void>;
  googleSignin: (data: GoogleSigninDTO) => Promise<void>;
  logout: () => void;
  fetchUser: () => Promise<void>;
  updateUser: (userData: UserUpdateDTO) => Promise<void>;
  updatePassword: (data: UpdatePasswordDTO) => Promise<void>;
  isLoading: boolean;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);
