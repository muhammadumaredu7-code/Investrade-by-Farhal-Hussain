import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, ChevronRight } from 'lucide-react';
import toast from 'react-hot-toast';

import { useAuth } from '../../context/authContext.js';
import { API_BASE_URL, apiFetch} from '../../config/api.js';

const NotificationCenter = ({ className = '' }) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const panelRef = useRef(null);
  const isAdmin = user?.role === 'admin';

  const loadNotifications = useCallback(async () => {
    const response = await apiFetch(`${API_BASE_URL}/api/notifications`, { credentials: 'include' });
    let result;
    try {
      result = await response.json();
    } catch {
      throw new Error('The notification service returned an unreadable response.');
    }
    if (!response.ok || !result?.success || !Array.isArray(result.notifications)) {
      throw new Error(result?.message || 'Notifications could not be loaded.');
    }
    setNotifications(result.notifications);
    setUnreadCount(Number(result.unreadCount) || 0);
    setLoadError('');
  }, []);

  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    const refresh = async () => {
      try {
        await loadNotifications();
      } catch (error) {
        if (active) setLoadError(error.message || 'Notifications could not be loaded.');
      } finally {
        if (active) setIsLoading(false);
      }
    };
    void refresh();
    const intervalId = window.setInterval(() => void refresh(), 30000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [loadNotifications, user]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const closeOnOutsideClick = (event) => {
      if (!panelRef.current?.contains(event.target)) setIsOpen(false);
    };
    window.addEventListener('pointerdown', closeOnOutsideClick);
    return () => window.removeEventListener('pointerdown', closeOnOutsideClick);
  }, [isOpen]);

  const markRead = async (notification) => {
    if (notification.readAt) return;
    const response = await apiFetch(
      `${API_BASE_URL}/api/notifications/${encodeURIComponent(notification.id)}/read`,
      { method: 'PATCH', credentials: 'include' }
    );
    const result = await response.json();
    if (!response.ok || !result?.success) {
      throw new Error(result?.message || 'Notification could not be marked as read.');
    }
    setNotifications((current) => current.map((item) => (
      item.id === notification.id ? result.notification : item
    )));
    setUnreadCount((count) => Math.max(0, count - 1));
  };

  const openNotification = async (notification) => {
    try {
      await markRead(notification);
      setIsOpen(false);
      const href = typeof notification.href === 'string' && notification.href.startsWith('/')
        && !notification.href.startsWith('//')
        ? notification.href
        : (isAdmin ? '/admin/dashboard' : '/dashboard');
      navigate(href);
    } catch (error) {
      toast.error(error.message || 'Notification could not be opened.');
    }
  };

  const markAllRead = async () => {
    try {
      const response = await apiFetch(`${API_BASE_URL}/api/notifications/read-all`, {
        method: 'PATCH',
        credentials: 'include'
      });
      const result = await response.json();
      if (!response.ok || !result?.success) {
        throw new Error(result?.message || 'Notifications could not be marked as read.');
      }
      const readAt = new Date().toISOString();
      setNotifications((current) => current.map((item) => ({ ...item, readAt: item.readAt || readAt })));
      setUnreadCount(0);
    } catch (error) {
      toast.error(error.message || 'Notifications could not be marked as read.');
    }
  };

  if (!user) return null;

  const accentBorder = isAdmin ? 'border-amber-300/20' : 'border-lime-300/20';
  const accentText = isAdmin ? 'text-amber-200' : 'text-lime-200';
  const accentBg = isAdmin ? 'bg-amber-300/[0.06]' : 'bg-lime-300/[0.06]';

  return (
    <div ref={panelRef} className={className}>
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        aria-label={`${isAdmin ? 'Admin' : 'Client'} notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
        aria-expanded={isOpen}
        className={`relative flex h-12 w-12 items-center justify-center rounded-2xl border ${accentBorder} bg-[#07110a]/95 ${accentText} shadow-[0_8px_28px_rgba(0,0,0,0.45)] backdrop-blur-xl transition hover:bg-[#102416] focus:outline-none focus-visible:ring-2 focus-visible:ring-lime-200`}
      >
        <Bell className="h-5 w-5" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-[#07110a] bg-rose-500 px-1 text-[9px] font-black text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <section
          aria-label="Notifications"
          className="absolute right-0 top-full mt-3 w-[min(23rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-white/10 bg-[#080d09] shadow-[0_24px_70px_rgba(0,0,0,0.65)]"
        >
          <header className={`flex items-center justify-between gap-3 border-b border-white/[0.08] ${accentBg} px-4 py-3.5`}>
            <div>
              <h2 className="text-sm font-bold text-white">Notifications</h2>
              <p className="mt-0.5 text-[10px] text-gray-400">
                {unreadCount} unread {isAdmin ? 'business updates' : 'account updates'}
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void markAllRead()}
                className={`inline-flex items-center gap-1.5 rounded-lg border ${accentBorder} px-2.5 py-2 text-[10px] font-semibold ${accentText} transition hover:bg-white/[0.05]`}
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Mark all read
              </button>
            )}
          </header>
          {loadError ? (
            <div className="p-5 text-center">
              <p role="alert" className="text-xs text-rose-200">{loadError}</p>
              <button
                type="button"
                onClick={() => {
                  setIsLoading(true);
                  void loadNotifications().catch((error) => setLoadError(error.message)).finally(() => setIsLoading(false));
                }}
                className="mt-3 rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-gray-200 hover:bg-white/5"
              >
                Retry
              </button>
            </div>
          ) : isLoading ? (
            <p role="status" className="px-4 py-8 text-center text-xs text-gray-400">Loading notifications…</p>
          ) : notifications.length === 0 ? (
            <div className="px-4 py-9 text-center">
              <Bell className="mx-auto h-7 w-7 text-gray-600" aria-hidden="true" />
              <p className="mt-2 text-xs font-semibold text-gray-300">You’re all caught up</p>
              <p className="mt-1 text-[10px] text-gray-500">Important activity will appear here.</p>
            </div>
          ) : (
            <div className="max-h-[min(65vh,28rem)] overflow-y-auto p-2">
              {notifications.map((notification) => (
                <button
                  type="button"
                  key={notification.id}
                  onClick={() => void openNotification(notification)}
                  className={`mb-1 w-full rounded-xl border p-3 text-left transition last:mb-0 ${notification.readAt ? 'border-transparent bg-transparent hover:bg-white/[0.04]' : `${accentBorder} ${accentBg} hover:bg-white/[0.08]`}`}
                >
                  <span className="flex items-start gap-3">
                    <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${notification.readAt ? 'bg-white/[0.05] text-gray-400' : `${accentBg} ${accentText}`}`}>
                      <Bell className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-white">{notification.title}</span>
                        {!notification.readAt && <span className="h-2 w-2 shrink-0 rounded-full bg-lime-300" />}
                      </span>
                      <span className="mt-1 block text-[11px] leading-relaxed text-gray-300">{notification.message}</span>
                      <span className="mt-1.5 block text-[10px] text-gray-500">
                        {new Date(notification.createdAt).toLocaleString()}
                      </span>
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              const target = isAdmin ? '/admin/dashboard' : '/dashboard';
              setIsOpen(false);
              navigate(target);
            }}
            className={`flex w-full items-center justify-center gap-2 border-t border-white/[0.08] px-4 py-3 text-xs font-bold ${accentText} transition hover:bg-white/[0.04]`}
          >
            View dashboard activity
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </section>
      )}
    </div>
  );
};

export default NotificationCenter;
