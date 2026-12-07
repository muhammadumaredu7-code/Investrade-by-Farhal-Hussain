import { API_BASE_URL } from '../config/api.js';

export const requestBlogApi = async (path, options = {}) => {
  const response = await fetch(`${API_BASE_URL}/api/system-analytics/blogs${path}`, {
    credentials: 'include',
    ...options
  });
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error('The blog service returned an unreadable response.');
  }
  if (!response.ok || !result?.success) {
    throw new Error(result?.message || 'The blog request could not be completed.');
  }
  return result;
};
