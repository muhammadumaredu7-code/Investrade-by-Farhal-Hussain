import { useState } from 'react';
import { getBlogThumbnailUrls, isSupportedBlogThumbnailUrl } from '../utils/blogThumbnail.js';
import ImagePreview from './ImagePreview.jsx';

const MediaImagePreview = ({
  src,
  alt,
  className = '',
  imageClassName = '',
  loading = 'lazy'
}) => {
  const [failedSource, setFailedSource] = useState('');
  const [failedIndex, setFailedIndex] = useState(0);
  const urls = src ? getBlogThumbnailUrls(src) : [];
  const index = failedSource === src ? failedIndex : 0;
  const failed = !src || index >= urls.length;
  const handleError = () => {
    setFailedSource(src);
    setFailedIndex(index + 1);
  };

  return (
    <div className={className}>
      {failed ? (
        <div className={`${imageClassName} flex items-center justify-center bg-white/[0.04] p-3 text-center text-xs text-gray-400`}>
          {src ? (
            <span>
              Image preview unavailable
              {isSupportedBlogThumbnailUrl(src) && (
                <>
                  {' · '}
                  <a href={src} target="_blank" rel="noreferrer" className="text-cyan-200 underline underline-offset-2">
                    Open image
                  </a>
                </>
              )}
            </span>
          ) : 'No image selected'}
        </div>
      ) : (
        <ImagePreview
          src={urls[index]}
          alt={alt}
          loading={loading}
          referrerPolicy="no-referrer"
          onError={handleError}
          className={imageClassName}
        />
      )}
    </div>
  );
};

export default MediaImagePreview;
