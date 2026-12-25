import { useState } from 'react';

import ImagePreview from './ImagePreview.jsx';
import {
  getProductMediaType,
  getProductVideoEmbedUrl,
  isSupportedProductVideoUrl
} from '../utils/productVideo.js';
import { getBlogThumbnailUrls, isSupportedBlogThumbnailUrl } from '../utils/blogThumbnail.js';

const ProductMedia = ({
  url,
  title,
  className = '',
  mediaClassName = 'h-full w-full object-cover',
  mediaType: mediaTypeOverride,
  posterUrl = '',
  controls = true,
  showExternalLink = false,
  onMediaError,
  enableImagePreview = true
}) => {
  const [imageState, setImageState] = useState({ url: '', index: 0, failed: false });
  const detectedMediaType = getProductMediaType(url);
  const videoEmbedUrl = getProductVideoEmbedUrl(url);
  const imageUrls = getBlogThumbnailUrls(url);
  const currentImageState = imageState.url === url
    ? imageState
    : { url, index: 0, failed: false };
  const mediaType = mediaTypeOverride === 'embed' && !videoEmbedUrl
    ? 'link'
    : mediaTypeOverride === 'video' && videoEmbedUrl
      ? 'embed'
      : mediaTypeOverride || detectedMediaType;
  const label = title ? `${title} media` : 'Product media';
  const handleImageError = (event) => {
    const nextIndex = currentImageState.index + 1;
    const failed = nextIndex >= imageUrls.length;
    setImageState({ url, index: nextIndex, failed });
    if (failed) onMediaError?.(event);
  };

  return (
    <div className={className}>
      {mediaType === 'image' ? (
        currentImageState.failed ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-black/40 px-4 text-center text-xs text-gray-300">
            <span>Image preview unavailable</span>
            {showExternalLink && isSupportedBlogThumbnailUrl(url) && (
              <a href={url} target="_blank" rel="noreferrer" className="font-bold text-amber-200 underline underline-offset-2">
                Open image
              </a>
            )}
          </div>
        ) : (
          enableImagePreview ? (
            <ImagePreview
              src={imageUrls[currentImageState.index]}
              alt={title || 'Product'}
              className={mediaClassName}
              referrerPolicy="no-referrer"
              onError={handleImageError}
            />
          ) : (
            <img
              src={imageUrls[currentImageState.index]}
              alt={title || 'Product'}
              loading="lazy"
              referrerPolicy="no-referrer"
              className={mediaClassName}
              onError={handleImageError}
            />
          )
        )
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
