const parseVideoUrl = (value) => {
  try {
    const url = new URL(value);
    if (
      url.protocol !== 'https:'
      || url.username
      || url.password
      || !url.hostname
      || value.length > 2048
    ) {
      return null;
    }
    return url;
  } catch {
    return null;
  }
};

export const isSupportedProductVideoUrl = (value) => Boolean(parseVideoUrl(value));

export const isDirectProductVideoUrl = (value) => {
  const url = parseVideoUrl(value);
  return Boolean(url && /\.(?:mp4|m4v|webm|ogv|mov|m3u8)$/i.test(url.pathname));
};

export const getProductMediaType = (value) => {
  if (typeof value === 'string' && /^data:image\/[^;]+;base64,/i.test(value)) return 'image';
  const url = parseVideoUrl(value);
  if (!url) return 'link';

  if (/\.(?:png|jpe?g|gif|webp|avif|svg|bmp)$/i.test(url.pathname)) return 'image';
  if (/\.(?:mp3|m4a|wav|aac|flac|ogg|oga)$/i.test(url.pathname)) return 'audio';
  if (isDirectProductVideoUrl(value)) return 'video';
  const host = url.hostname.toLowerCase();
  if (
    host === 'drive.google.com'
    && (/^\/file\/d\/[A-Za-z0-9_-]+/.test(url.pathname)
      || /^[A-Za-z0-9_-]+$/.test(url.searchParams.get('id') || ''))
  ) return 'image';
  if (
    /^lh[0-9]\.googleusercontent\.com$/.test(host)
    && /^\/d\/[A-Za-z0-9_-]+(?:=[^/]*)?$/.test(url.pathname)
  ) return 'image';
  if (getProductVideoEmbedUrl(value)) return 'embed';
  return 'link';
};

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

  if (host === 'vimeo.com' || host === 'www.vimeo.com') {
    const videoId = url.pathname.match(/^\/(\d+)\/?$/)?.[1];
    return videoId ? `https://player.vimeo.com/video/${videoId}` : '';
  }

  if (host === 'player.vimeo.com' && /^\/video\/\d+\/?$/.test(url.pathname)) {
    return url.href;
  }

  if (isDirectProductVideoUrl(value)) return '';

  return '';
};
