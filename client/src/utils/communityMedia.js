import { API_BASE_URL, apiFetch} from '../config/api.js';

const COMMUNITY_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const COMMUNITY_VIDEO_TYPES = new Set(['video/mp4', 'video/webm', 'video/quicktime']);
const COMMUNITY_IMAGE_MAX_SIZE = 10 * 1024 * 1024;
const COMMUNITY_VIDEO_MAX_SIZE = 50 * 1024 * 1024;

export const getCommunityMediaType = (file) => (
  COMMUNITY_VIDEO_TYPES.has(file?.type) ? 'video' : 'image'
);

export const getCommunityMediaValidationError = (file) => {
  if (!file) return 'Choose an image or video file.';
  const isImage = COMMUNITY_IMAGE_TYPES.has(file.type);
  const isVideo = COMMUNITY_VIDEO_TYPES.has(file.type);
  if (!isImage && !isVideo) {
    return 'Choose a JPG, PNG, WebP, GIF, MP4, WebM, or MOV file.';
  }
  const maxSize = isVideo ? COMMUNITY_VIDEO_MAX_SIZE : COMMUNITY_IMAGE_MAX_SIZE;
  if (file.size > maxSize) {
    return 'Images must be 10 MB or smaller; videos must be 50 MB or smaller.';
  }
  return '';
};

export const uploadCommunityMedia = async (file, onProgress = () => {}) => {
  const validationError = getCommunityMediaValidationError(file);
  if (validationError) throw new Error(validationError);

  const mediaType = getCommunityMediaType(file);
  const signatureResponse = await apiFetch(`${API_BASE_URL}/api/system-analytics/community/posts/media-signature`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mediaType })
  });
  let signatureResult;
  try {
    signatureResult = await signatureResponse.json();
  } catch {
    throw new Error('The community service returned an unreadable upload response.');
  }
  if (!signatureResponse.ok || !signatureResult?.success) {
    throw new Error(signatureResult?.message || 'A secure media upload could not be prepared.');
  }

  const { upload } = signatureResult;
  if (!upload?.cloudName || !upload.apiKey || !upload.signature || !upload.publicId) {
    throw new Error('A secure media upload could not be prepared. Please try again.');
  }
  const formData = new FormData();
  formData.append('file', file);
  formData.append('api_key', upload.apiKey);
  formData.append('timestamp', String(upload.timestamp));
  formData.append('folder', upload.folder);
  formData.append('public_id', upload.publicId);
  formData.append('signature', upload.signature);

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `https://api.cloudinary.com/v1_1/${encodeURIComponent(upload.cloudName)}/${mediaType}/upload`);
    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    });
    xhr.addEventListener('error', () => reject(new Error('Media upload failed. Check your connection and try again.')));
    xhr.addEventListener('load', () => {
      let result;
      try {
        result = JSON.parse(xhr.responseText);
      } catch {
        reject(new Error('Cloudinary returned an unreadable upload response.'));
        return;
      }
      if (xhr.status < 200 || xhr.status >= 300 || !result?.secure_url || !result?.public_id || result.resource_type !== mediaType) {
        reject(new Error(result?.error?.message || 'Media could not be uploaded.'));
        return;
      }
      onProgress(100);
      resolve({
        mediaUrl: result.secure_url,
        mediaType,
        mediaPublicId: result.public_id
      });
    });
    xhr.send(formData);
  });
};
