import { lazy, Suspense, useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Search, X } from 'lucide-react';
import { AdSlot } from './components/AdSlot';
import { NativeAdBanner } from './components/NativeAdBanner';
import { Footer, type FooterTopic } from './components/Footer';
import { GenreAndCollectionsSection } from './components/GenreAndCollectionsSection';
import { HeroSection } from './components/HeroSection';
import { MovieCard } from './components/MovieCard';
import { MobileBottomNav } from './components/MobileBottomNav';
import { Navbar, type NavSection } from './components/Navbar';
import { PopcornMascot } from './components/PopcornMascot';
import { RecentUpdatesSection } from './components/RecentUpdatesSection';
import { ComingSoonSection } from './components/ComingSoonSection';
import { SwimlaneRow } from './components/SwimlaneRow';
import type { DashboardTab } from './components/UserDashboardView';
import { AdvertisingProvider } from './context/AdvertisingContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import {
  NotificationProvider,
  useNotifications,
} from './context/NotificationContext';
import { api, comparePopularityPriority, compareTitles, computeWordRelevance, matchesAlphabetLetter } from './lib/api';
import { start5MinuteAdRefreshLoop, triggerDirectAd } from './lib/adNetwork';
import type { CatalogResponse, Episode, MovieItem } from './types/umbrella';

const ALPHABET_INDEX = [
  'All',
  '#',
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M',
  'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z',
];

import { MovieDetailView } from './components/MovieDetailView';
import { Jailer2View } from './components/Jailer2View';
import { RamayanaView } from './components/RamayanaView';

function safeLazy<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>
): React.LazyExoticComponent<T> {
  return lazy(async () => {
    try {
      return await factory();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (
        msg.includes('Failed to fetch dynamically imported module') ||
        msg.includes('error loading dynamically imported module') ||
        msg.includes('Importing a module script failed')
      ) {
        const reloadKey = 'umbrella_chunk_reload_ts';
        const last = sessionStorage.getItem(reloadKey);
        const now = Date.now();
        if (!last || now - Number(last) > 8000) {
          sessionStorage.setItem(reloadKey, String(now));
          window.location.reload();
          return new Promise<{ default: T }>(() => {});
        }
      }
      throw err;
    }
  });
}

const ComingSoonView = safeLazy(() =>
  import('./components/ComingSoonView').then((module) => ({ default: module.ComingSoonView }))
);
const UserDashboardView = safeLazy(() =>
  import('./components/UserDashboardView').then((module) => ({ default: module.UserDashboardView }))
);
const SearchOverlay = safeLazy(() =>
  import('./components/SearchOverlay').then((module) => ({ default: module.SearchOverlay }))
);
const VideoPlayerModal = safeLazy(() =>
  import('./components/VideoPlayerModal').then((module) => ({ default: module.VideoPlayerModal }))
);

export type CuratedCatalogType =
  | 'recently_added_movies'
  | 'recently_added_series'
  | 'recently_updated'
  | 'top_10'
  | 'popular_series'
  | 'blockbuster_movies'
  | 'top_rated'
  | 'action_scifi'
  | null;

function getCuratedCatalogTitle(view: CuratedCatalogType): string {
  switch (view) {
    case 'recently_added_movies':
      return 'Recently Added Movies';
    case 'recently_added_series':
      return 'Recently Added Web Series & TV Shows';
    case 'recently_updated':
      return 'Recently Updated Movies & Series';
    case 'top_10':
      return 'Top 10 in Movies & TV Today';
    case 'popular_series':
      return 'Popular TV Shows & Web Series';
    case 'blockbuster_movies':
      return 'Blockbuster Movies';
    case 'top_rated':
      return 'Critically Acclaimed & Top Rated';
    case 'action_scifi':
      return 'Action, Sci-Fi & Adrenaline';
    default:
      return 'Explore Titles';
  }
}

function getCuratedCatalogSubtitle(view: CuratedCatalogType): string {
  switch (view) {
    case 'recently_added_movies':
      return 'Freshly released and updated movies with 7 HD stream servers.';
    case 'recently_added_series':
      return 'Latest binge-worthy seasons and episodes streaming in 1080p.';
    case 'recently_updated':
      return 'All recently added movies and series in one curated destination.';
    case 'top_10':
      return 'The 10 most popular and trending titles across all streaming platforms today.';
    case 'popular_series':
      return 'Top-ranking web series and bingeable television hits.';
    case 'blockbuster_movies':
      return 'High-budget theatrical hits, fan-favorites, and box office smashes.';
    case 'top_rated':
      return 'Highest IMDb-rated masterpieces and critically acclaimed cinema.';
    case 'action_scifi':
      return 'High-octane action, mind-bending sci-fi, and pulse-pounding thrillers.';
    default:
      return 'Browse all titles available to stream on Umbrella Movie.';
  }
}

function ToastStack() {
  const { toasts, dismissToast } = useAuth();
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`rounded-xl border px-4 py-3 text-sm shadow-2xl flex items-center justify-between gap-3 backdrop-blur-md ${
            toast.tone === 'error'
              ? 'border-[#E53935]/50 bg-[#111827]/95 text-rose-200'
              : toast.tone === 'success'
                ? 'border-[#FFC400]/50 bg-[#111827]/95 text-white'
                : 'border-white/15 bg-[#111827]/95 text-slate-200'
          }`}
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            className="text-slate-400 hover:text-white cursor-pointer shrink-0"
            aria-label="Dismiss notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
}

function UmbrellaAppShell() {
  const {
    activeProfile,
    watchlistIds,
    continueWatching,
  } = useAuth();
  const { syncCatalogWatchlistReleases } = useNotifications();

  const [catalog, setCatalog] = useState<CatalogResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [activeSection, setActiveSection] = useState<NavSection>(() => {
    if (typeof window !== 'undefined' && window.location.hash === '#coming-soon') {
      return 'coming-soon';
    }
    return 'home';
  });
  const [dashboardTab, setDashboardTab] = useState<DashboardTab>('library');
  const [selectedSlug, setSelectedSlug] = useState<string | null>(() => {
    const hash = window.location.hash;
    if (hash.startsWith('#movie/')) {
      return decodeURIComponent(hash.slice('#movie/'.length));
    }
    return null;
  });
  const [detailPlayConfig, setDetailPlayConfig] = useState<{
    autoPlay?: boolean;
    episodeId?: string;
    serverIndex?: number;
  } | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchInitialGenre, setSearchInitialGenre] = useState('All');
  const [catalogQuery, setCatalogQuery] = useState('');
  const deferredCatalogQuery = useDeferredValue(catalogQuery);

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchInitialGenre('All');
        setSearchOpen((prev) => !prev);
      } else if (
        e.key === '/' &&
        !searchOpen &&
        !['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName || '')
      ) {
        e.preventDefault();
        setSearchInitialGenre('All');
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, [searchOpen]);
  const [selectedLetter, setSelectedLetter] = useState('All');
  const [selectedGenreTab, setSelectedGenreTab] = useState('All');
  const [selectedLanguage, setSelectedLanguage] = useState('All');
  const [selectedRegion, setSelectedRegion] = useState('All');
  const [selectedTypeFilter, setSelectedTypeFilter] = useState<'all' | 'movie' | 'series'>('all');
  const [selectedCollectionId, setSelectedCollectionId] = useState<string | null>(null);
  const [catalogSort, setCatalogSort] = useState<
    'default' | 'popular' | 'rating' | 'newest' | 'oldest' | 'title' | 'recent'
  >('default');
  const [selectedCuratedView, setSelectedCuratedView] = useState<CuratedCatalogType>(null);
  const [requestedFooterTopic, setRequestedFooterTopic] = useState<FooterTopic>(null);
  const [facetBrowse, setFacetBrowse] = useState(false);
  const [catalogPageSize, setCatalogPageSize] = useState(48);
  const [playerState, setPlayerState] = useState<{
    movie: MovieItem;
    episode?: Episode;
    initialPositionSec?: number;
    initialServerIndex?: number;
  } | null>(null);

  useEffect(() => {
    setCatalogPageSize(48);
  }, [
    activeSection,
    selectedTypeFilter,
    selectedGenreTab,
    selectedLanguage,
    selectedRegion,
    selectedCollectionId,
    catalogSort,
    catalogQuery,
    selectedLetter,
    selectedCuratedView,
  ]);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await api.getCatalog({}, (partial) => {
        setCatalog(partial);
        setLoading(false);
      });
      setCatalog(data);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Could not load movie catalog.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog, activeProfile?.id]);

  useEffect(() => {
    if (catalog && Array.isArray(catalog.allItems)) {
      syncCatalogWatchlistReleases(catalog.allItems);
    }
  }, [catalog, syncCatalogWatchlistReleases]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Initialize 5-minute Auto-Refresh Monetization loop (direct ad is restricted to movie server play buttons only)
  useEffect(() => {
    const cleanup5MinLoop = start5MinuteAdRefreshLoop();
    return () => {
      cleanup5MinLoop();
    };
  }, []);

  // Sync browser path and hash navigation for shareable detail pages and SEO crawler indexing
  useEffect(() => {
    const handleUrlRoute = () => {
      const pathname = window.location.pathname;
      if (pathname.startsWith('/movie/')) {
        const pathSlug = decodeURIComponent(pathname.slice('/movie/'.length)).replace(/\/$/, '');
        if (pathSlug) {
          setSelectedSlug(pathSlug);
          return;
        }
      }

      const hash = window.location.hash;
      if (hash.startsWith('#movie/')) {
        setSelectedSlug(decodeURIComponent(hash.slice('#movie/'.length)));
      } else if (hash === '#coming-soon') {
        setSelectedSlug(null);
        setActiveSection('coming-soon');
      } else {
        setSelectedSlug(null);
      }
    };

    handleUrlRoute();
    window.addEventListener('hashchange', handleUrlRoute);
    window.addEventListener('popstate', handleUrlRoute);
    return () => {
      window.removeEventListener('hashchange', handleUrlRoute);
      window.removeEventListener('popstate', handleUrlRoute);
    };
  }, []);

  const openMovieDetail = useCallback((movie: MovieItem) => {
    setSelectedSlug(movie.slug);
    window.location.hash = `#movie/${encodeURIComponent(movie.slug)}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const closeMovieDetail = useCallback(() => {
    setSelectedSlug(null);
    setDetailPlayConfig(null);
    if (window.location.hash.startsWith('#movie/')) {
      if (activeSection === 'coming-soon') {
        window.location.hash = '#coming-soon';
      } else {
        history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    }
  }, [activeSection]);

  const handleNavigate = useCallback(
    (section: NavSection) => {
      closeMovieDetail();
      setSelectedCuratedView(null);
      setActiveSection(section);
      if (section === 'dashboard') {
        setDashboardTab('library');
      }
      if (section === 'movies') {
        setSelectedTypeFilter('movie');
      } else if (section === 'series') {
        setSelectedTypeFilter('series');
      } else {
        setSelectedTypeFilter('all');
      }
      if (section === 'coming-soon') {
        window.location.hash = '#coming-soon';
      } else if (window.location.hash === '#coming-soon') {
        history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      setCatalogQuery('');
      setSelectedLetter('All');
      setSelectedGenreTab('All');
      setSelectedLanguage('All');
      setSelectedRegion('All');
      setSelectedCollectionId(null);
      setCatalogSort('default');
      setFacetBrowse(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [closeMovieDetail]
  );

  const openCuratedCatalog = useCallback(
    (view: CuratedCatalogType) => {
      closeMovieDetail();
      setSelectedCuratedView(view);
      setActiveSection('movies');
      if (view === 'recently_added_series' || view === 'popular_series') {
        setSelectedTypeFilter('series');
      } else if (view === 'recently_added_movies' || view === 'blockbuster_movies') {
        setSelectedTypeFilter('movie');
      } else {
        setSelectedTypeFilter('all');
      }
      setCatalogQuery('');
      setSelectedLetter('All');
      setSelectedGenreTab('All');
      setSelectedLanguage('All');
      setSelectedRegion('All');
      setSelectedCollectionId(null);
      if (view === 'top_10' || view === 'top_rated') {
        setCatalogSort('rating');
      } else if (view === 'popular_series' || view === 'blockbuster_movies') {
        setCatalogSort('popular');
      } else {
        setCatalogSort('recent');
      }
      setFacetBrowse(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [closeMovieDetail]
  );

  const selectCatalogGenre = useCallback((genre: string) => {
    closeMovieDetail();
    setSelectedCuratedView(null);
    setActiveSection('movies');
    setCatalogQuery('');
    setSelectedLetter('All');
    setSelectedTypeFilter('all');
    setSelectedGenreTab(genre);
    setSelectedLanguage('All');
    setSelectedRegion('All');
    setSelectedCollectionId(null);
    setCatalogSort('default');
    setFacetBrowse(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [closeMovieDetail]);

  const selectCatalogCollection = useCallback((collectionId: string) => {
    closeMovieDetail();
    setSelectedCuratedView(null);
    setActiveSection('movies');
    setCatalogQuery('');
    setSelectedLetter('All');
    setSelectedTypeFilter('all');
    setSelectedGenreTab('All');
    setSelectedLanguage('All');
    setSelectedRegion('All');
    setSelectedCollectionId(collectionId);
    setCatalogSort('default');
    setFacetBrowse(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [closeMovieDetail]);

  const selectCatalogCategory = useCallback((category: 'top_rated' | 'recent') => {
    openCuratedCatalog(category === 'top_rated' ? 'top_rated' : 'recently_updated');
  }, [openCuratedCatalog]);

  const selectMovieBySlug = useCallback(
    (slug: string) => {
      const match = catalog?.allItems.find((m) => m.slug === slug);
      if (match) {
        openMovieDetail(match);
      } else {
        setSelectedSlug(slug);
        window.location.hash = `#movie/${encodeURIComponent(slug)}`;
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [catalog?.allItems, openMovieDetail]
  );

  const handlePlayMovie = useCallback(
    (
      movie: MovieItem,
      episode?: Episode,
      _initialPos?: number,
      initialServerIndex?: number
    ) => {
      setDetailPlayConfig({
        autoPlay: true,
        episodeId: episode?.id,
        serverIndex: initialServerIndex ?? 0,
      });
      openMovieDetail(movie);
    },
    [openMovieDetail]
  );

  const isPlayable = useCallback((movie: MovieItem) => {
    return Boolean(
      movie.releaseStatus === 'released' ||
      movie.slug === 'jailer-2' ||
      movie.slug === 'ramayana-rise-of-a-legend' ||
      movie.slug === 'peddi' ||
      movie.mediaAssets.length > 0 ||
      movie.embedServers?.length ||
      movie.episodes?.some((ep) => ep.mediaAssets.length > 0 || ep.embedServers?.length)
    );
  }, []);

  const upcomingMovies = useMemo(() => {
    if (!catalog || !Array.isArray(catalog.allItems)) return [];
    return catalog.allItems.filter(
      (m) => m.releaseStatus === 'upcoming' && !isPlayable(m)
    );
  }, [catalog, isPlayable]);

  const playableMovies = useMemo(() => {
    if (!catalog || !Array.isArray(catalog.allItems)) return [];
    return catalog.allItems.filter((m) => isPlayable(m));
  }, [catalog, isPlayable]);

  // Netflix-style curated swimlanes
  const top10Row = useMemo(() => {
    if (!catalog) return [];
    const list: MovieItem[] = [];
    const seen = new Set<string>();
    for (const item of catalog.trending || []) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        list.push(item);
      }
      if (list.length >= 10) break;
    }
    if (list.length < 10) {
      for (const item of catalog.heroItems || []) {
        if (!seen.has(item.id)) {
          seen.add(item.id);
          list.push(item);
        }
        if (list.length >= 10) break;
      }
    }
    return list;
  }, [catalog]);

  const popularSeriesRow = useMemo(() => {
    if (!catalog?.allItems) return [];
    return [...catalog.allItems]
      .filter((item) => item.type === 'series' && item.releaseStatus !== 'upcoming')
      .sort(
        (a, b) =>
          (Number(b.popularityScore) || 0) - (Number(a.popularityScore) || 0) ||
          (Number(b.imdbRating) || 0) - (Number(a.imdbRating) || 0)
      )
      .slice(0, 24);
  }, [catalog?.allItems]);

  const blockbusterMoviesRow = useMemo(() => {
    if (!catalog?.allItems) return [];
    return [...catalog.allItems]
      .filter((item) => item.type === 'movie' && item.releaseStatus !== 'upcoming')
      .sort(
        (a, b) =>
          (Number(b.popularityScore) || 0) - (Number(a.popularityScore) || 0) ||
          (Number(b.imdbRating) || 0) - (Number(a.imdbRating) || 0)
      )
      .slice(0, 24);
  }, [catalog?.allItems]);

  const topRatedRow = useMemo(() => {
    if (!catalog?.topRated) return [];
    return catalog.topRated.slice(0, 24);
  }, [catalog?.topRated]);

  const actionSciFiRow = useMemo(() => {
    if (!catalog?.allItems) return [];
    return catalog.allItems
      .filter(
        (item) =>
          item.releaseStatus !== 'upcoming' &&
          (item.genres?.includes('Action') ||
            item.genres?.includes('Sci-Fi') ||
            item.genres?.includes('Thriller') ||
            item.genres?.includes('Adventure'))
      )
      .slice(0, 24);
  }, [catalog?.allItems]);

  const availableLanguages = useMemo(() => {
    if (!catalog?.allItems) return ['All'];
    const set = new Set<string>();
    for (const m of catalog.allItems) {
      if (m.language && m.language.trim()) set.add(m.language.trim());
    }
    return ['All', ...Array.from(set).sort()];
  }, [catalog?.allItems]);

  const availableRegions = useMemo(() => {
    if (!catalog?.allItems) return ['All'];
    const set = new Set<string>();
    for (const m of catalog.allItems) {
      if (m.country && m.country.trim()) set.add(m.country.trim());
    }
    return ['All', ...Array.from(set).sort()];
  }, [catalog?.allItems]);

  const filteredMoviesSection = useMemo(() => {
    if (!catalog || !Array.isArray(catalog.allItems)) return [];
    let list = catalog.allItems;

    // 1. Curated Catalog Slice Filtering (Opens ONLY that catalog, not the entire list!)
    if (selectedCuratedView === 'recently_added_movies') {
      list = list.filter((m) => Boolean(m.isRecentlyAdded) && m.type === 'movie');
    } else if (selectedCuratedView === 'recently_added_series') {
      list = list.filter((m) => Boolean(m.isRecentlyAdded) && m.type === 'series');
    } else if (selectedCuratedView === 'recently_updated') {
      list = list.filter((m) => Boolean(m.isRecentlyAdded));
    } else if (selectedCuratedView === 'top_10') {
      const top10Ids = new Set(top10Row.map((m) => m.id));
      list = list.filter((m) => top10Ids.has(m.id));
    } else if (selectedCuratedView === 'popular_series') {
      list = list.filter((m) => m.type === 'series' && m.releaseStatus !== 'upcoming');
    } else if (selectedCuratedView === 'blockbuster_movies') {
      list = list.filter((m) => m.type === 'movie' && m.releaseStatus !== 'upcoming');
    } else if (selectedCuratedView === 'top_rated') {
      list = list.filter((m) => (m.imdbRating || 0) >= 7.8 && m.releaseStatus !== 'upcoming');
    } else if (selectedCuratedView === 'action_scifi') {
      list = list.filter(
        (item) =>
          item.releaseStatus !== 'upcoming' &&
          (item.genres?.includes('Action') ||
            item.genres?.includes('Sci-Fi') ||
            item.genres?.includes('Thriller') ||
            item.genres?.includes('Adventure'))
      );
    } else {
      // Content Type Filter (All / Movies / Web Series)
      if (selectedTypeFilter === 'movie') {
        list = list.filter((m) => m.type === 'movie');
      } else if (selectedTypeFilter === 'series') {
        list = list.filter((m) => m.type === 'series');
      } else if (activeSection === 'movies' && !facetBrowse) {
        list = list.filter((m) => m.type === 'movie');
      } else if (activeSection === 'series' && !facetBrowse) {
        list = list.filter((m) => m.type === 'series');
      } else if (activeSection === 'coming-soon') {
        list = upcomingMovies;
      } else if (activeSection === 'watchlist') {
        list = list.filter((m) => watchlistIds.includes(m.id));
      }
    }

    // A-Z Alphabetical Index Filter
    if (selectedLetter !== 'All') {
      list = list.filter((m) => matchesAlphabetLetter(m.title, selectedLetter));
    }

    if (selectedGenreTab !== 'All') {
      list = list.filter((m) => Array.isArray(m.genres) && m.genres.includes(selectedGenreTab));
    }
    if (selectedLanguage !== 'All') {
      list = list.filter((m) => m.language === selectedLanguage);
    }
    if (selectedRegion !== 'All') {
      list = list.filter((m) => m.country === selectedRegion);
    }
    if (selectedCollectionId) {
      const collection = catalog.collections.find((item) => item.id === selectedCollectionId);
      list = collection ? list.filter((movie) => collection.movieIds.includes(movie.id)) : [];
    }

    // Word-level token relevance search (e.g. "Avengers" or "Doomsday")
    const hasQuery = Boolean(deferredCatalogQuery && deferredCatalogQuery.trim());
    const scoreMap = new Map<string, number>();

    if (hasQuery) {
      const q = deferredCatalogQuery.trim();
      const matched: MovieItem[] = [];
      for (const m of list) {
        const score = computeWordRelevance(m, q);
        if (score > 0) {
          scoreMap.set(m.id, score);
          matched.push(m);
        }
      }
      list = matched;
    }

    const sorted = [...list];
    if (selectedCuratedView === 'top_10' && !hasQuery && (catalogSort === 'default' || catalogSort === 'rating')) {
      const orderMap = new Map(top10Row.map((m, idx) => [m.id, idx]));
      sorted.sort((a, b) => (orderMap.get(a.id) ?? 99) - (orderMap.get(b.id) ?? 99));
    } else if (catalogSort === 'rating') {
      sorted.sort(
        (a, b) =>
          (Number(b.imdbRating) || 0) - (Number(a.imdbRating) || 0) ||
          (Number(b.popularityScore) || 0) - (Number(a.popularityScore) || 0)
      );
    } else if (catalogSort === 'popular') {
      sorted.sort(
        (a, b) =>
          (Number(b.popularityScore) || 0) - (Number(a.popularityScore) || 0) ||
          (Number(b.imdbRating) || 0) - (Number(a.imdbRating) || 0)
      );
    } else if (catalogSort === 'newest') {
      sorted.sort(
        (a, b) =>
          (Number(b.releaseYear) || 0) - (Number(a.releaseYear) || 0) ||
          (Number(b.imdbRating) || 0) - (Number(a.imdbRating) || 0)
      );
    } else if (catalogSort === 'oldest') {
      sorted.sort(
        (a, b) =>
          (Number(a.releaseYear) || 0) - (Number(b.releaseYear) || 0) ||
          (Number(b.imdbRating) || 0) - (Number(a.imdbRating) || 0)
      );
    } else if (catalogSort === 'title') {
      sorted.sort(compareTitles);
    } else if (catalogSort === 'recent' || selectedCuratedView?.startsWith('recently_')) {
      sorted.sort((a, b) => {
        const aRank = (a as any).heroRank || (a as any).recentUpdateRank || 9999;
        const bRank = (b as any).heroRank || (b as any).recentUpdateRank || 9999;
        if (aRank !== bRank) return aRank - bRank;
        return (
          (Number(b.releaseYear) || 0) - (Number(a.releaseYear) || 0) ||
          (Number(b.imdbRating) || 0) - (Number(a.imdbRating) || 0)
        );
      });
    } else if (hasQuery) {
      // Relevance sorting when query is present (name match relevance tier, then popularity/recent rank)
      sorted.sort((a, b) => {
        const scoreDiff = (scoreMap.get(b.id) || 0) - (scoreMap.get(a.id) || 0);
        if (scoreDiff !== 0) return scoreDiff;
        return comparePopularityPriority(a, b);
      });
    } else if (selectedLetter !== 'All') {
      // When browsing A-Z index and sort is default, sort alphabetically
      sorted.sort(compareTitles);
    }
    return sorted;
  }, [
    catalog,
    selectedCuratedView,
    top10Row,
    activeSection,
    selectedTypeFilter,
    selectedGenreTab,
    selectedLanguage,
    selectedRegion,
    selectedCollectionId,
    catalogSort,
    deferredCatalogQuery,
    selectedLetter,
    facetBrowse,
    watchlistIds,
    upcomingMovies,
  ]);

  return (
    <div className="min-h-screen flex flex-col bg-[#080B18] text-white pb-16 xl:pb-0">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-[#FFC400] focus:px-4 focus:py-3 focus:font-semibold focus:text-[#080B18]"
      >
        Skip to content
      </a>
      <Navbar
        activeSection={activeSection}
        onNavigate={handleNavigate}
        genres={catalog?.genres ?? []}
        collections={catalog?.collections ?? []}
        onSelectGenre={selectCatalogGenre}
        onSelectCollection={selectCatalogCollection}
        onSelectCategory={selectCatalogCategory}
        onOpenSOS={(topic) => setRequestedFooterTopic(topic)}
        onOpenSearch={() => {
          setSearchInitialGenre('All');
          setSearchOpen(true);
        }}
        onSelectMovieSlug={(slug) => {
          setSelectedSlug(slug);
          window.location.hash = `#movie/${encodeURIComponent(slug)}`;
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      <main id="main-content" tabIndex={-1} className="flex-1">
        {!isOnline && (
          <div className="border-b border-[#FFC400]/30 bg-[#111827] px-4 sm:px-8 py-4">
            <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <PopcornMascot size="sm" variant="offline" badgeText="Offline" />
                <div>
                  <p className="text-sm font-semibold text-[#FFF8E7]">
                    You are currently offline
                  </p>
                  <p className="text-xs text-slate-400">
                    Popcorn is resting in the cinema chair until your connection returns.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void loadCatalog()}
                className="h-9 px-4 rounded-lg bg-[#FFC400] text-[#080B18] text-xs font-semibold cursor-pointer shrink-0"
              >
                Reconnect
              </button>
            </div>
          </div>
        )}

        {loading && !catalog ? (
          <div className="min-h-[70vh] flex flex-col items-center justify-center px-4">
            <PopcornMascot
              size="lg"
              variant="bounce"
              caption="Popcorn is grabbing fresh reels... Loading Umbrella Movie."
            />
          </div>
        ) : loadError && !catalog ? (
          <div className="max-w-lg mx-auto py-24 px-4 text-center space-y-5">
            <PopcornMascot size="lg" variant="confused" badgeText="Error" caption={loadError} />
            <button
              type="button"
              onClick={() => void loadCatalog()}
              className="h-11 px-6 rounded-xl bg-[#FFC400] text-[#080B18] font-semibold text-sm cursor-pointer"
            >
              Retry Connection
            </button>
          </div>
        ) : selectedSlug ? (
          <Suspense fallback={<div className="min-h-[50vh] grid place-items-center text-sm text-slate-400">Loading title details…</div>}>
          {selectedSlug === 'jailer-2' ? (
            <Jailer2View
              onBack={closeMovieDetail}
              relatedMovies={catalog?.popular.filter((movie) => movie.slug !== 'jailer-2').slice(0, 10) || []}
              onSelectMovie={openMovieDetail}
              onPlayMovie={(movie) => handlePlayMovie(movie)}
            />
          ) : selectedSlug === 'ramayana-rise-of-a-legend' ? (
            <RamayanaView onBack={closeMovieDetail} />
          ) : (
            <MovieDetailView
              slug={selectedSlug}
              onBack={closeMovieDetail}
              onSelectMovie={openMovieDetail}
              onPlay={(m, ep, sIdx) => handlePlayMovie(m, ep, undefined, sIdx)}
              onCatalogRefresh={() => void loadCatalog()}
              initialAutoPlay={detailPlayConfig?.autoPlay}
              initialEpisodeId={detailPlayConfig?.episodeId}
              initialServerIndex={detailPlayConfig?.serverIndex}
            />
          )}
          </Suspense>
        ) : activeSection === 'dashboard' && catalog ? (
          <Suspense fallback={<div className="min-h-[50vh] grid place-items-center text-sm text-slate-400">Loading your dashboard…</div>}>
          <UserDashboardView
            allMovies={catalog.allItems}
            initialTab={dashboardTab}
            onSelectMovie={openMovieDetail}
            onPlayMovie={(m, pos) => handlePlayMovie(m, m.episodes?.[0], pos)}
          />
          </Suspense>
        ) : activeSection === 'home' && catalog ? (
          <>
            <HeroSection
              items={catalog.heroItems}
              onPlay={(m) => handlePlayMovie(m)}
              onSelectMovie={openMovieDetail}
            />

            <div className="max-w-[1440px] mx-auto px-4 sm:px-8 pt-4 sm:pt-6 relative z-10 pb-20 space-y-12">
              {/* Row 1: Netflix Iconic Top 10 Row */}
              {top10Row.length > 0 && (
                <SwimlaneRow
                  title="Top 10 in Movies & TV Today"
                  subtitle="Most watched across all platforms"
                  items={top10Row.map((movie) => ({ movie }))}
                  onSelectMovie={openMovieDetail}
                  onPlayMovie={(movie: MovieItem) => handlePlayMovie(movie)}
                  onViewAll={() => openCuratedCatalog('top_10')}
                  isTop10={true}
                />
              )}

              {/* Row 2: Continue Watching (if active watch progress) */}
              {continueWatching.length > 0 && (
                <SwimlaneRow
                  title="Continue Watching"
                  subtitle="Pick up where you left off"
                  items={continueWatching.map((cw) => {
                    const pct =
                      cw.progress.durationSeconds > 0
                        ? Math.round(
                            (cw.progress.positionSeconds /
                              cw.progress.durationSeconds) *
                              100
                          )
                        : 0;
                    return { movie: cw.movie, progressPercent: pct };
                  })}
                  onSelectMovie={openMovieDetail}
                  onPlayMovie={(movie: MovieItem) => handlePlayMovie(movie)}
                />
              )}

              {/* Row 3: Popular TV Shows & Web Series */}
              {popularSeriesRow.length > 0 && (
                <SwimlaneRow
                  title="Popular TV Shows & Web Series"
                  subtitle="Stream all seasons with 7 high-speed HD servers"
                  items={popularSeriesRow.map((movie) => ({
                    movie,
                    subtitleNote: `${movie.episodes?.length || 0} Episodes`,
                  }))}
                  onSelectMovie={openMovieDetail}
                  onPlayMovie={(movie: MovieItem) => handlePlayMovie(movie)}
                  onViewAll={() => openCuratedCatalog('popular_series')}
                />
              )}

              {/* Row 4: Blockbuster Movies */}
              {blockbusterMoviesRow.length > 0 && (
                <SwimlaneRow
                  title="Blockbuster Movies"
                  subtitle="Highest rated hits and theatrical releases"
                  items={blockbusterMoviesRow.map((movie) => ({
                    movie,
                    subtitleNote: `${movie.releaseYear} · ${movie.genres[0] || 'Film'}`,
                  }))}
                  onSelectMovie={openMovieDetail}
                  onPlayMovie={(movie: MovieItem) => handlePlayMovie(movie)}
                  onViewAll={() => openCuratedCatalog('blockbuster_movies')}
                />
              )}

              {/* Row 5: Critically Acclaimed & Top Rated */}
              {topRatedRow.length > 0 && (
                <SwimlaneRow
                  title="Critically Acclaimed & Top Rated"
                  subtitle="Certified fresh and fan-favorite masterpieces"
                  items={topRatedRow.map((movie) => ({
                    movie,
                    subtitleNote: `★ ${movie.imdbRating.toFixed(1)} IMDb`,
                  }))}
                  onSelectMovie={openMovieDetail}
                  onPlayMovie={(movie: MovieItem) => handlePlayMovie(movie)}
                  onViewAll={() => openCuratedCatalog('top_rated')}
                />
              )}

              {/* Row 6: Action & Sci-Fi Thrillers */}
              {actionSciFiRow.length > 0 && (
                <SwimlaneRow
                  title="Action, Sci-Fi & Adrenaline"
                  subtitle="High-octane blockbusters ready to stream"
                  items={actionSciFiRow.map((movie) => ({
                    movie,
                    subtitleNote: `${movie.releaseYear} · ${movie.language}`,
                  }))}
                  onSelectMovie={openMovieDetail}
                  onPlayMovie={(movie: MovieItem) => handlePlayMovie(movie)}
                  onViewAll={() => openCuratedCatalog('action_scifi')}
                />
              )}

              {/* Row 7: Recently Added & Fresh Releases */}
              <RecentUpdatesSection
                movies={catalog.allItems
                  .filter((item) => item.isRecentlyAdded && item.type === 'movie')
                  .sort((a, b) => {
                    const aRank = (a as any).heroRank || (a as any).recentUpdateRank || 9999;
                    const bRank = (b as any).heroRank || (b as any).recentUpdateRank || 9999;
                    if (aRank !== bRank) return aRank - bRank;
                    return (b.releaseYear || 0) - (a.releaseYear || 0);
                  })
                  .slice(0, 36)}
                series={catalog.allItems
                  .filter((item) => item.isRecentlyAdded && item.type === 'series')
                  .sort((a, b) => {
                    const aRank = (a as any).heroRank || (a as any).recentUpdateRank || 9999;
                    const bRank = (b as any).heroRank || (b as any).recentUpdateRank || 9999;
                    if (aRank !== bRank) return aRank - bRank;
                    return (b.releaseYear || 0) - (a.releaseYear || 0);
                  })
                  .slice(0, 36)}
                onSelectMovie={openMovieDetail}
                onPlayMovie={(movie) => handlePlayMovie(movie)}
                onBrowseMovies={() => openCuratedCatalog('recently_added_movies')}
                onBrowseSeries={() => openCuratedCatalog('recently_added_series')}
              />

              {/* Sponsored Cinema Partner Ad Banner */}
              <AdSlot
                placement="between_sections"
                format="display_banner"
                onSelectMovieSlug={(slug) => {
                  const target = catalog.allItems.find((m) => m.slug === slug);
                  if (target) openMovieDetail(target);
                }}
              />

              {/* Dedicated Coming Soon Showcase Section on Homepage */}
              <ComingSoonSection
                upcomingTitles={upcomingMovies}
                onSelectMovie={openMovieDetail}
                onExploreAllComingSoon={() => handleNavigate('coming-soon')}
              />

              {/* Native Banner Ad Container with 5-Minute Auto-Refresh */}
              <NativeAdBanner />

              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#FFC400]">
                      Ready to stream now
                    </p>
                    <h2 className="mt-1 font-display text-xl sm:text-2xl font-bold text-white">
                      Explore All Streamable Titles
                    </h2>
                  </div>
                  <span className="text-xs text-slate-400">
                    {playableMovies.length} streamable titles with HD player
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-5">
                  {playableMovies.map((movie) => (
                    <MovieCard
                      key={movie.id}
                      movie={movie}
                      onSelect={openMovieDetail}
                      onPlay={(m) => handlePlayMovie(m)}
                    />
                  ))}
                </div>
              </div>
            </div>
          </>
        ) : activeSection === 'coming-soon' && catalog ? (
          <Suspense fallback={<div className="min-h-[50vh] grid place-items-center text-sm text-slate-400">Loading Coming Soon Slate…</div>}>
            <ComingSoonView
              upcomingTitles={upcomingMovies}
              onSelectMovie={openMovieDetail}
              onBackHome={() => handleNavigate('home')}
            />
          </Suspense>
        ) : catalog ? (
          /* Filtered Catalog Views: Movies / TV Shows / Genres / Watchlist */
          <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-10 space-y-8">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-white/[0.08] pb-6">
              <div>
                <p className="text-xs font-semibold text-[#FFC400]">
                  {selectedCuratedView ? 'Curated Catalog Collection' : 'Umbrella Movie Catalog'}
                </p>
                <h1 className="font-display text-3xl sm:text-4xl font-bold text-white mt-1">
                  {selectedCuratedView
                    ? getCuratedCatalogTitle(selectedCuratedView)
                    : selectedCollectionId
                    ? catalog.collections.find((collection) => collection.id === selectedCollectionId)?.title || 'Collection'
                    : selectedGenreTab !== 'All'
                    ? `${selectedGenreTab} Titles`
                    : selectedTypeFilter === 'movie'
                    ? 'Movies'
                    : selectedTypeFilter === 'series'
                    ? 'Web Series & TV Shows'
                    : activeSection === 'movies'
                    ? 'Movies'
                    : activeSection === 'series'
                    ? 'TV Shows & Anthologies'
                    : activeSection === 'genres'
                    ? 'Browse By Genre'
                    : activeSection === 'watchlist'
                    ? 'My Watchlist'
                    : 'Explore Titles'}
                </h1>
                <p className="text-xs text-slate-400 mt-1.5 flex flex-wrap items-center gap-2">
                  <span>
                    Showing <strong className="text-white font-medium">{filteredMoviesSection.length}</strong>{' '}
                    {selectedCuratedView ? 'curated titles' : 'titles'}
                  </span>
                  {selectedCuratedView && (
                    <span className="px-2 py-0.5 rounded-md bg-[#FFC400]/20 text-[#FFC400] font-semibold text-[11px] border border-[#FFC400]/30 inline-flex items-center gap-1.5">
                      <span>Catalog: {getCuratedCatalogTitle(selectedCuratedView)}</span>
                      <button
                        type="button"
                        onClick={() => setSelectedCuratedView(null)}
                        className="hover:text-white cursor-pointer ml-0.5"
                        title="View entire library"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  )}
                  {selectedTypeFilter !== 'all' && (
                    <span className="px-2 py-0.5 rounded-md bg-[#FFC400]/20 text-[#FFC400] font-semibold text-[11px]">
                      Format: {selectedTypeFilter === 'movie' ? '🎬 Movies' : '📺 Web Series'}
                    </span>
                  )}
                  {selectedLetter !== 'All' && (
                    <span className="px-2 py-0.5 rounded-md bg-[#FFC400]/20 text-[#FFC400] font-semibold text-[11px]">
                      Index: {selectedLetter}
                    </span>
                  )}
                  {catalogQuery && (
                    <span className="px-2 py-0.5 rounded-md bg-white/10 text-white font-medium text-[11px]">
                      Word: "{catalogQuery}"
                    </span>
                  )}
                  {catalogSort !== 'default' && (
                    <span className="text-[#FFC400]">
                      · Sorted by{' '}
                      {catalogSort === 'rating'
                        ? 'Top Rated'
                        : catalogSort === 'popular'
                        ? 'Most Popular'
                        : catalogSort === 'newest'
                        ? 'Release Year (Newest)'
                        : catalogSort === 'oldest'
                        ? 'Release Year (Oldest)'
                        : catalogSort === 'title'
                        ? 'Title (A - Z)'
                        : 'Recently Added'}
                    </span>
                  )}
                </p>
              </div>

              {/* In-Catalog Live Keyword / Title Search */}
              {activeSection !== 'watchlist' && (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full lg:max-w-md">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-[#FFC400] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={catalogQuery}
                      onChange={(e) => setCatalogQuery(e.target.value)}
                      placeholder={
                        selectedCuratedView
                          ? `Search in ${getCuratedCatalogTitle(selectedCuratedView)}...`
                          : 'Search by title or word (e.g. Avengers, Doomsday)...'
                      }
                      className="w-full h-11 pl-10 pr-9 rounded-xl glass-input text-white text-xs sm:text-sm placeholder:text-slate-400 focus:outline-none focus:border-[#FFC400]"
                    />
                    {catalogQuery && (
                      <button
                        type="button"
                        onClick={() => setCatalogQuery('')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  {selectedCuratedView && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCuratedView(null);
                        setSelectedTypeFilter('all');
                      }}
                      className="h-11 px-3.5 rounded-xl bg-white/10 hover:bg-[#FFC400] text-slate-200 hover:text-[#080B18] text-xs font-bold transition-all cursor-pointer border border-white/15 hover:border-[#FFC400] inline-flex items-center justify-center gap-1.5 shrink-0"
                      title="Clear curated filter and browse full library"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>All Titles</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Curated Catalog Banner */}
            {selectedCuratedView && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-gradient-to-r from-[#FFC400]/15 via-[#FFC400]/5 to-transparent border border-[#FFC400]/30 shadow-lg">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#FFC400] animate-pulse shrink-0" />
                    <span className="text-xs uppercase tracking-wider text-[#FFC400] font-bold">
                      Curated Catalog Active: {getCuratedCatalogTitle(selectedCuratedView)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300">
                    {getCuratedCatalogSubtitle(selectedCuratedView)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCuratedView(null);
                    setSelectedTypeFilter('all');
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#111827] hover:bg-[#FFC400] text-slate-200 hover:text-[#080B18] text-xs font-bold transition-all cursor-pointer border border-white/15 hover:border-[#FFC400] shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Exit to Full 4,180+ Library</span>
                </button>
              </div>
            )}

            {/* A–Z Index Navigation Bar (Page Number Style) */}
            {activeSection !== 'watchlist' && (
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 p-3 sm:p-4 rounded-2xl bg-[#111827]/80 border border-white/10 shadow-lg">
                <span className="text-xs font-bold uppercase tracking-wider text-[#FFC400] flex items-center gap-1.5 shrink-0">
                  <span className="w-2 h-2 rounded-full bg-[#FFC400] animate-pulse" />
                  A–Z Index:
                </span>
                <div className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto no-scrollbar scroll-smooth py-1 px-0.5">
                  {ALPHABET_INDEX.map((char) => (
                    <button
                      key={char}
                      type="button"
                      onClick={() => setSelectedLetter(char)}
                      aria-pressed={selectedLetter === char}
                      className={`min-w-8 h-8 px-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center shrink-0 cursor-pointer active:scale-90 ${
                        selectedLetter === char
                          ? 'bg-[#FFC400] text-[#080B18] shadow-[0_0_12px_rgba(255,196,0,0.35)] scale-105'
                          : 'bg-white/5 text-slate-300 hover:text-white hover:bg-white/10 border border-white/[0.06]'
                      }`}
                    >
                      {char}
                    </button>
                  ))}
                </div>
                {selectedLetter !== 'All' && (
                  <button
                    type="button"
                    onClick={() => setSelectedLetter('All')}
                    className="sm:ml-auto text-xs text-[#FFC400] hover:text-[#FFDA63] font-semibold underline px-1 py-1 cursor-pointer whitespace-nowrap"
                  >
                    Clear Letter ({selectedLetter})
                  </button>
                )}
              </div>
            )}

            {/* Interactive Filter & Sort Controls */}
            {activeSection !== 'watchlist' && (
              <div className="p-3.5 sm:p-5 rounded-2xl bg-[#111827]/50 border border-white/[0.08] space-y-3 sm:space-y-3.5">
                {/* Content Type / Format Filter */}
                <div className="flex items-center gap-1.5 pb-2 border-b border-white/[0.08] overflow-x-auto no-scrollbar scroll-smooth py-1">
                  <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-[#FFC400] min-w-14 shrink-0">
                    Format
                  </span>
                  {[
                    { key: 'all', label: 'All Titles' },
                    { key: 'movie', label: '🎬 Movies' },
                    { key: 'series', label: '📺 Web Series' },
                  ].map((typeOption) => (
                    <button
                      key={typeOption.key}
                      type="button"
                      onClick={() => {
                        const targetType = typeOption.key as 'all' | 'movie' | 'series';
                        setSelectedTypeFilter(targetType);
                        if (selectedCuratedView) {
                          if (targetType === 'movie') {
                            setSelectedCuratedView('recently_added_movies');
                          } else if (targetType === 'series') {
                            setSelectedCuratedView('recently_added_series');
                          } else {
                            setSelectedCuratedView('recently_updated');
                          }
                        }
                      }}
                      aria-pressed={selectedTypeFilter === typeOption.key}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer active:scale-95 ${
                        selectedTypeFilter === typeOption.key
                          ? 'bg-[#FFC400] text-[#080B18] shadow-sm font-bold scale-[1.02]'
                          : 'bg-[#111827] text-slate-300 border border-white/10 hover:text-white hover:border-white/30'
                      }`}
                    >
                      {typeOption.label}
                    </button>
                  ))}
                </div>

                {/* Genre Filter */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar scroll-smooth py-1">
                  <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 min-w-14 shrink-0">
                    Genre
                  </span>
                  {['All', ...catalog.genres.map((g) => g.name)].map((genreName) => (
                    <button
                      key={genreName}
                      type="button"
                      onClick={() => setSelectedGenreTab(genreName)}
                      aria-pressed={selectedGenreTab === genreName}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer active:scale-95 ${
                        selectedGenreTab === genreName
                          ? 'bg-[#FFC400] text-[#080B18] shadow-sm font-bold'
                          : 'bg-[#111827] text-slate-300 border border-white/10 hover:text-white'
                      }`}
                    >
                      {genreName}
                    </button>
                  ))}
                </div>

                {/* Language Filter */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar scroll-smooth py-1">
                  <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 min-w-14 shrink-0">
                    Language
                  </span>
                  {availableLanguages.map((language) => (
                    <button
                      key={language}
                      type="button"
                      onClick={() => setSelectedLanguage(language)}
                      aria-pressed={selectedLanguage === language}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer active:scale-95 ${
                        selectedLanguage === language
                          ? 'bg-[#FFC400] text-[#080B18] shadow-sm font-bold'
                          : 'bg-[#111827] text-slate-300 border border-white/10 hover:text-white'
                      }`}
                    >
                      {language === 'All' ? 'All Languages' : language}
                    </button>
                  ))}
                </div>

                {/* Region Filter */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar scroll-smooth py-1">
                  <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 min-w-14 shrink-0">
                    Region
                  </span>
                  {availableRegions.map((region) => (
                    <button
                      key={region}
                      type="button"
                      onClick={() => setSelectedRegion(region)}
                      aria-pressed={selectedRegion === region}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer active:scale-95 ${
                        selectedRegion === region
                          ? 'bg-[#FFC400] text-[#080B18] shadow-sm font-bold'
                          : 'bg-[#111827] text-slate-300 border border-white/10 hover:text-white'
                      }`}
                    >
                      {region === 'All' ? 'All Regions' : region}
                    </button>
                  ))}
                </div>

                {/* Sort Controls */}
                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/[0.08]">
                  <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-[#FFC400] min-w-16">
                    Sort By
                  </span>
                  {[
                    { key: 'default', label: 'Default' },
                    { key: 'rating', label: '★ Top Rated' },
                    { key: 'popular', label: '🔥 Most Popular' },
                    { key: 'newest', label: '📅 Year (Newest)' },
                    { key: 'oldest', label: '⏳ Year (Oldest)' },
                    { key: 'title', label: '🔤 Title (A - Z)' },
                    { key: 'recent', label: '✨ Recently Added' },
                  ].map((sortOption) => (
                    <button
                      key={sortOption.key}
                      type="button"
                      onClick={() => setCatalogSort(sortOption.key as any)}
                      aria-pressed={catalogSort === sortOption.key}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        catalogSort === sortOption.key
                          ? 'bg-[#FFC400] text-[#080B18] shadow-sm font-bold'
                          : 'bg-[#111827] text-slate-300 border border-white/10 hover:text-white'
                      }`}
                    >
                      {sortOption.label}
                    </button>
                  ))}

                  {(catalogQuery ||
                    selectedCuratedView !== null ||
                    selectedTypeFilter !== 'all' ||
                    selectedLetter !== 'All' ||
                    selectedGenreTab !== 'All' ||
                    selectedLanguage !== 'All' ||
                    selectedRegion !== 'All' ||
                    catalogSort !== 'default' ||
                    selectedCollectionId) && (
                    <button
                      type="button"
                      onClick={() => {
                        setCatalogQuery('');
                        setSelectedCuratedView(null);
                        setSelectedTypeFilter('all');
                        setSelectedLetter('All');
                        setSelectedGenreTab('All');
                        setSelectedLanguage('All');
                        setSelectedRegion('All');
                        setSelectedCollectionId(null);
                        setCatalogSort('default');
                      }}
                      className="ml-auto text-xs font-semibold text-[#FFC400] hover:text-[#FFDA63] underline px-2 py-1 cursor-pointer whitespace-nowrap"
                    >
                      Reset All Filters
                    </button>
                  )}
                </div>
              </div>
            )}

            {activeSection === 'genres' && selectedGenreTab === 'All' && (
              <GenreAndCollectionsSection
                genres={catalog.genres}
                collections={catalog.collections}
                allMovies={catalog.allItems}
                onSelectGenre={(g) => setSelectedGenreTab(g)}
                onSelectMovie={openMovieDetail}
              />
            )}

            {filteredMoviesSection.length === 0 ? (
              <div className="rounded-2xl border border-white/[0.08] bg-[#111827]/70 py-16 px-6 flex flex-col items-center justify-center text-center space-y-5">
                <PopcornMascot
                  size="lg"
                  variant="ticket"
                  caption={
                    activeSection === 'watchlist'
                      ? 'Your Watchlist ticket is blank—tap + on any film to add it here.'
                      : selectedLanguage !== 'All'
                        ? `No titles in ${selectedLanguage} are available right now.`
                        : selectedRegion !== 'All'
                          ? `No titles from ${selectedRegion} are available right now.`
                          : selectedGenreTab !== 'All'
                            ? `No ${selectedGenreTab} titles match this filter right now.`
                            : 'No titles match these filters right now.'
                  }
                />
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setCatalogQuery('');
                      setSelectedCuratedView(null);
                      setSelectedTypeFilter('all');
                      setSelectedLetter('All');
                      setSelectedGenreTab('All');
                      setSelectedLanguage('All');
                      setSelectedRegion('All');
                      setSelectedCollectionId(null);
                      setCatalogSort('default');
                    }}
                    className="h-11 px-6 rounded-xl bg-[#FFC400] text-[#080B18] font-semibold text-sm cursor-pointer hover:bg-[#FFD133] transition-colors"
                  >
                    Reset All Filters
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavigate('home')}
                    className="h-11 px-6 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-white font-semibold text-sm cursor-pointer transition-colors"
                  >
                    Explore Homepage
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-8">
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-5">
                  {filteredMoviesSection.slice(0, catalogPageSize).map((movie) => (
                    <MovieCard
                      key={movie.id}
                      movie={movie}
                      onSelect={openMovieDetail}
                      onPlay={(m) => handlePlayMovie(m)}
                    />
                  ))}
                </div>

                {filteredMoviesSection.length > catalogPageSize && (
                  <div className="flex flex-col items-center justify-center pt-4 pb-8 space-y-3">
                    <p className="text-xs text-slate-400">
                      Showing{' '}
                      <span className="font-semibold text-white">
                        {Math.min(catalogPageSize, filteredMoviesSection.length)}
                      </span>{' '}
                      of{' '}
                      <span className="font-semibold text-white">
                        {filteredMoviesSection.length}
                      </span>{' '}
                      titles
                    </p>
                    <button
                      type="button"
                      onClick={() => setCatalogPageSize((prev) => prev + 48)}
                      className="px-8 py-3 rounded-xl bg-white/10 hover:bg-[#FFC400] text-white hover:text-[#080B18] font-bold text-sm transition-all cursor-pointer border border-white/10 shadow-lg active:scale-95"
                    >
                      Load More Titles
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : null}
      </main>

      <Footer
        onNavigateHome={() => handleNavigate('home')}
        requestedTopic={requestedFooterTopic}
        onTopicHandled={() => setRequestedFooterTopic(null)}
      />

      {catalog && (
        <Suspense fallback={null}>
        {searchOpen && <SearchOverlay
          open={searchOpen}
          initialCatalog={catalog}
          initialGenre={searchInitialGenre}
          trendingSearches={catalog.trendingSearches}
          onClose={() => setSearchOpen(false)}
          onSelectMovie={openMovieDetail}
          onPlayMovie={(m) => handlePlayMovie(m)}
        />}
        </Suspense>
      )}

      {playerState && (
        <Suspense fallback={<div className="fixed inset-0 z-50 grid place-items-center bg-black/90 text-sm text-white">Loading player…</div>}>
        <VideoPlayerModal
          movie={playerState.movie}
          episode={playerState.episode}
          initialPositionSec={playerState.initialPositionSec}
          initialServerIndex={playerState.initialServerIndex}
          onClose={() => setPlayerState(null)}
          onSelectEpisode={(ep) =>
            setPlayerState((prev) =>
              prev ? { ...prev, episode: ep, initialPositionSec: 0 } : null
            )
          }
        />
        </Suspense>
      )}

      {/* Mobile Bottom Navigation Bar (hidden during active video playback) */}
      {!playerState && (
        <MobileBottomNav
          activeSection={activeSection}
          onNavigate={handleNavigate}
          onOpenSearch={() => {
            setSearchInitialGenre('All');
            setSearchOpen(true);
          }}
          watchlistCount={watchlistIds.length}
        />
      )}

      <ToastStack />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <NotificationProvider>
        <AdvertisingProvider>
          <UmbrellaAppShell />
        </AdvertisingProvider>
      </NotificationProvider>
    </AuthProvider>
  );
}
