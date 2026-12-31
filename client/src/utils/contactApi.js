import { API_BASE_URL, apiFetch} from '../config/api.js';

export const requestContactApi = async (path = '', options = {}) => {
  const response = await apiFetch(`${API_BASE_URL}/api/system-analytics/contact${path}`, {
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

export const uploadSupportVoiceReply = async (messageId, audioBlob, durationSeconds) => {
  const formData = new FormData();
  const extension = audioBlob.type.split(';')[0].split('/')[1] || 'webm';
  formData.append('audio', audioBlob, `voice-message.${extension}`);
  formData.append('durationSeconds', String(durationSeconds));
  return requestContactApi(`/messages/${encodeURIComponent(messageId)}/voice-replies`, {
    method: 'POST',
    body: formData
  });
};
