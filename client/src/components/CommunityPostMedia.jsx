import { useState } from 'react';
import { Play } from 'lucide-react';

import ProductMedia from './ProductMedia.jsx';
import { getBlogThumbnailType, getBlogThumbnailUrls } from '../utils/blogThumbnail.js';
import { getProductMediaType, getProductVideoEmbedUrl } from '../utils/productVideo.js';

const CommunityPostMedia = ({
  url,
  title = 'Community post',
  mediaType,
  thumbnailUrl = '',
  className = '',
  mediaClassName = 'h-full w-full object-cover',
  loading = 'lazy',
  fetchPriority = 'auto',
  controls = true,
  showExternalLink = false
}) => {
  const [playingMediaKey, setPlayingMediaKey] = useState('');
  const [thumbnailState, setThumbnailState] = useState({ key: '', index: 0, failed: false });
  const isImageMedia = mediaType === 'image' && getProductMediaType(url) === 'image';
  const isVideo = !isImageMedia && (
    mediaType === 'video'
    || mediaType === 'embed'
    || Boolean(getProductVideoEmbedUrl(url))
  );
  const mediaKey = `${url}\u0000${thumbnailUrl}`;
  const isPlaying = playingMediaKey === mediaKey;
  const mediaThumbnailUrls = isVideo && getBlogThumbnailType(url) === 'image'
    ? getBlogThumbnailUrls(url)
    : [];
  const thumbnailUrls = [...new Set([
    ...(thumbnailUrl ? getBlogThumbnailUrls(thumbnailUrl) : []),
    ...mediaThumbnailUrls
  ])];
  const currentThumbnailState = thumbnailState.key === mediaKey
    ? thumbnailState
    : { key: mediaKey, index: 0, failed: false };
  const activeThumbnailUrl = currentThumbnailState.failed
    ? ''
    : thumbnailUrls[currentThumbnailState.index] || '';
  const handleThumbnailError = () => {
    const nextIndex = currentThumbnailState.index + 1;
    setThumbnailState({
      key: mediaKey,
      index: nextIndex,
      failed: nextIndex >= thumbnailUrls.length
    });
  };

  return (
    <div className={className}>
      {activeThumbnailUrl && isVideo && !isPlaying ? (
        <button
          type="button"
          onClick={() => setPlayingMediaKey(mediaKey)}
          aria-label={`Play ${title} video`}
          className="group relative block h-full w-full overflow-hidden bg-black"
        >
          <img
            src={activeThumbnailUrl}
            alt={`${title} thumbnail`}
            loading={loading}
            fetchPriority={fetchPriority}
            referrerPolicy="no-referrer"
            onError={handleThumbnailError}
            className={mediaClassName}
          />
          <span className="absolute inset-0 flex items-center justify-center bg-black/20 transition group-hover:bg-black/35">
            <span className="flex h-12 w-12 items-center justify-center rounded-full border border-white/50 bg-black/70 text-white">
              <Play className="h-5 w-5 fill-current" />
            </span>
          </span>
        </button>
      ) : (
        <ProductMedia
          url={url}
          title={title}
          mediaType={mediaType}
          posterUrl={activeThumbnailUrl}
          controls={controls}
          showExternalLink={showExternalLink}
          className="h-full w-full"
          mediaClassName={mediaClassName}
        />
      )}
    </div>
  );
};

export default CommunityPostMedia;
