import { API_BASE_URL } from '../config/api.js';

export const requestContactApi = async (path = '', options = {}) => {
  const response = await fetch(`${API_BASE_URL}/api/system-analytics/contact${path}`, {
    credentials: 'include',
    ...options
  });
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error('The contact service returned an unreadable response.');
  }
  if (!response.ok || !result?.success) {
    const error = new Error(result?.message || 'The contact request could not be completed.');
    error.status = response.status;
    throw error;
  }
  return result;
};
