import { API_BASE_URL, apiFetch} from '../config/api.js';

const BLOG_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const BLOG_VIDEO_TYPES = new Set(['video/mp4', 'video/webm', 'video/quicktime']);
const BLOG_IMAGE_MAX_SIZE = 10 * 1024 * 1024;
const BLOG_VIDEO_MAX_SIZE = 50 * 1024 * 1024;

export const isBlogVideoEmbedUrl = (value) => {
  try {
    const url = new URL(value);
    return (
      ['www.youtube.com', 'youtube.com', 'www.youtube-nocookie.com', 'youtube-nocookie.com'].includes(url.hostname)
      && /^\/embed\/[A-Za-z0-9_-]+$/.test(url.pathname)
    ) || (url.hostname === 'player.vimeo.com' && /^\/video\/\d+$/.test(url.pathname));
  } catch {
    return false;
  }
};

export const normalizeBlogVideoUrl = (value) => {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:') return value;
    if (url.hostname === 'youtu.be') {
      const videoId = url.pathname.slice(1);
      return /^[A-Za-z0-9_-]+$/.test(videoId) ? `https://www.youtube.com/embed/${videoId}` : value;
    }
    if (url.hostname === 'www.youtube.com' || url.hostname === 'youtube.com') {
      const videoId = url.searchParams.get('v')
        || url.pathname.match(/^\/(?:embed|shorts|live)\/([A-Za-z0-9_-]+)$/)?.[1];
      return videoId && /^[A-Za-z0-9_-]+$/.test(videoId)
        ? `https://www.youtube.com/embed/${videoId}`
        : value;
    }
    if (url.hostname === 'vimeo.com' || url.hostname === 'www.vimeo.com') {
      const videoId = url.pathname.match(/^\/(\d+)\/?$/)?.[1];
      return videoId ? `https://player.vimeo.com/video/${videoId}` : value;
    }
    return value;
  } catch {
    return value;
  }
};

export const getBlogMediaValidationError = (file, mediaType) => {
  if (!file) return 'Choose an image or video file.';
  const allowedTypes = mediaType === 'video' ? BLOG_VIDEO_TYPES : BLOG_IMAGE_TYPES;
  const maxSize = mediaType === 'video' ? BLOG_VIDEO_MAX_SIZE : BLOG_IMAGE_MAX_SIZE;
  if (!allowedTypes.has(file.type)) {
    return mediaType === 'video'
      ? 'Choose an MP4, WebM, or MOV video.'
      : 'Choose a JPG, PNG, WebP, or GIF image.';
  }
  if (file.size > maxSize) {
    return mediaType === 'video'
      ? 'Videos must be 50 MB or smaller.'
      : 'Images must be 10 MB or smaller.';
  }
  return '';
};

export const uploadBlogMedia = async (file, mediaType, onProgress = () => {}) => {
  const validationError = getBlogMediaValidationError(file, mediaType);
  if (validationError) throw new Error(validationError);

  const signatureResponse = await apiFetch(`${API_BASE_URL}/api/system-analytics/blogs/media-signature`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mediaType })
  });
  let signatureResult;
  try {
    signatureResult = await signatureResponse.json();
  } catch {
    throw new Error('The blog service returned an unreadable upload response.');
  }
  if (!signatureResponse.ok || !signatureResult?.success) {
    throw new Error(signatureResult?.message || 'A secure blog media upload could not be prepared.');
  }

  const { upload } = signatureResult;
  if (!upload?.cloudName || !upload.apiKey || !upload.signature || !upload.publicId || !upload.folder) {
    throw new Error('A secure blog media upload could not be prepared. Please try again.');
  }
  const formData = new FormData();
  formData.append('file', file);
  formData.append('api_key', upload.apiKey);
  formData.append('timestamp', String(upload.timestamp));
  formData.append('folder', upload.folder);
  formData.append('public_id', upload.publicId);
  formData.append('signature', upload.signature);

  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('POST', `https://api.cloudinary.com/v1_1/${encodeURIComponent(upload.cloudName)}/${mediaType}/upload`);
    request.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    });
    request.addEventListener('error', () => reject(new Error('Media upload failed. Check your connection and try again.')));
    request.addEventListener('load', () => {
      let result;
      try {
        result = JSON.parse(request.responseText);
      } catch {
        reject(new Error('Cloudinary returned an unreadable upload response.'));
        return;
      }
      if (
        request.status < 200
        || request.status >= 300
        || !result?.secure_url
        || !result?.public_id
        || result.resource_type !== mediaType
      ) {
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
    request.send(formData);
  });
};
