import { getProductVideoEmbedUrl } from './productVideo.js';

const parsePublicUrl = (value) => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:'
      && url.hostname
      && !url.username
      && !url.password
      ? url
      : null;
  } catch {
    return null;
  }
};

const getDriveFileId = (url) => {
  const hostname = url.hostname.toLowerCase();
  const googleusercontentFileId = /^lh[0-9]\.googleusercontent\.com$/.test(hostname)
    ? url.pathname.match(/^\/d\/([A-Za-z0-9_-]+)(?:=[^/]*)?$/)?.[1]
    : '';
  if (hostname !== 'drive.google.com' && !googleusercontentFileId) return '';
  const fileId = googleusercontentFileId
    || url.pathname.match(/^\/file\/d\/([A-Za-z0-9_-]+)/)?.[1]
    || url.searchParams.get('id')
    || '';
  return /^[A-Za-z0-9_-]+$/.test(fileId) ? fileId : '';
};

const getYouTubeVideoId = (url) => {
  const host = url.hostname.toLowerCase();
  if (host === 'youtu.be') {
    return url.pathname.match(/^\/([A-Za-z0-9_-]+)/)?.[1] || '';
  }
  if (!['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com'].includes(host)) {
    return '';
  }
  return url.searchParams.get('v')
    || url.pathname.match(/^\/(?:embed|shorts|live)\/([A-Za-z0-9_-]+)/)?.[1]
    || '';
};

export const isSupportedBlogThumbnailUrl = (value) => Boolean(parsePublicUrl(value));

export const getBlogThumbnailType = (value) => {
  const url = parsePublicUrl(value);
  if (!url) return 'unsupported';

  if (getDriveFileId(url) || getYouTubeVideoId(url)) return 'image';
  if (/\.(?:png|jpe?g|gif|webp|avif|svg|bmp)$/i.test(url.pathname)) return 'image';
  if (/\.(?:mp3|m4a|wav|aac|flac|ogg|oga)$/i.test(url.pathname)) return 'audio';
  if (/\.(?:mp4|webm|mov|m4v|ogv|m3u8)$/i.test(url.pathname)) return 'video';
  if (getProductVideoEmbedUrl(value)) return 'embed';
  return 'link';
};

export const getBlogThumbnailUrls = (value) => {
  const url = parsePublicUrl(value);
  if (!url) return [value];

  const driveFileId = getDriveFileId(url);
  if (driveFileId) {
    const id = encodeURIComponent(driveFileId);
    const googleusercontentUrl = `https://lh3.googleusercontent.com/d/${id}`;
    return [
      googleusercontentUrl,
      `https://drive.google.com/thumbnail?id=${id}&sz=w1600`,
      `https://drive.google.com/uc?export=view&id=${id}`
    ];
  }

  const youtubeVideoId = getYouTubeVideoId(url);
  if (youtubeVideoId) {
    const id = encodeURIComponent(youtubeVideoId);
    return [
      `https://img.youtube.com/vi/${id}/maxresdefault.jpg`,
      `https://img.youtube.com/vi/${id}/hqdefault.jpg`,
      `https://img.youtube.com/vi/${id}/sddefault.jpg`
    ];
  }

  return [value];
};

export const getBlogThumbnailUrl = (value) => getBlogThumbnailUrls(value)[0];
