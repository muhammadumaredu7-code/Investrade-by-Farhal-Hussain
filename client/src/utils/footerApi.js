import { API_BASE_URL, apiFetch} from '../config/api.js';

export const requestFooterApi = async (path = '', options = {}) => {
  const response = await apiFetch(`${API_BASE_URL}/api/system-analytics/footer${path}`, {
    credentials: 'include',
    ...options
  });

  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error('The Footer service returned an unreadable response.');
  }

  if (!response.ok || !result?.success) {
    throw Object.assign(
      new Error(result?.message || 'The Footer request could not be completed.'),
      { status: response.status }
    );
  }

  return result;
};
