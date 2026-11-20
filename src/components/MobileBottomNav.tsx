import { Bookmark, Film, Home, Search, Tv } from 'lucide-react';
import type { NavSection } from './Navbar';

interface MobileBottomNavProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  onOpenSearch: () => void;
  watchlistCount?: number;
}

export function MobileBottomNav({
  activeSection,
  onNavigate,
  onOpenSearch,
  watchlistCount = 0,
}: MobileBottomNavProps) {
  const tabs = [
    {
      id: 'home' as NavSection,
      label: 'Home',
      icon: Home,
      action: () => onNavigate('home'),
      isActive: activeSection === 'home',
    },
    {
      id: 'movies' as NavSection,
      label: 'Movies',
      icon: Film,
      action: () => onNavigate('movies'),
      isActive: activeSection === 'movies',
    },
    {
      id: 'series' as NavSection,
      label: 'TV Shows',
      icon: Tv,
      action: () => onNavigate('series'),
      isActive: activeSection === 'series',
    },
    {
      id: 'search' as const,
      label: 'Search',
      icon: Search,
      action: onOpenSearch,
      isActive: false,
    },
    {
      id: 'watchlist' as NavSection,
      label: 'My List',
      icon: Bookmark,
      action: () => onNavigate('watchlist'),
      isActive: activeSection === 'watchlist',
      badge: watchlistCount > 0 ? (watchlistCount > 99 ? '99+' : String(watchlistCount)) : undefined,
    },
  ];

  return (
    <nav
      className="xl:hidden fixed bottom-0 inset-x-0 z-40 bg-[#080B18]/92 backdrop-blur-2xl border-t border-white/[0.09] shadow-[0_-8px_32px_rgba(0,0,0,0.7)] px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] transition-transform duration-300 pointer-events-auto select-none"
      aria-label="Mobile Navigation Bar"
    >
      <div className="grid grid-cols-5 items-center max-w-lg mx-auto">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={tab.action}
              className={`relative flex flex-col items-center justify-center py-1.5 px-1 rounded-xl transition-all duration-150 active:scale-90 cursor-pointer ${
                tab.isActive
                  ? 'text-[#FFC400]'
                  : 'text-slate-400 hover:text-white'
              }`}
              aria-label={tab.label}
              aria-current={tab.isActive ? 'page' : undefined}
            >
              {/* Active top glowing pip */}
              {tab.isActive && (
                <span className="absolute -top-1.5 w-6 h-0.5 rounded-full bg-[#FFC400] shadow-[0_0_8px_#FFC400]" />
              )}

              <div className="relative">
                <Icon
                  className={`w-5 h-5 transition-transform duration-200 ${
                    tab.isActive ? 'scale-110 stroke-[2.4]' : 'stroke-[1.8]'
                  }`}
                />
                {tab.badge && (
                  <span className="absolute -top-1 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#E50914] text-white text-[9px] font-black flex items-center justify-center shadow-sm">
                    {tab.badge}
                  </span>
                )}
              </div>

              <span
                className={`text-[10px] tracking-tight mt-1 transition-all ${
                  tab.isActive ? 'font-bold text-[#FFC400]' : 'font-medium text-slate-400'
                }`}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
