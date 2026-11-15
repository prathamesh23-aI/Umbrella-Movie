import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { BellRing, X } from 'lucide-react';
import { api } from '../lib/api';
import type { MovieItem, NotificationItem } from '../types/umbrella';
import { useAuth } from './AuthContext';

export type BrowserPermissionState = NotificationPermission | 'unsupported';

interface NotificationContextValue {
  notifications: NotificationItem[];
  unreadCount: number;
  releasedWatchlistMovieIds: Set<string>;
  loading: boolean;
  permission: BrowserPermissionState;
  showPermissionPrompt: boolean;
  dismissPermissionPrompt: () => void;
  requestBrowserPermission: () => Promise<BrowserPermissionState>;
  refreshNotifications: () => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  checkForNewReleases: () => Promise<void>;
  markMovieAsReleased: (movieId: string) => Promise<MovieItem | null>;
  syncCatalogWatchlistReleases: (movies: MovieItem[]) => void;
}

const NotificationContext = createContext<NotificationContextValue | null>(null);

const MASCOT_ICON = '/assets/aistudio/Umbrella_Movie_Popcorn_Mascot_a8a791a3.png';
const PROMPT_DISMISSED_KEY = 'umbrella_notif_prompt_dismissed';

function dispatchBrowserNotification(item: NotificationItem) {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return;
  if (Notification.permission !== 'granted') return;

  try {
    const nativeNotif = new Notification(item.title, {
      body: item.message,
      icon: MASCOT_ICON,
      tag: `umbrella-${item.kind}-${item.movieId}`,
    });
    nativeNotif.onclick = () => {
      window.focus();
      window.location.hash = `#movie/${encodeURIComponent(item.movieSlug)}`;
      nativeNotif.close();
    };
  } catch (err) {
    console.error('Browser Notification failed:', err);
  }
}

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { user, activeProfile, watchlistIds, notify } = useAuth();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [permission, setPermission] = useState<BrowserPermissionState>(() =>
    typeof window !== 'undefined' && typeof Notification !== 'undefined'
      ? Notification.permission
      : 'unsupported'
  );
  const [promptDismissed, setPromptDismissed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(PROMPT_DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  });

  const seenIdsRef = useRef<Set<string>>(new Set());
  const dispatchedEventKeysRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);
  const catalogInitializedRef = useRef(false);
  const knownCatalogMovieIdsRef = useRef<Set<string>>(new Set());
  const knownReleaseStatusRef = useRef<Map<string, 'released' | 'upcoming'>>(
    new Map()
  );
  const notificationsRef = useRef<NotificationItem[]>([]);

  useEffect(() => {
    notificationsRef.current = notifications;
  }, [notifications]);

  // Reset catalog diff baseline when active profile changes (e.g. Kids <-> Adult maturity view)
  useEffect(() => {
    catalogInitializedRef.current = false;
    knownCatalogMovieIdsRef.current.clear();
  }, [activeProfile?.id]);

  // Keep permission state synced if changed externally by browser settings
  useEffect(() => {
    if (typeof window === 'undefined' || typeof Notification === 'undefined') return;
    const syncPermission = () => {
      setPermission(Notification.permission);
    };
    window.addEventListener('focus', syncPermission);
    return () => window.removeEventListener('focus', syncPermission);
  }, []);

  const dismissPermissionPrompt = useCallback(() => {
    setPromptDismissed(true);
    try {
      window.localStorage.setItem(PROMPT_DISMISSED_KEY, '1');
    } catch {
      // ignore storage errors
    }
  }, []);

  const requestBrowserPermission = useCallback(async () => {
    if (typeof window === 'undefined' || typeof Notification === 'undefined') {
      setPermission('unsupported');
      notify('Desktop notifications are not supported in this browser.', 'error');
      return 'unsupported' as const;
    }

    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      dismissPermissionPrompt();

      if (result === 'granted') {
        notify('Desktop alerts enabled! You will be notified of new catalog movies and watchlist releases.', 'success');
        try {
          new Notification('Umbrella Movie Desktop Alerts Active', {
            body: 'You will be notified when new movies join the catalog or your watchlist titles release.',
            icon: MASCOT_ICON,
            tag: 'umbrella-permission-granted',
          });
        } catch {
          // ignore if browser suppresses immediate confirmation notification
        }
      } else if (result === 'denied') {
        notify('Desktop notifications blocked. Alerts remain visible in the Notification Bell.', 'info');
      }
      return result;
    } catch {
      return permission;
    }
  }, [dismissPermissionPrompt, notify, permission]);

  const releasedWatchlistMovieIds = useMemo(() => {
    const set = new Set<string>();
    for (const item of notifications) {
      if (
        !item.read &&
        (item.kind === 'watchlist_release' || watchlistIds.includes(item.movieId))
      ) {
        set.add(item.movieId);
      }
    }
    return set;
  }, [notifications, watchlistIds]);

  const dispatchOnce = useCallback((item: NotificationItem) => {
    const key = `${item.kind}:${item.movieId}`;
    if (dispatchedEventKeysRef.current.has(key)) return;
    dispatchedEventKeysRef.current.add(key);
    dispatchBrowserNotification(item);
  }, []);

  const refreshNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getNotifications();
      if (initializedRef.current) {
        const newlyArrived = res.notifications.filter(
          (item) => !item.read && !seenIdsRef.current.has(item.id)
        );
        for (const item of newlyArrived) {
          dispatchOnce(item);
          if (
            item.kind === 'watchlist_release' ||
            item.kind === 'new_arrival' ||
            watchlistIds.includes(item.movieId)
          ) {
            notify(`${item.title}: ${item.movieTitle}`, 'success');
          }
        }
      }
      res.notifications.forEach((item) => seenIdsRef.current.add(item.id));
      initializedRef.current = true;
      setNotifications(res.notifications);
      setUnreadCount(res.unreadCount);
    } catch (err) {
      console.error('Failed to fetch notifications:', err);
    } finally {
      setLoading(false);
    }
  }, [dispatchOnce, notify, watchlistIds]);

  // Sync notifications on auth/watchlist changes + 15s background poll
  useEffect(() => {
    void refreshNotifications();
  }, [refreshNotifications, user?.id, watchlistIds.length]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      void refreshNotifications();
    }, 15000);
    return () => window.clearInterval(timer);
  }, [refreshNotifications]);

  const markAsRead = useCallback(async (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
    setUnreadCount((prev) => Math.max(0, prev - 1));
    try {
      await api.markNotificationRead(id);
    } catch {
      // ignore transient error
    }
  }, []);

  const markAllAsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnreadCount(0);
    try {
      await api.markAllNotificationsRead();
      notify('All notifications marked as read.', 'info');
    } catch {
      void refreshNotifications();
    }
  }, [notify, refreshNotifications]);

  const checkForNewReleases = useCallback(async () => {
    try {
      const { notification } = await api.checkReleases();
      seenIdsRef.current.add(notification.id);
      setNotifications((prev) => [notification, ...prev]);
      setUnreadCount((prev) => prev + 1);
      dispatchBrowserNotification(notification);
      notify(`${notification.title}: ${notification.movieTitle}`, 'success');
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Unable to check releases right now.',
        'error'
      );
    }
  }, [notify]);

  const markMovieAsReleased = useCallback(
    async (movieId: string) => {
      try {
        const { movie, notification } = await api.markMovieReleased(movieId);
        knownReleaseStatusRef.current.set(movie.id, 'released');
        knownCatalogMovieIdsRef.current.add(movie.id);
        seenIdsRef.current.add(notification.id);
        dispatchedEventKeysRef.current.add(`${notification.kind}:${movie.id}`);
        setNotifications((prev) => [notification, ...prev]);
        setUnreadCount((prev) => prev + 1);
        dispatchBrowserNotification(notification);
        notify(`${notification.title}: ${movie.title}`, 'success');
        return movie;
      } catch (err) {
        notify(
          err instanceof Error ? err.message : 'Failed to mark title as released.',
          'error'
        );
        return null;
      }
    },
    [notify]
  );

  // Detect newly added catalog movies AND watchlist movies transitioning from 'upcoming' to 'released'
  const syncCatalogWatchlistReleases = useCallback(
    (movies: MovieItem[]) => {
      const createdAlerts: NotificationItem[] = [];
      const isInitialCatalogLoad = !catalogInitializedRef.current;

      for (const m of movies) {
        const wasKnown = knownCatalogMovieIdsRef.current.has(m.id);
        knownCatalogMovieIdsRef.current.add(m.id);

        const currentStatus = m.releaseStatus ?? 'released';
        const prevStatus = knownReleaseStatusRef.current.get(m.id);
        knownReleaseStatusRef.current.set(m.id, currentStatus);

        const isWatchlisted = watchlistIds.includes(m.id);
        const transitionedToReleased =
          prevStatus === 'upcoming' && currentStatus === 'released' && isWatchlisted;
        const newlyAddedToCatalog = !isInitialCatalogLoad && !wasKnown;

        if (transitionedToReleased) {
          const alreadyUnread = notificationsRef.current.some(
            (existing) =>
              existing.movieId === m.id &&
              existing.kind === 'watchlist_release' &&
              !existing.read
          );
          if (!alreadyUnread) {
            const releaseAlert: NotificationItem = {
              id: `local-release-${m.id}-${Date.now()}`,
              movieId: m.id,
              movieSlug: m.slug,
              movieTitle: m.title,
              posterUrl: m.posterUrl,
              kind: 'watchlist_release',
              title: 'Watchlist Movie Released',
              message: `${m.title} from your Watchlist is now available to stream!`,
              createdAt: new Date().toISOString(),
              read: false,
            };
            seenIdsRef.current.add(releaseAlert.id);
            createdAlerts.push(releaseAlert);
          }
        } else if (newlyAddedToCatalog) {
          const alreadyUnread = notificationsRef.current.some(
            (existing) =>
              existing.movieId === m.id &&
              existing.kind === 'new_arrival' &&
              !existing.read
          );
          if (!alreadyUnread) {
            const arrivalAlert: NotificationItem = {
              id: `local-arrival-${m.id}-${Date.now()}`,
              movieId: m.id,
              movieSlug: m.slug,
              movieTitle: m.title,
              posterUrl: m.posterUrl,
              kind: 'new_arrival',
              title: 'New Movie Added to Catalog',
              message: `${m.title} (${m.releaseYear}) has just been added to Umbrella Movie.`,
              createdAt: new Date().toISOString(),
              read: false,
            };
            seenIdsRef.current.add(arrivalAlert.id);
            createdAlerts.push(arrivalAlert);
          }
        }
      }

      catalogInitializedRef.current = true;

      if (createdAlerts.length > 0) {
        setNotifications((prev) => [...createdAlerts, ...prev]);
        setUnreadCount((count) => count + createdAlerts.length);
        for (const alert of createdAlerts) {
          dispatchOnce(alert);
          notify(`${alert.title}: ${alert.movieTitle}`, 'success');
        }
      }
    },
    [dispatchOnce, notify, watchlistIds]
  );

  const showPermissionPrompt = permission === 'default' && !promptDismissed;

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        releasedWatchlistMovieIds,
        loading,
        permission,
        showPermissionPrompt,
        dismissPermissionPrompt,
        requestBrowserPermission,
        refreshNotifications,
        markAsRead,
        markAllAsRead,
        checkForNewReleases,
        markMovieAsReleased,
        syncCatalogWatchlistReleases,
      }}
    >
      {children}

      {showPermissionPrompt && (
        <aside
          aria-label="Desktop Notification Permission Request"
          className="fixed bottom-5 left-5 z-30 w-[calc(100vw-2.5rem)] max-w-sm rounded-2xl border border-[#FFC400]/35 bg-[#111827]/95 backdrop-blur-md p-4 shadow-2xl"
        >
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FFC400]/15 border border-[#FFC400]/35 flex items-center justify-center shrink-0">
              <BellRing className="w-5 h-5 text-[#FFC400]" />
            </div>
            <div className="flex-1 min-w-0 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <h4 className="font-display text-sm font-bold text-[#FFF8E7]">
                  Enable Desktop Notifications
                </h4>
                <button
                  type="button"
                  onClick={dismissPermissionPrompt}
                  className="text-slate-400 hover:text-white cursor-pointer shrink-0"
                  aria-label="Dismiss notification permission request"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Get instant desktop alerts when new movies join the catalog or titles from your Watchlist are released.
              </p>
              <div className="flex items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => void requestBrowserPermission()}
                  className="h-8 px-3.5 rounded-lg bg-[#FFC400] hover:bg-[#FFD133] text-[#080B18] text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  Allow Alerts
                </button>
                <button
                  type="button"
                  onClick={dismissPermissionPrompt}
                  className="h-8 px-3 rounded-lg border border-white/10 text-xs text-slate-300 hover:text-white cursor-pointer whitespace-nowrap"
                >
                  Not Now
                </button>
              </div>
            </div>
          </div>
        </aside>
      )}
    </NotificationContext.Provider>
  );
}

export function useNotifications(): NotificationContextValue {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error('useNotifications must be used inside NotificationProvider');
  }
  return ctx;
}
