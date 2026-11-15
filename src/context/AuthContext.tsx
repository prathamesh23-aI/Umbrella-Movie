import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { api } from '../lib/api';
import type {
  AuthMeResponse,
  ContinueWatchingItem,
  MovieItem,
  PlaybackPreferences,
  PublicUser,
  UserProfile,
} from '../types/umbrella';

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'info' | 'success' | 'error';
}

interface AuthContextValue {
  user: PublicUser | null;
  profiles: UserProfile[];
  activeProfile: UserProfile | null;
  watchlistIds: string[];
  continueWatching: ContinueWatchingItem[];
  watchHistory: { movie: MovieItem; watchedAt: string; episodeId?: string }[];
  authLoading: boolean;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  refreshSession: () => Promise<void>;
  toggleWatchlist: (movieId: string, title?: string) => Promise<void>;
  switchProfile: (profileId: string) => Promise<void>;
  updatePreferences: (prefs: Partial<PlaybackPreferences>) => Promise<void>;
  syncProgress: (payload: {
    movieId: string;
    episodeId?: string;
    positionSeconds: number;
    durationSeconds: number;
  }) => Promise<void>;
  logout: () => Promise<void>;
  notify: (text: string, tone?: ToastMessage['tone']) => void;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const GUEST_WATCHLIST_KEY = 'umbrella-guest-watchlist';

function getGuestWatchlist(): string[] {
  try {
    const value = localStorage.getItem(GUEST_WATCHLIST_KEY);
    const parsed: unknown = value ? JSON.parse(value) : [];
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthMeResponse>({
    user: null,
    profiles: [],
    activeProfile: null,
    watchlistIds: [],
    continueWatching: [],
    watchHistory: [],
  });
  const [authLoading, setAuthLoading] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (text: string, tone: ToastMessage['tone'] = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
      window.setTimeout(() => {
        dismissToast(id);
      }, 3600);
    },
    [dismissToast]
  );

  const refreshSession = useCallback(async () => {
    try {
      const me = await api.getMe();
      setState({ ...me, watchlistIds: me.user ? me.watchlistIds : getGuestWatchlist() });
    } catch (err) {
      console.error('Failed to load session:', err);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const toggleWatchlist = useCallback(
    async (movieId: string, title?: string) => {
      if (!state.user) {
        const guestWatchlist = getGuestWatchlist();
        const updated = guestWatchlist.includes(movieId)
          ? guestWatchlist.filter((id) => id !== movieId)
          : [...guestWatchlist, movieId];
        try {
          localStorage.setItem(GUEST_WATCHLIST_KEY, JSON.stringify(updated));
          setState((prev) => ({ ...prev, watchlistIds: updated }));
          notify(
            updated.includes(movieId)
              ? `Saved "${title ?? 'Title'}" to this browser's Watchlist.`
              : `Removed "${title ?? 'Title'}" from this browser's Watchlist.`,
            'success'
          );
        } catch {
          notify('This browser could not save your Watchlist.', 'error');
        }
        return;
      }

      const isSaved = state.watchlistIds.includes(movieId);
      // Optimistic update
      setState((prev) => ({
        ...prev,
        watchlistIds: isSaved
          ? prev.watchlistIds.filter((id) => id !== movieId)
          : [...prev.watchlistIds, movieId],
      }));

      try {
        if (isSaved) {
          await api.removeFromWatchlist(movieId);
          notify(
            title ? `Removed "${title}" from Watchlist.` : 'Removed from Watchlist.',
            'info'
          );
        } else {
          await api.addToWatchlist(movieId);
          notify(
            title ? `Added "${title}" to Watchlist.` : 'Added to Watchlist.',
            'success'
          );
        }
      } catch (err) {
        await refreshSession();
        notify(err instanceof Error ? err.message : 'Could not update Watchlist.', 'error');
      }
    },
    [state.user, state.watchlistIds, notify, refreshSession]
  );

  const switchProfile = useCallback(
    async (profileId: string) => {
      try {
        await api.activateProfile(profileId);
        await refreshSession();
        notify('Switched viewer profile.', 'success');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Failed to switch profile.', 'error');
      }
    },
    [notify, refreshSession]
  );

  const updatePreferences = useCallback(
    async (prefs: Partial<PlaybackPreferences>) => {
      try {
        await api.updatePreferences(prefs);
        await refreshSession();
        notify('Playback preferences saved.', 'success');
      } catch (err) {
        notify(
          err instanceof Error ? err.message : 'Could not update preferences.',
          'error'
        );
      }
    },
    [notify, refreshSession]
  );

  const syncProgress = useCallback(
    async (payload: {
      movieId: string;
      episodeId?: string;
      positionSeconds: number;
      durationSeconds: number;
    }) => {
      if (!state.user) return;
      try {
        await api.saveProgress(payload);
        await refreshSession();
      } catch (err) {
        console.error('Progress sync failed:', err);
      }
    },
    [state.user, refreshSession]
  );

  const logout = useCallback(async () => {
    try {
      await api.logout();
      setState({
        user: null,
        profiles: [],
        activeProfile: null,
        watchlistIds: [],
        continueWatching: [],
        watchHistory: [],
      });
      notify('Signed out of Umbrella Movie.', 'info');
    } catch {
      notify('Could not sign out.', 'error');
    }
  }, [notify]);

  return (
    <AuthContext.Provider
      value={{
        user: state.user,
        profiles: state.profiles,
        activeProfile: state.activeProfile,
        watchlistIds: state.watchlistIds,
        continueWatching: state.continueWatching,
        watchHistory: state.watchHistory,
        authLoading,
        authModalOpen,
        setAuthModalOpen,
        refreshSession,
        toggleWatchlist,
        switchProfile,
        updatePreferences,
        syncProgress,
        logout,
        notify,
        toasts,
        dismissToast,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
