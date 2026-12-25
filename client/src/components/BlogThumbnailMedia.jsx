import { useState } from 'react';

import ImagePreview from './ImagePreview.jsx';
import ProductMedia from './ProductMedia.jsx';
import { getProductVideoEmbedUrl } from '../utils/productVideo.js';
import {
  getBlogThumbnailType,
  getBlogThumbnailUrls,
  isSupportedBlogThumbnailUrl
} from '../utils/blogThumbnail.js';

const BlogThumbnailMedia = ({
  url,
  title = 'Blog thumbnail',
  className = '',
  mediaClassName = 'h-full w-full object-cover',
  fallbackUrl = '',
  loading = 'lazy',
  fetchPriority = 'auto',
  controls = false,
  showExternalLink = false,
  enableImagePreview = true
}) => {
  const [thumbnailState, setThumbnailState] = useState({ key: '', index: 0, failed: false });
  const mediaType = getBlogThumbnailType(url);
  const label = `${title} preview`;
  const videoEmbedUrl = getProductVideoEmbedUrl(url);
  const fallbackThumbnailUrls = fallbackUrl && getBlogThumbnailType(fallbackUrl) === 'image'
    ? getBlogThumbnailUrls(fallbackUrl)
    : [];
  const thumbnailUrls = [...new Set([...getBlogThumbnailUrls(url), ...fallbackThumbnailUrls])];
  const thumbnailKey = `${url}\u0000${fallbackUrl}`;
  const currentThumbnailState = thumbnailState.key === thumbnailKey
    ? thumbnailState
    : { key: thumbnailKey, index: 0, failed: false };
  const handleThumbnailError = () => {
    const nextIndex = currentThumbnailState.index + 1;
    setThumbnailState({
      key: thumbnailKey,
      index: nextIndex,
      failed: nextIndex >= thumbnailUrls.length
    });
  };

  return (
    <div className={className}>
      {mediaType === 'image' ? (
        currentThumbnailState.failed && fallbackUrl ? (
          <ProductMedia
            url={fallbackUrl}
            title={title}
            controls={controls}
            showExternalLink={showExternalLink}
            className="h-full w-full"
            mediaClassName={mediaClassName}
          />
        ) : currentThumbnailState.failed ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-black/70 px-4 text-center text-xs text-gray-300">
            <span>Thumbnail unavailable</span>
            {showExternalLink && isSupportedBlogThumbnailUrl(url) && (
              <a href={url} target="_blank" rel="noreferrer" className="font-semibold text-emerald-200 underline underline-offset-2">
                Open media
              </a>
            )}
          </div>
        ) : (
          enableImagePreview ? (
            <ImagePreview
              src={thumbnailUrls[currentThumbnailState.index]}
              alt={title}
              loading={loading}
              fetchPriority={fetchPriority}
              referrerPolicy="no-referrer"
              onError={handleThumbnailError}
              className={mediaClassName}
            />
          ) : (
            <img
              src={thumbnailUrls[currentThumbnailState.index]}
              alt={title}
              loading={loading}
              fetchPriority={fetchPriority}
              referrerPolicy="no-referrer"
              onError={handleThumbnailError}
              className={mediaClassName}
            />
          )
        )
      ) : mediaType === 'video' ? (
        <video
          src={url}
          controls={controls}
          muted={!controls}
          playsInline
          preload="metadata"
          className={mediaClassName}
          aria-label={label}
        />
      ) : mediaType === 'audio' ? (
        controls ? (
          <div className="flex h-full w-full items-center justify-center bg-black/70 p-4">
            <audio src={url} controls preload="metadata" className="w-full" aria-label={label} />
          </div>
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-black/70 text-xs font-semibold text-emerald-100">
            Audio preview
          </div>
        )
      ) : mediaType === 'embed' && videoEmbedUrl ? (
        <iframe
          src={videoEmbedUrl}
          title={label}
          loading={loading}
          className={mediaClassName}
          allow="autoplay; encrypted-media; picture-in-picture"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-black/70 px-4 text-center text-xs text-gray-300">
          <span>{mediaType === 'unsupported' ? 'Preview unavailable' : 'External media link'}</span>
          {showExternalLink && isSupportedBlogThumbnailUrl(url) && (
            <a href={url} target="_blank" rel="noreferrer" className="font-semibold text-emerald-200 underline underline-offset-2">
              Open media
            </a>
          )}
        </div>
      )}
    </div>
  );
};

export default BlogThumbnailMedia;
