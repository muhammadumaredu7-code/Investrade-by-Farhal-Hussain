const supportedVideoHosts = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
  'instagram.com',
  'www.instagram.com',
  'facebook.com',
  'www.facebook.com',
  'm.facebook.com',
  'fb.watch',
  'drive.google.com'
]);

const parseVideoUrl = (value) => {
  try {
    const url = new URL(value);
    if (
      url.protocol !== 'https:'
      || url.username
      || url.password
      || !supportedVideoHosts.has(url.hostname.toLowerCase())
    ) {
      return null;
    }
    return url;
  } catch {
    return null;
  }
};

export const isSupportedProductVideoUrl = (value) => Boolean(parseVideoUrl(value));

export const getProductVideoEmbedUrl = (value) => {
  const url = parseVideoUrl(value);
  if (!url) return '';

  const host = url.hostname.toLowerCase();
  if (['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com', 'youtu.be'].includes(host)) {
    const videoId = host === 'youtu.be'
      ? url.pathname.slice(1).split('/')[0]
      : url.searchParams.get('v') || url.pathname.match(/^\/(?:embed|shorts|live)\/([A-Za-z0-9_-]+)$/)?.[1];
    return videoId && /^[A-Za-z0-9_-]+$/.test(videoId)
      ? `https://www.youtube-nocookie.com/embed/${videoId}`
      : '';
  }

  if (host === 'instagram.com' || host === 'www.instagram.com') {
    const match = url.pathname.match(/^\/(p|reel|tv)\/([A-Za-z0-9_-]+)\/?/);
    return match ? `https://www.instagram.com/${match[1]}/${match[2]}/embed` : '';
  }

  if (['facebook.com', 'www.facebook.com', 'm.facebook.com', 'fb.watch'].includes(host)) {
    return `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url.href)}&show_text=false`;
  }

  if (host === 'drive.google.com') {
    const fileId = url.pathname.match(/^\/file\/d\/([A-Za-z0-9_-]+)/)?.[1] || url.searchParams.get('id');
    return fileId ? `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/preview` : '';
  }

  return '';
};