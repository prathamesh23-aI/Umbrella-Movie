import { useEffect, useRef, useState } from 'react';
import { Bell, BellRing, CheckCheck, Sparkles } from 'lucide-react';
import { useNotifications } from '../context/NotificationContext';
import type { NotificationItem } from '../types/umbrella';
import { PopcornMascot } from './PopcornMascot';
import { SmartImage } from './SmartImage';

interface NotificationBellProps {
  onSelectMovieSlug: (slug: string) => void;
}

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function NotificationBell({ onSelectMovieSlug }: NotificationBellProps) {
  const {
    notifications,
    unreadCount,
    permission,
    requestBrowserPermission,
    markAsRead,
    markAllAsRead,
    checkForNewReleases,
  } = useNotifications();
  const [open, setOpen] = useState(false);
  const [checking, setChecking] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const handleNotificationClick = (item: NotificationItem) => {
    if (!item.read) {
      void markAsRead(item.id);
    }
    setOpen(false);
    onSelectMovieSlug(item.movieSlug);
  };

  const handleCheckReleases = async () => {
    setChecking(true);
    try {
      if (permission === 'default') {
        await requestBrowserPermission();
      }
      await checkForNewReleases();
    } finally {
      setChecking(false);
    }
  };

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="relative w-10 h-10 rounded-lg border border-white/10 bg-[#111827] hover:border-white/25 text-slate-200 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
        aria-expanded={open}
      >
        <Bell className="w-4 h-4 text-[#FFC400]" />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#E53935] text-white text-[10px] font-bold font-mono tabular-nums flex items-center justify-center border border-[#080B18]">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          className="absolute right-0 mt-2 w-[330px] sm:w-[380px] rounded-2xl border border-white/15 bg-[#111827] shadow-2xl z-50 overflow-hidden"
          role="dialog"
          aria-label="Notification Center"
        >
          {/* Header */}
          <div className="px-4 py-3.5 border-b border-white/[0.08] flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-white">
                Notifications
              </h3>
              <p className="text-[11px] text-slate-400">
                Watchlist releases & new content arrivals
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void markAllAsRead()}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#FFC400] hover:underline cursor-pointer whitespace-nowrap"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          {/* Browser Permission & Check Releases Bar */}
          <div className="px-4 py-3 bg-[#080B18]/80 border-b border-white/[0.08] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#FFF8E7] flex items-center gap-1.5">
                <BellRing className="w-3.5 h-3.5 text-[#FFC400] shrink-0" />
                <span className="truncate">
                  {permission === 'granted'
                    ? 'Browser alerts active'
                    : permission === 'denied'
                      ? 'Browser alerts blocked'
                      : permission === 'unsupported'
                        ? 'In-app alerts only'
                        : 'Enable desktop & browser alerts'}
                </span>
              </p>
            </div>

            {permission === 'default' ? (
              <button
                type="button"
                onClick={() => void requestBrowserPermission()}
                className="h-7 px-2.5 rounded-md bg-[#FFC400] hover:bg-[#FFD133] text-[#080B18] text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                Enable
              </button>
            ) : (
              <button
                type="button"
                disabled={checking}
                onClick={() => void handleCheckReleases()}
                className="h-7 px-2.5 rounded-md border border-[#FFC400]/40 bg-[#FFC400]/10 hover:bg-[#FFC400]/20 text-[#FFC400] text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-3 h-3" />
                <span>{checking ? 'Checking...' : 'Check Releases'}</span>
              </button>
            )}
          </div>

          {/* Notification Items */}
          <div className="max-h-[360px] overflow-y-auto divide-y divide-white/[0.06]">
            {notifications.length === 0 ? (
              <div className="py-10 px-4 flex flex-col items-center justify-center text-center">
                <PopcornMascot
                  size="sm"
                  caption="No alerts yet. Add upcoming films to your Watchlist to get notified."
                />
              </div>
            ) : (
              notifications.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNotificationClick(item)}
                  className={`w-full px-4 py-3 flex items-start gap-3 text-left transition-colors hover:bg-white/[0.04] cursor-pointer ${
                    !item.read ? 'bg-[#FFC400]/[0.04]' : ''
                  }`}
                >
                  <div className="w-11 aspect-[2/3] rounded-lg overflow-hidden border border-white/10 bg-[#080B18] shrink-0">
                    <SmartImage
                      src={item.posterUrl}
                      alt={item.movieTitle}
                      fallbackTitle={item.movieTitle}
                      className="w-full h-full object-cover object-center"
                    />
                  </div>
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[11px] font-semibold ${
                          item.kind === 'watchlist_release'
                            ? 'text-[#FFC400]'
                            : 'text-slate-300'
                        }`}
                      >
                        {item.kind === 'watchlist_release'
                          ? 'Watchlist Release'
                          : 'New Arrival'}
                      </span>
                      <span className="text-[11px] text-slate-500 font-mono tabular-nums shrink-0">
                        {formatRelativeTime(item.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-white truncate">
                      {item.title}
                    </p>
                    <p className="text-xs text-slate-300 line-clamp-2 leading-relaxed">
                      {item.message}
                    </p>
                  </div>
                  {!item.read && (
                    <span
                      className="w-2 h-2 rounded-full bg-[#FFC400] mt-1.5 shrink-0"
                      aria-label="Unread"
                    />
                  )}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
