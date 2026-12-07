import axios from 'axios';

import { getConfig } from '@/config';
import type { PreferencesDTO, PreferencesUpdateDTO } from './preferences.dto';

const { API_BASE_URL } = getConfig();
const PREFERENCES_API_URL = `${API_BASE_URL}/preferences/`;

export const getPreferences = () => {
  return axios.get<PreferencesDTO>(PREFERENCES_API_URL);
};

export const updatePreferences = (data: PreferencesUpdateDTO) => {
  return axios.put<PreferencesDTO>(PREFERENCES_API_URL, data);
};
