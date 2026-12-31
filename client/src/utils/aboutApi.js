import { API_BASE_URL, apiFetch} from '../config/api.js';

export const requestAboutApi = async (path = '', options = {}) => {
  const response = await apiFetch(`${API_BASE_URL}/api/system-analytics/about${path}`, {
    credentials: 'include',
    ...options
  });

  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error('The About service returned an unreadable response.');
  }

  if (!response.ok || !result?.success) {
    throw Object.assign(
      new Error(result?.message || 'The About request could not be completed.'),
      { status: response.status }
    );
  }

  return result;
};
