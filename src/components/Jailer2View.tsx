import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Check,
  ExternalLink,
  MessageCircle,
  Play,
  Send,
  Share2,
  Zap,
} from 'lucide-react';
import type { MovieItem } from '../types/umbrella';
import { SmartImage } from './SmartImage';
import { SwimlaneRow } from './SwimlaneRow';
import {
  openAdsterraDirectLink,
  openHilltopDirectLink,
  triggerDirectAd,
  ADSTERRA_DIRECT_AD_URL,
  HILLTOP_DIRECT_AD_URL,
} from '../lib/adNetwork';
import { sanitizeClientText } from '../lib/sanitize';

const OFFICIAL_TEASER_ID = 'ugzPkXEqff4';
const OFFICIAL_STUDIO_PAGE = 'https://www.sunpictures.in/movies/jailer2/';
const OFFICIAL_TEASER_URL = `https://www.youtube-nocookie.com/embed/${OFFICIAL_TEASER_ID}?autoplay=1&rel=0`;
const OFFICIAL_TEASER_POSTER = 'https://image.tmdb.org/t/p/w1280/m0ks2o59mOAz6WdCybJ5FAUNTOU.jpg';
const DISCUSSION_KEY = 'umbrella-jailer2-discussion';

interface PlayerServer {
  id?: string;
  name: string;
  url: string;
  num?: string;
  badge?: string;
}

const DEFAULT_JAILER2_SERVERS: PlayerServer[] = [
  {
    id: 'autoembed_1',
    num: '#1',
    name: 'Cineverse',
    badge: 'HD',
    url: 'https://rozgarlelo.modiplay.xyz/embed/tmdb/movie?id=1234139',
  },
  {
    id: 'official_teaser',
    num: 'Teaser',
    name: 'Sun Pictures',
    badge: 'Official',
    url: OFFICIAL_TEASER_URL,
  },
];

interface DiscussionPost {
  id: string;
  name: string;
  message: string;
  createdAt: string;
}

function httpsUrl(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

function readPlayerServers(): PlayerServer[] {
  const configured = import.meta.env.VITE_JAILER2_SERVERS_JSON?.trim();
  if (configured) {
    try {
      const parsed: unknown = JSON.parse(configured);
      if (Array.isArray(parsed)) {
        const servers = parsed.slice(0, 7).flatMap((item, index) => {
          if (!item || typeof item !== 'object') return [];
          const record = item as { name?: unknown; url?: unknown; num?: unknown; badge?: unknown };
          const url = httpsUrl(record.url);
          if (!url) return [];
          return [{
            id: `server_${index + 1}`,
            name: typeof record.name === 'string' && record.name.trim()
              ? record.name.trim().slice(0, 32)
              : `Player ${index + 1}`,
            num: typeof record.num === 'string' ? record.num : `#${index + 1}`,
            badge: typeof record.badge === 'string' ? record.badge : 'HD',
            url,
          }];
        });
        if (servers.length) return servers;
      }
    } catch {
      // Invalid optional configuration falls back to defaults.
    }
  }

  const singlePlayer = httpsUrl(import.meta.env.VITE_JAILER2_EMBED_URL);
  if (singlePlayer) {
    return [
      { id: 'autoembed_1', num: '#1', name: 'Cineverse', badge: 'HD', url: singlePlayer },
      { id: 'official_teaser', num: 'Teaser', name: 'Sun Pictures', badge: 'Official', url: OFFICIAL_TEASER_URL },
    ];
  }
  return DEFAULT_JAILER2_SERVERS;
}

function readDiscussion(): DiscussionPost[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(DISCUSSION_KEY) || '[]');
    return Array.isArray(parsed) ? parsed as DiscussionPost[] : [];
  } catch {
    return [];
  }
}

export function Jailer2View({
  onBack,
  relatedMovies = [],
  onSelectMovie,
  onPlayMovie,
}: {
  onBack: () => void;
  relatedMovies?: MovieItem[];
  onSelectMovie?: (movie: MovieItem) => void;
  onPlayMovie?: (movie: MovieItem) => void;
}) {
  const servers = useMemo(readPlayerServers, []);
  const [selectedServer, setSelectedServer] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [readMore, setReadMore] = useState(false);
  const [copied, setCopied] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [comment, setComment] = useState('');
  const [posts, setPosts] = useState<DiscussionPost[]>(readDiscussion);
  const poster = httpsUrl(import.meta.env.VITE_JAILER2_POSTER_URL) || OFFICIAL_TEASER_POSTER;
  const currentServer = servers[selectedServer] || servers[0];
  const isOfficialTeaser = currentServer.url === OFFICIAL_TEASER_URL;
  const synopsis = 'When a dangerous syndicate threatens his family, retired jailer Tiger Muthuvel Pandian goes undercover as a driver to battle enemies from the shadows.';

  const sharePage = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      window.location.assign(`mailto:?subject=${encodeURIComponent('Jailer 2')}&body=${encodeURIComponent(window.location.href)}`);
    }
  };

  const submitComment = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const sanitizedName = sanitizeClientText(displayName, 48);
    const sanitizedMessage = sanitizeClientText(comment, 1000);
    if (!sanitizedName || !sanitizedMessage) return;
    const next = [{
      id: crypto.randomUUID(),
      name: sanitizedName,
      message: sanitizedMessage,
      createdAt: new Date().toISOString(),
    }, ...posts].slice(0, 50);
    setPosts(next);
    localStorage.setItem(DISCUSSION_KEY, JSON.stringify(next));
    setComment('');
  };

  return (
    <main className="mx-auto max-w-[1320px] px-4 pb-16 pt-6 sm:px-8 sm:pt-8">
      <button type="button" onClick={onBack} className="mb-5 inline-flex items-center gap-2 text-sm text-slate-300 transition-colors hover:text-[#FFC400] cursor-pointer">
        <ArrowLeft className="h-4 w-4" /> Back to Browse
      </button>

      <div className="grid gap-7 xl:grid-cols-[minmax(0,1fr)_300px] xl:items-start">
        <section className="min-w-0 space-y-4" aria-label="Jailer 2 playback">
          <div className="relative aspect-video min-h-[240px] overflow-hidden rounded-2xl border border-white/10 bg-black shadow-2xl sm:rounded-3xl">
            {playing ? (
              <>
                <iframe
                  key={currentServer.url}
                  className="absolute inset-0 h-full w-full"
                  src={currentServer.url}
                  title={`Jailer 2 — ${currentServer.name}`}
                  allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  allowFullScreen
                />
                <a
                  href={ADSTERRA_DIRECT_AD_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-direct-sponsor="true"
                  onClick={(e) => {
                    e.stopPropagation();
                    openAdsterraDirectLink('jailer2_player_badge');
                  }}
                  className="absolute top-3 left-3 z-20 inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-black/70 px-2.5 py-1 text-[11px] font-bold text-[#FFC400] backdrop-blur transition-all hover:bg-[#FFC400] hover:text-[#080B18] cursor-pointer shadow-lg active:scale-95"
                  title="High-Speed Adsterra VIP Direct Stream"
                >
                  <Zap className="h-3.5 w-3.5 fill-current" />
                  <span>VIP Stream</span>
                  <ExternalLink className="h-3 w-3 opacity-80" />
                </a>
              </>
            ) : (
              <>
                <SmartImage src={poster} alt="Jailer 2 poster" fallbackTitle="Jailer 2" className="absolute inset-0 h-full w-full object-cover opacity-80" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/15 to-black/20" />
                <div className="absolute left-4 top-4 rounded-full border border-white/15 bg-black/60 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur">
                  {isOfficialTeaser ? 'Official Sun Pictures teaser' : `${currentServer.name} ${currentServer.badge || 'HD'}`}
                </div>
                <a
                  href={ADSTERRA_DIRECT_AD_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-direct-sponsor="true"
                  onClick={(e) => {
                    e.stopPropagation();
                    openAdsterraDirectLink('jailer2_preview_badge');
                  }}
                  className="absolute top-4 right-4 z-10 inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-black/65 px-3 py-1.5 text-xs font-bold text-[#FFDA63] backdrop-blur transition-all hover:bg-[#FFC400] hover:text-[#080B18] cursor-pointer shadow-md active:scale-95"
                  title="Open Adsterra Direct Stream"
                >
                  <Zap className="h-3.5 w-3.5 fill-current text-amber-400" />
                  <span>Direct Stream</span>
                  <ExternalLink className="h-3 w-3 opacity-80" />
                </a>
                <button
                  type="button"
                  onClick={() => {
                    triggerDirectAd({ source: 'jailer2_play' });
                    setPlaying(true);
                  }}
                  aria-label={`Play Jailer 2 on ${currentServer.name}`}
                  className="group absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-3 cursor-pointer"
                >
                  <span className="grid h-16 w-16 place-items-center rounded-full bg-[#FFC400] text-[#080B18] shadow-[0_0_55px_rgba(255,196,0,.35)] transition-transform group-hover:scale-105 sm:h-20 sm:w-20">
                    <Play className="ml-1 h-7 w-7 fill-current" />
                  </span>
                  <span className="rounded-full bg-black/55 px-3 py-1 text-xs font-semibold text-white backdrop-blur">
                    Play {currentServer.name} {currentServer.badge || 'HD'}
                  </span>
                </button>
                <div className="absolute inset-x-0 bottom-0 p-4 sm:p-7">
                  <p className="text-xs font-semibold uppercase tracking-[.18em] text-[#FFC400]">2026 · 2h 43m · 1080p</p>
                  <h1 className="mt-1 font-display text-3xl font-bold text-white sm:text-5xl">Jailer 2</h1>
                  <p className="mt-2 text-xs text-slate-200 sm:text-sm">Action <span className="px-2">•</span> Comedy <span className="px-2">•</span> ★ 8.0</p>
                </div>
              </>
            )}
          </div>

          <section className="rounded-xl border border-white/[0.08] bg-[#111827]/75 p-4 sm:p-5" aria-labelledby="server-heading">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#FFC400]">Playback options</p><h2 id="server-heading" className="mt-1 text-sm font-semibold text-white">Choose server</h2></div>
              {isOfficialTeaser && <span className="text-xs text-slate-500">Official teaser fallback</span>}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {servers.map((server, index) => {
                const isActive = selectedServer === index;
                return (
                  <button
                    key={`${server.name}-${index}`}
                    type="button"
                    onClick={() => {
                      triggerDirectAd({ source: 'jailer2_server_switch' });
                      setSelectedServer(index);
                      setPlaying(false);
                    }}
                    aria-pressed={isActive}
                    className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${isActive
                      ? 'border-[#FFC400] bg-[#FFC400]/20 text-[#FFDA63] shadow-[0_0_15px_rgba(255,196,0,0.2)]'
                      : 'border-white/10 bg-[#080B18]/70 text-slate-300 hover:border-white/20 hover:text-white'
                      }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${isActive ? 'bg-[#FFC400] animate-pulse' : 'bg-emerald-400'
                        }`}
                    />
                    <span className="text-slate-400 font-mono">{server.num || `#${index + 1}`}</span>
                    <span>{server.name}</span>
                    <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                      {server.badge || 'HD'}
                    </span>
                    {isActive && <Check className="ml-0.5 h-3.5 w-3.5 text-[#FFC400]" />}
                  </button>
                );
              })}

              {/* Adsterra Direct Link VIP Server Pill */}
              <a
                href={ADSTERRA_DIRECT_AD_URL}
                target="_blank"
                rel="noopener noreferrer"
                data-direct-sponsor="true"
                onClick={() => openAdsterraDirectLink('jailer2_server_pill')}
                className="inline-flex items-center gap-2 rounded-xl border border-amber-400/50 bg-gradient-to-r from-amber-500/20 to-yellow-500/10 px-3.5 py-2 text-xs font-bold text-[#FFDA63] hover:border-amber-400 hover:bg-amber-400/30 transition-all cursor-pointer shadow-[0_0_15px_rgba(255,196,0,0.15)] active:scale-95"
                title="High-Speed Direct Adsterra VIP Stream"
              >
                <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
                <span className="font-mono text-amber-300">⚡ VIP</span>
                <span>Adsterra Direct HD</span>
                <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-300">
                  PRO
                </span>
                <ExternalLink className="h-3 w-3 text-amber-300 ml-0.5" />
              </a>

              {/* Hilltop Direct Link Fast Server Pill */}
              <a
                href={HILLTOP_DIRECT_AD_URL}
                target="_blank"
                rel="noopener noreferrer"
                data-direct-sponsor="true"
                onClick={() => openHilltopDirectLink('jailer2_server_pill')}
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/50 bg-gradient-to-r from-emerald-500/20 to-teal-500/10 px-3.5 py-2 text-xs font-bold text-emerald-300 hover:border-emerald-400 hover:bg-emerald-400/30 transition-all cursor-pointer shadow-[0_0_15px_rgba(16,185,129,0.15)] active:scale-95"
                title="High-Speed Direct Hilltop Stream"
              >
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                <span className="font-mono text-emerald-300">⚡ FAST</span>
                <span>Hilltop HD Stream</span>
                <span className="rounded bg-emerald-400/20 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-300">
                  VIP
                </span>
                <ExternalLink className="h-3 w-3 text-emerald-300 ml-0.5" />
              </a>
            </div>
          </section>
        </section>

        <aside className="flex gap-4 rounded-2xl border border-white/[0.08] bg-[#111827]/75 p-4 xl:block xl:space-y-4 xl:p-5">
          <div className="w-24 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-black sm:w-32 xl:w-full"><div className="aspect-[2/3]"><SmartImage src={poster} alt="Jailer 2 poster" fallbackTitle="Jailer 2" className="h-full w-full object-cover object-center" /></div></div>
          <div className="min-w-0 flex-1 space-y-3 py-1">
            <div><p className="text-[11px] uppercase tracking-wider text-slate-500">About Jailer 2</p><p className="mt-1 text-sm leading-6 text-slate-200">{readMore ? synopsis : `${synopsis.slice(0, 116)}…`}</p><button type="button" onClick={() => setReadMore((value) => !value)} className="mt-1 text-xs font-semibold text-[#FFC400] hover:text-[#FFDA63] cursor-pointer">{readMore ? 'Read less' : 'Read more'}</button></div>
            <div><p className="text-[11px] uppercase tracking-wider text-slate-500">Details</p><p className="mt-1 text-sm font-semibold text-white">2026 · 2h 43m · 1080p</p><p className="mt-1 text-sm text-slate-300">Tamil · Action / Comedy</p></div>
            <div><p className="text-[11px] uppercase tracking-wider text-slate-500">Director</p><p className="mt-1 text-sm text-slate-200">Nelson</p></div>
          </div>
        </aside>
      </div>

      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-12">
        <section className="space-y-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-3"><h2 className="font-display text-xl font-bold text-white">Cast</h2><button type="button" onClick={() => void sharePage()} className="inline-flex items-center gap-2 text-xs font-medium text-slate-400 hover:text-white cursor-pointer">{copied ? <Check className="h-4 w-4 text-[#FFC400]" /> : <Share2 className="h-4 w-4" />}{copied ? 'Link copied' : 'Share'}</button></div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
            {[['Rajinikanth', "Muthuvel 'Tiger' Pandian"], ['S. J. Suryah', 'Bodhi Kalpak'], ['Suraj Venjaramoodu', 'Dileep'], ['Ramya Krishnan', 'Vijayalakshmi Pandian'], ['Vidya Balan', 'Kantha Kalpak'], ['Yogi Babu', 'Vimal'], ['Mirnaa', 'Swetha Pandian'], ['Rithvik', 'Rithu Pandian'], ['Hakkim Shajahan', 'Sharva Kalpak']].map(([name, role]) => <div key={name} className="rounded-xl border border-white/[0.08] bg-[#111827]/60 p-3"><p className="truncate text-sm font-semibold text-white">{name}</p><p className="mt-1 truncate text-xs text-slate-500">{role}</p></div>)}
          </div>
          <a href={OFFICIAL_STUDIO_PAGE} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-xs font-medium text-[#FFC400] hover:text-[#FFDA63]">Official film page <ExternalLink className="h-3.5 w-3.5" /></a>
        </section>
        <section className="space-y-4">
          <div className="flex items-center gap-2 border-b border-white/10 pb-3"><MessageCircle className="h-4 w-4 text-[#FFC400]" /><h2 className="font-display text-xl font-bold text-white">Discussion</h2></div>
          <p className="text-xs leading-5 text-slate-500">Join the conversation. Comments are saved in this browser.</p>
          <form onSubmit={submitComment} className="space-y-2.5">
            <label className="sr-only" htmlFor="jailer2-display-name">Display name</label><input id="jailer2-display-name" required maxLength={48} value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder="Display name" className="h-10 w-full rounded-lg border border-white/10 bg-[#080B18] px-3 text-sm text-white placeholder:text-slate-500" />
            <label className="sr-only" htmlFor="jailer2-comment">Your comment</label><textarea id="jailer2-comment" required maxLength={1000} rows={3} value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Your comment" className="w-full resize-y rounded-lg border border-white/10 bg-[#080B18] p-3 text-sm text-white placeholder:text-slate-500" />
            <button type="submit" className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#FFC400] px-4 text-xs font-bold text-[#080B18] hover:bg-[#FFD133] cursor-pointer"><Send className="h-3.5 w-3.5" /> Post comment</button>
          </form>
          <div className="max-h-72 space-y-3 overflow-y-auto">
            {posts.map((post) => <article key={post.id} className="rounded-lg border border-white/[0.07] bg-[#111827]/55 p-3"><div className="flex items-center justify-between gap-2"><p className="truncate text-xs font-semibold text-white">{post.name}</p><time className="shrink-0 text-[10px] text-slate-500">{new Date(post.createdAt).toLocaleDateString()}</time></div><p className="mt-2 whitespace-pre-wrap break-words text-xs leading-5 text-slate-300">{post.message}</p></article>)}
          </div>
        </section>
      </div>

      {relatedMovies.length > 0 && onSelectMovie && <div className="mt-12"><SwimlaneRow title="You might also like" items={relatedMovies.map((movie) => ({ movie }))} onSelectMovie={onSelectMovie} onPlayMovie={onPlayMovie || onSelectMovie} /></div>}
      <div className="mt-10 flex justify-end"><button type="button" onClick={() => window.location.assign('mailto:support@umbrellamovie.tv?subject=Jailer%202%20playback%20issue')} className="inline-flex items-center gap-2 text-xs text-slate-500 hover:text-slate-200 cursor-pointer">Report issue</button></div>
    </main>
  );
}
