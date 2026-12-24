import {
  getProductMediaType,
  getProductVideoEmbedUrl,
  isSupportedProductVideoUrl
} from '../utils/productVideo.js';

const ProductMedia = ({
  url,
  title,
  className = '',
  mediaClassName = 'h-full w-full object-cover',
  mediaType: mediaTypeOverride,
  posterUrl = '',
  controls = true,
  showExternalLink = false,
  onMediaError
}) => {
  const detectedMediaType = getProductMediaType(url);
  const videoEmbedUrl = getProductVideoEmbedUrl(url);
  const mediaType = mediaTypeOverride === 'embed' && !videoEmbedUrl
    ? 'link'
    : mediaTypeOverride === 'video' && videoEmbedUrl
      ? 'embed'
      : mediaTypeOverride || detectedMediaType;
  const label = title ? `${title} media` : 'Product media';

  return (
    <div className={className}>
      {mediaType === 'image' ? (
        <img
          src={url}
          alt={title || 'Product'}
          loading="lazy"
          className={mediaClassName}
          onError={onMediaError}
        />
      ) : mediaType === 'video' ? (
        <video
          src={url}
          controls={controls}
          poster={posterUrl || undefined}
          playsInline
          preload="metadata"
          className={mediaClassName}
          aria-label={label}
          onError={onMediaError}
        />
      ) : mediaType === 'audio' ? (
        <div className="flex h-full w-full items-center justify-center bg-black/40 p-4">
          <audio
            src={url}
            controls
            preload="metadata"
            className="w-full"
            aria-label={label}
            onError={onMediaError}
          />
        </div>
      ) : mediaType === 'embed' && videoEmbedUrl ? (
        <iframe
          src={videoEmbedUrl}
          title={label}
          className={mediaClassName}
          allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      ) : (
        <div className="flex h-full flex-col items-center justify-center gap-2 bg-black/40 px-4 text-center text-xs text-gray-300">
          <span>External product media</span>
          {showExternalLink && isSupportedProductVideoUrl(url) && (
            <a href={url} target="_blank" rel="noreferrer" className="font-bold text-amber-200 underline underline-offset-2">
              Open media
            </a>
          )}
        </div>
      )}
    </div>
  );
};

export default ProductMedia;
