import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Expand, X } from 'lucide-react';

const ImagePreview = ({
  src,
  alt,
  className = '',
  loading = 'lazy',
  fetchPriority = 'auto',
  referrerPolicy,
  onError
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef(null);
  const closeButtonRef = useRef(null);
  const label = alt || 'Image preview';

  useEffect(() => {
    if (!isOpen) return undefined;

    const trigger = triggerRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      } else if (event.key === 'Tab') {
        event.preventDefault();
        closeButtonRef.current?.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      trigger?.focus();
    };
  }, [isOpen]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen(true)}
        aria-label={`View image full screen: ${label}`}
        className={`group relative block cursor-zoom-in overflow-hidden ${className}`}
      >
        <img
          src={src}
          alt={alt || ''}
          loading={loading}
          fetchPriority={fetchPriority}
          referrerPolicy={referrerPolicy}
          onError={onError}
          className={`block ${className}`}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-2 right-2 rounded-lg border border-white/20 bg-black/65 p-2 text-white opacity-70 shadow-lg transition sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-visible:opacity-100"
        >
          <Expand className="h-4 w-4" />
        </span>
      </button>

      {isOpen && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label={label}
          onClick={() => setIsOpen(false)}
          className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/95 p-4 backdrop-blur-md sm:p-6"
        >
          <button
            ref={closeButtonRef}
            type="button"
            onClick={() => setIsOpen(false)}
            aria-label="Close image preview"
            className="absolute right-4 top-4 z-10 flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-black/65 text-white transition hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:right-6 sm:top-6"
          >
            <X className="h-5 w-5" />
          </button>
          <div
            onClick={(event) => event.stopPropagation()}
            className="flex max-h-full w-full flex-col items-center justify-center gap-3"
          >
            <img
              src={src}
              alt={alt || ''}
              referrerPolicy={referrerPolicy}
              className="max-h-[calc(100dvh-7rem)] max-w-[calc(100vw-2rem)] select-none object-contain sm:max-h-[calc(100dvh-8rem)] sm:max-w-[calc(100vw-3rem)]"
            />
            {alt && (
              <p className="max-w-3xl text-center text-xs font-medium text-white/75 sm:text-sm">
                {alt}
              </p>
            )}
            <p className="text-[10px] text-white/45">Click outside or press Esc to close</p>
          </div>
        </div>,
        document.body
      )}
    </>
  );
};

export default ImagePreview;
