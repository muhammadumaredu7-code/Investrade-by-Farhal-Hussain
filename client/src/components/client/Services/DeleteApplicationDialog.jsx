import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

const DeleteApplicationDialog = ({
  application,
  isDeleting,
  onCancel,
  onConfirm
}) => {
  const cancelButtonRef = useRef(null);

  useEffect(() => {
    if (!application) return undefined;

    const body = document.body;
    const root = document.documentElement;
    const scrollbarWidth = window.innerWidth - root.clientWidth;
    const previousBodyOverflow = body.style.overflow;
    const previousRootOverflow = root.style.overflow;
    const previousPaddingRight = body.style.paddingRight;

    if (scrollbarWidth > 0) {
      const currentPaddingRight = Number.parseFloat(window.getComputedStyle(body).paddingRight) || 0;
      body.style.paddingRight = `${currentPaddingRight + scrollbarWidth}px`;
    }
    body.style.overflow = 'hidden';
    root.style.overflow = 'hidden';
    cancelButtonRef.current?.focus();

    return () => {
      body.style.overflow = previousBodyOverflow;
      root.style.overflow = previousRootOverflow;
      body.style.paddingRight = previousPaddingRight;
    };
  }, [application]);

  useEffect(() => {
    if (!application || isDeleting) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onCancel();
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [application, isDeleting, onCancel]);

  if (!application) return null;

  return createPortal(
    <div
      className="flex items-center justify-center overflow-y-auto overscroll-contain bg-black/90 p-4 backdrop-blur-md"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2147483647
      }}
    >
      <section
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-application-title"
        aria-describedby="delete-application-description"
        className="my-auto w-full max-w-md space-y-4 rounded-2xl border border-rose-300/20 bg-[#071008] p-4 shadow-2xl sm:space-y-5 sm:p-6"
      >
        <div>
          <h2 id="delete-application-title" className="font-bold text-white">
            Delete this application?
          </h2>
          <p id="delete-application-description" className="mt-2 break-words text-sm leading-relaxed text-gray-400">
            This permanently deletes the {application.market || 'account'} application and its uploaded documents. This cannot be undone.
          </p>
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            ref={cancelButtonRef}
            type="button"
            onClick={onCancel}
            disabled={isDeleting}
            className="min-h-11 rounded-xl border border-white/10 px-4 py-2.5 text-xs font-semibold text-gray-300 transition hover:bg-white/[0.05] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-wait disabled:opacity-60"
          >
            Keep application
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isDeleting}
            className="min-h-11 rounded-xl bg-rose-400 px-4 py-2.5 text-xs font-extrabold text-[#190708] transition hover:bg-rose-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-300 disabled:cursor-wait disabled:opacity-60"
          >
            {isDeleting ? 'Deleting...' : 'Delete permanently'}
          </button>
        </div>
      </section>
    </div>,
    document.body
  );
};

export default DeleteApplicationDialog;
