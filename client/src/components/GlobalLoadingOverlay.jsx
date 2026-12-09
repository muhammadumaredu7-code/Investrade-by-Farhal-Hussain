import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { LoaderCircle } from 'lucide-react';
import { useAuth } from '../context/authContext.js';
import { API_BASE_URL } from '../config/api.js';

const GlobalLoadingOverlay = () => {
  const { isLoading: isRestoringSession } = useAuth();
  const location = useLocation();
  const previousLocationKey = useRef(location.key);
  const pendingWrites = useRef(0);
  const [isNavigating, setIsNavigating] = useState(false);
  const [hasPendingWrite, setHasPendingWrite] = useState(false);

  useEffect(() => {
    if (previousLocationKey.current === location.key) return undefined;
    previousLocationKey.current = location.key;
    setIsNavigating(true);
    const timeout = window.setTimeout(() => setIsNavigating(false), 300);
    return () => window.clearTimeout(timeout);
  }, [location.key]);

  useEffect(() => {
    const originalFetch = window.fetch;
    const apiOrigin = new URL(API_BASE_URL, window.location.origin).origin;
    let showDelay;
    let hideDelay;

    const trackedFetch = function (...args) {
      const request = args[0];
      const requestUrl = typeof request === 'string' || request instanceof URL
        ? request.toString()
        : request?.url;
      const method = String(args[1]?.method || request?.method || 'GET').toUpperCase();
      let isTrackedWrite = false;

      if (requestUrl && method !== 'GET' && method !== 'HEAD') {
        try {
          isTrackedWrite = new URL(requestUrl, window.location.href).origin === apiOrigin;
        } catch {
          isTrackedWrite = false;
        }
      }

      if (isTrackedWrite) {
        pendingWrites.current += 1;
        window.clearTimeout(hideDelay);
        if (pendingWrites.current === 1) {
          showDelay = window.setTimeout(() => setHasPendingWrite(true), 120);
        }
      }

      const finishWrite = () => {
        if (!isTrackedWrite) return;
        pendingWrites.current = Math.max(0, pendingWrites.current - 1);
        if (pendingWrites.current === 0) {
          window.clearTimeout(showDelay);
          hideDelay = window.setTimeout(() => setHasPendingWrite(false), 180);
        }
      };

      let result;
      try {
        result = originalFetch.apply(this, args);
      } catch (error) {
        finishWrite();
        throw error;
      }
      return Promise.resolve(result).finally(finishWrite);
    };

    window.fetch = trackedFetch;
    return () => {
      window.clearTimeout(showDelay);
      window.clearTimeout(hideDelay);
      if (window.fetch === trackedFetch) window.fetch = originalFetch;
    };
  }, []);

  const visible = isRestoringSession || isNavigating || hasPendingWrite;

  if (!visible) return null;

  return (
    <div
      className="global-loading-overlay"
      role="status"
      aria-live="polite"
      aria-label={isRestoringSession ? 'Restoring your session' : 'Loading'}
    >
      <div className="global-loading-card">
        <span className="global-loading-icon">
          <LoaderCircle className="h-7 w-7 animate-spin" aria-hidden="true" />
        </span>
        <span className="global-loading-title">
          {isRestoringSession ? 'Restoring your session' : 'Please wait'}
        </span>
        <span className="global-loading-caption">Investrade is getting things ready</span>
      </div>
    </div>
  );
};

export default GlobalLoadingOverlay;
