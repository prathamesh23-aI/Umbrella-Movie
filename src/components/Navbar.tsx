import { useState } from 'react';
import {
  ChevronDown,
  LogOut,
  Menu,
  Search,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { BrandLogo } from './BrandLogo';
import { NotificationBell } from './NotificationBell';
import { JoinTelegramLink } from './TelegramButton';
import type { FeaturedCollection, GenreSummary } from '../types/umbrella';
import type { FooterTopic } from './Footer';

export type NavSection =
  | 'home'
  | 'movies'
  | 'series'
  | 'coming-soon'
  | 'genres'
  | 'watchlist'
  | 'dashboard';

interface NavbarProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  onOpenSearch: () => void;
  onSelectMovieSlug: (slug: string) => void;
  genres: GenreSummary[];
  collections: FeaturedCollection[];
  onSelectGenre: (genre: string) => void;
  onSelectCollection: (collectionId: string) => void;
  onSelectCategory: (category: 'top_rated' | 'recent') => void;
  onOpenSOS: (topic: Exclude<FooterTopic, null | 'brand'>) => void;
}

const NAV_LINKS: { id: NavSection; label: string; badge?: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'movies', label: 'Movies' },
  { id: 'series', label: 'TV Shows' },
  { id: 'coming-soon', label: 'Coming Soon', badge: '2025–27' },
  { id: 'watchlist', label: 'Watchlist' },
];

export function Navbar({
  activeSection,
  onNavigate,
  onOpenSearch,
  onSelectMovieSlug,
  genres,
  collections,
  onSelectGenre,
  onSelectCollection,
  onSelectCategory,
  onOpenSOS,
}: NavbarProps) {
  const { user, activeProfile, profiles, switchProfile, logout } =
    useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [openBrowseMenu, setOpenBrowseMenu] = useState<string | null>(null);

  const renderBrowseMenu = (
    id: string,
    label: string,
    items: { label: string; onSelect: () => void }[]
  ) => (
    <div className="relative">
      <button type="button" onClick={() => setOpenBrowseMenu((open) => open === id ? null : id)} aria-expanded={openBrowseMenu === id} className={`inline-flex items-center gap-1 py-1 text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${openBrowseMenu === id ? 'text-white' : 'text-slate-300 hover:text-white'}`}>
        {label}<ChevronDown className={`h-3.5 w-3.5 transition-transform ${openBrowseMenu === id ? 'rotate-180' : ''}`} />
      </button>
      {openBrowseMenu === id && <div className="absolute left-0 top-full z-50 mt-4 max-h-[70vh] w-64 overflow-y-auto rounded-2xl p-2.5 glass-dropdown shadow-2xl animate-in fade-in zoom-in-95 duration-150">
        <p className="px-3 py-2 text-[10px] font-bold uppercase tracking-[.16em] text-[#FFC400] border-b border-white/[0.08] mb-1">{label} · Explore the catalog</p>
        {items.map((item) => <button key={item.label} type="button" onClick={() => { item.onSelect(); setOpenBrowseMenu(null); }} className="block w-full rounded-xl px-3 py-2 text-left text-sm text-slate-300 transition-all hover:bg-white/[0.08] hover:text-[#FFDA63] hover:translate-x-1 cursor-pointer">{item.label}</button>)}
      </div>}
    </div>
  );

  return (
    <header className="sticky top-0 z-40 glass-header transition-all">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Brand Wordmark */}
        <BrandLogo onClick={() => onNavigate('home')} />

        {/* Main catalog and support navigation in glass capsule */}
        <nav
          className="hidden xl:flex items-center gap-3.5 glass-nav-pill-group px-4 py-1"
          aria-label="Primary Navigation"
        >
          {NAV_LINKS.map((link) => {
            const isActive = activeSection === link.id;
            return (
              <button
                key={link.id}
                type="button"
                onClick={() => onNavigate(link.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative px-3 py-1 rounded-full text-sm font-medium whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#FFC400]/15 text-[#FFDA63] shadow-[0_0_15px_rgba(255,196,0,0.2)]'
                    : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  {link.label}
                  {link.badge && (
                    <span className="px-1.5 py-0.2 rounded text-[10px] font-semibold bg-[#FFC400]/20 text-[#FFDA63] border border-[#FFC400]/40 leading-tight">
                      {link.badge}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
          <div className="h-4 w-px bg-white/15 mx-1" />
          {renderBrowseMenu('genres', 'Genres', genres.map((genre) => ({ label: genre.name, onSelect: () => onSelectGenre(genre.name) })))}
          {renderBrowseMenu('categories', 'Category', [
            { label: 'Top Rated', onSelect: () => onSelectCategory('top_rated') },
            { label: 'Recently Updated', onSelect: () => onSelectCategory('recent') },
            { label: 'Coming Soon (2025–2027)', onSelect: () => onNavigate('coming-soon') },
            { label: 'Movies', onSelect: () => onNavigate('movies') },
            { label: 'Series', onSelect: () => onNavigate('series') },
            { label: 'My Watchlist', onSelect: () => onNavigate('watchlist') },
          ])}
          {renderBrowseMenu('collections', 'Collections', collections.map((collection) => ({ label: collection.title, onSelect: () => onSelectCollection(collection.id) })))}
          {renderBrowseMenu('sos', 'SOS', [
            { label: 'Help Center', onSelect: () => onOpenSOS('help') },
            { label: 'Contact Support', onSelect: () => onOpenSOS('contact') },
            { label: 'Disclaimer', onSelect: () => onOpenSOS('disclaimer') },
            { label: 'DMCA & Rights Notices', onSelect: () => onOpenSOS('dmca') },
            { label: 'Privacy Policy', onSelect: () => onOpenSOS('privacy') },
          ])}
        </nav>

        {/* Zone 3: Search + Notification Bell + Profile / Auth Action */}
        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenSearch}
            className="inline-flex items-center gap-2 h-10 px-3.5 sm:px-4 rounded-full glass-btn text-slate-300 hover:text-white transition-all whitespace-nowrap shrink-0 cursor-pointer shadow-sm hover:shadow-[0_0_15px_rgba(255,196,0,0.15)]"
            aria-label="Search catalog (Ctrl+K or /)"
          >
            <Search className="w-4 h-4 text-[#FFC400]" />
            <span className="hidden sm:inline text-sm font-medium">Search</span>
            <kbd className="hidden lg:inline-flex items-center px-1.5 py-0.5 rounded bg-white/[0.06] border border-white/10 text-[10px] font-mono text-slate-400">
              ⌘K
            </kbd>
          </button>

          <NotificationBell onSelectMovieSlug={onSelectMovieSlug} />

          <JoinTelegramLink
            label="Join Telegram"
            compact
            className="inline-flex items-center gap-2 h-10 px-3 md:px-3.5 rounded-full border border-[#29B6F6]/35 bg-[#29B6F6]/10 hover:bg-[#29B6F6]/20 hover:border-[#29B6F6]/60 text-xs sm:text-sm font-semibold text-[#7DD3FC] hover:text-white transition-all whitespace-nowrap shrink-0 shadow-sm"
          />

          {user && activeProfile && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                className="inline-flex items-center gap-2 h-10 pl-2.5 pr-3.5 rounded-full glass-btn hover:border-white/25 transition-all whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
                aria-expanded={menuOpen}
              >
                <span
                  className="w-6 h-6 rounded-md flex items-center justify-center text-xs font-bold text-[#080B18]"
                  style={{ backgroundColor: activeProfile.avatarColor }}
                >
                  {activeProfile.name.slice(0, 1).toUpperCase()}
                </span>
                <span className="hidden sm:inline text-sm font-medium text-white max-w-[100px] truncate">
                  {activeProfile.name}
                </span>
                <ChevronDown className="w-4 h-4 text-slate-400" />
              </button>

              {menuOpen && (
                <div
                  className="absolute right-0 mt-3 w-64 rounded-2xl glass-dropdown shadow-2xl py-2.5 z-50 animate-in fade-in zoom-in-95 duration-150"
                  onMouseLeave={() => setMenuOpen(false)}
                >
                  <div className="px-4 py-2 border-b border-white/[0.08]">
                    <p className="text-sm font-semibold text-white truncate">
                      {user.displayName}
                    </p>
                    <p className="text-xs text-slate-400 truncate">{user.email}</p>
                  </div>

                  {profiles.length > 1 && (
                    <div className="py-1.5 border-b border-white/[0.08]">
                      <p className="px-4 py-1 text-[11px] font-medium text-[#FFC400]">
                        Switch Profile
                      </p>
                      {profiles.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            void switchProfile(p.id);
                            setMenuOpen(false);
                          }}
                          className={`w-full px-4 py-2 flex items-center justify-between text-sm hover:bg-white/5 cursor-pointer ${
                            p.id === activeProfile.id
                              ? 'text-[#FFC400] font-medium'
                              : 'text-slate-200'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 truncate">
                            <span
                              className="w-5 h-5 rounded flex items-center justify-center text-[11px] font-bold text-[#080B18]"
                              style={{ backgroundColor: p.avatarColor }}
                            >
                              {p.name.slice(0, 1).toUpperCase()}
                            </span>
                            <span className="truncate">{p.name}</span>
                          </span>
                          {p.isKids && (
                            <span className="text-[11px] text-slate-400">Kids</span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      onNavigate('dashboard');
                      setMenuOpen(false);
                    }}
                    className="w-full px-4 py-2.5 flex items-center gap-2.5 text-sm text-slate-200 hover:bg-white/5 hover:text-white cursor-pointer"
                  >
                    <UserIcon className="w-4 h-4 text-[#FFC400]" />
                    <span>Account & Dashboard</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      void logout();
                      setMenuOpen(false);
                    }}
                    className="w-full px-4 py-2.5 flex items-center gap-2.5 text-sm text-rose-400 hover:bg-white/5 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => setMobileNavOpen((prev) => !prev)}
            className="xl:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-white/10 bg-[#111827] text-slate-200 cursor-pointer"
            aria-label="Toggle menu"
            aria-expanded={mobileNavOpen}
            aria-controls="mobile-primary-navigation"
          >
            {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileNavOpen && (
        <nav id="mobile-primary-navigation" aria-label="Mobile navigation" className="xl:hidden border-t border-white/[0.08] glass-dropdown px-4 py-3.5 flex flex-col gap-1.5 shadow-2xl">
          {NAV_LINKS.map((link) => (
            <button
              key={link.id}
              type="button"
              aria-current={activeSection === link.id ? 'page' : undefined}
              onClick={() => {
                onNavigate(link.id);
                setMobileNavOpen(false);
              }}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                activeSection === link.id
                  ? 'bg-[#FFC400]/15 text-[#FFDA63] border border-[#FFC400]/30'
                  : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
              }`}
            >
              <span>{link.label}</span>
              {link.badge && (
                <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#FFC400]/20 text-[#FFDA63] border border-[#FFC400]/40">
                  {link.badge}
                </span>
              )}
            </button>
          ))}
          <div className="h-px bg-white/10 my-1" />
          <button type="button" onClick={() => { onNavigate('genres'); setMobileNavOpen(false); }} className="w-full rounded-xl px-3.5 py-2.5 text-left text-sm font-medium text-slate-300 hover:bg-white/[0.06] hover:text-white transition-colors">Genres & Collections</button>
          <button type="button" onClick={() => { onSelectCategory('recent'); setMobileNavOpen(false); }} className="w-full rounded-xl px-3.5 py-2.5 text-left text-sm font-medium text-slate-300 hover:bg-white/[0.06] hover:text-white transition-colors">✨ Recently Updated</button>
          <button type="button" onClick={() => { onSelectCategory('top_rated'); setMobileNavOpen(false); }} className="w-full rounded-xl px-3.5 py-2.5 text-left text-sm font-medium text-slate-300 hover:bg-white/[0.06] hover:text-white transition-colors">★ Top Rated Masterpieces</button>
          <button type="button" onClick={() => { onOpenSOS('help'); setMobileNavOpen(false); }} className="w-full rounded-xl px-3.5 py-2.5 text-left text-sm font-medium text-slate-300 hover:bg-white/[0.06] hover:text-white transition-colors">SOS · Help & Support</button>
          <JoinTelegramLink
            label="Join Us on Telegram"
            onClick={() => setMobileNavOpen(false)}
            className="w-full flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-[#7DD3FC] bg-[#29B6F6]/10 border border-[#29B6F6]/30 hover:bg-[#29B6F6]/20 transition-colors"
          />
          {user && (
            <button
              type="button"
              onClick={() => {
                onNavigate('dashboard');
                setMobileNavOpen(false);
              }}
              className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-300 hover:bg-[#111827]"
            >
              Account & Dashboard
            </button>
          )}
        </nav>
      )}
    </header>
  );
}
