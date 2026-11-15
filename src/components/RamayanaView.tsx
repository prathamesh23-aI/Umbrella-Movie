import { useState } from 'react';
import { ArrowLeft, Check, ExternalLink, Play } from 'lucide-react';

interface ServerOption {
  id: string;
  num: string;
  name: string;
  badge: string;
  url: string;
  label: string;
}

const servers: ServerOption[] = [
  {
    id: 'autoembed_1',
    num: '#1',
    name: 'Cineverse',
    badge: 'HD',
    url: 'https://rozgarlelo.modiplay.xyz/embed/tmdb/movie?id=656908',
    label: 'Cineverse HD (Server 1)',
  },
  {
    id: 'official_trailer',
    num: 'Trailer',
    name: 'Sony Pictures',
    badge: 'Official',
    url: 'https://www.youtube-nocookie.com/embed/74nF-FWAS6M?autoplay=1&rel=0',
    label: 'Official Sony Pictures Trailer',
  },
];

const posterUrl = 'https://img.youtube.com/vi/74nF-FWAS6M/maxresdefault.jpg';

const cast = [
  ['Ranbir Kapoor', 'Rama'],
  ['Yash', 'Ravana'],
  ['Sai Pallavi', 'Sita'],
  ['Ravi Dubey', 'Lakshman'],
  ['Sunny Deol', 'Hanuman'],
];

export function RamayanaView({ onBack }: { onBack: () => void }) {
  const [selectedServerIndex, setSelectedServerIndex] = useState(0);
  const [playing, setPlaying] = useState(false);

  const currentServer = servers[selectedServerIndex];

  return (
    <main className="mx-auto max-w-[1320px] px-4 pb-16 pt-6 sm:px-8 sm:pt-8">
      <button
        type="button"
        onClick={onBack}
        className="mb-5 inline-flex items-center gap-2 text-sm text-slate-300 transition-colors hover:text-[#FFC400] cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" /> Back to Browse
      </button>

      <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#111827]/75 shadow-2xl sm:rounded-3xl">
        <div className="relative aspect-video min-h-[240px] bg-black">
          {playing ? (
            <iframe
              key={currentServer.url}
              className="absolute inset-0 h-full w-full"
              src={currentServer.url}
              title={`Ramayana: Rise of a Legend — ${currentServer.name}`}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              sandbox="allow-scripts allow-same-origin"
              referrerPolicy="no-referrer"
              allowFullScreen
            />
          ) : (
            <>
              <img
                src={posterUrl}
                alt="Ramayana: Rise of a Legend official artwork"
                className="absolute inset-0 h-full w-full object-cover opacity-75"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#080B18] via-black/10 to-black/20" />
              <div className="absolute left-4 top-4 rounded-full border border-white/15 bg-black/60 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur">
                {currentServer.label}
              </div>
              <button
                type="button"
                onClick={() => setPlaying(true)}
                aria-label={`Play on ${currentServer.name} ${currentServer.badge}`}
                className="group absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-3 cursor-pointer"
              >
                <span className="grid h-16 w-16 place-items-center rounded-full bg-[#FFC400] text-[#080B18] shadow-[0_0_55px_rgba(255,196,0,.35)] transition-transform group-hover:scale-105 sm:h-20 sm:w-20">
                  <Play className="ml-1 h-7 w-7 fill-current" />
                </span>
                <span className="rounded-full bg-black/65 px-3 py-1 text-xs font-semibold text-white backdrop-blur">
                  Play {currentServer.name} {currentServer.badge}
                </span>
              </button>
              <div className="absolute inset-x-0 bottom-0 p-4 sm:p-8">
                <p className="text-xs font-semibold uppercase tracking-[.18em] text-[#FFC400]">
                  2026 · Action · Adventure · Fantasy
                </p>
                <h1 className="mt-2 max-w-3xl font-display text-3xl font-bold text-white sm:text-5xl">
                  Ramayana: Rise of a Legend
                </h1>
                <p className="mt-2 text-sm text-slate-200">
                  Mankind’s greatest story comes to life.
                </p>
              </div>
            </>
          )}
        </div>

        {/* Server Selection Bar */}
        <div className="border-b border-white/[0.08] bg-[#0c1020] px-5 py-3.5 sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#FFC400]">
                Choose Server:
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {servers.map((server, index) => {
                const isActive = selectedServerIndex === index;
                return (
                  <button
                    key={server.id}
                    type="button"
                    onClick={() => {
                      setSelectedServerIndex(index);
                      setPlaying(false);
                    }}
                    className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
                      isActive
                        ? 'border-[#FFC400] bg-[#FFC400]/20 text-[#FFDA63] shadow-[0_0_15px_rgba(255,196,0,0.2)]'
                        : 'border-white/10 bg-[#111827]/80 text-slate-300 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        isActive ? 'bg-[#FFC400] animate-pulse' : 'bg-emerald-400'
                      }`}
                    />
                    <span className="text-slate-400 font-mono">{server.num}</span>
                    <span>{server.name}</span>
                    <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                      {server.badge}
                    </span>
                    {isActive && <Check className="ml-0.5 h-3.5 w-3.5 text-[#FFC400]" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="grid gap-8 p-5 sm:p-8 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="space-y-8">
            <section>
              <h2 className="font-display text-xl font-bold text-white">About the film</h2>
              <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-300">
                Based on the celebrated ancient epic, Namit Malhotra’s film follows Rama, a prince
                bound by sacrifice, and Ravana, an immortal king driven by vengeance, as prophecy
                binds their fates together.
              </p>
              <a
                href="https://ramayanariseofalegend.com/home/"
                target="_blank"
                rel="noreferrer"
                className="mt-4 inline-flex items-center gap-2 text-xs font-semibold text-[#FFC400] hover:text-[#FFDA63]"
              >
                Official film website <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </section>
            <section>
              <h2 className="border-b border-white/10 pb-3 font-display text-xl font-bold text-white">
                Cast
              </h2>
              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
                {cast.map(([name, role]) => (
                  <div
                    key={name}
                    className="rounded-xl border border-white/[0.08] bg-[#080B18]/60 p-3"
                  >
                    <p className="truncate text-sm font-semibold text-white">{name}</p>
                    <p className="mt-1 truncate text-xs text-slate-400">{role}</p>
                  </div>
                ))}
              </div>
            </section>
          </div>
          <aside className="rounded-xl border border-white/[0.08] bg-[#080B18]/55 p-4 sm:p-5">
            <p className="text-[11px] font-bold uppercase tracking-[.18em] text-[#FFC400]">
              Active Server
            </p>
            <h2 className="mt-2 text-sm font-semibold text-white">{currentServer.label}</h2>
            <p className="mt-2 text-xs leading-5 text-slate-400">
              {currentServer.id === 'autoembed_1'
                ? 'Connected to Cineverse HD multi-server streaming.'
                : 'Streaming official Sony Pictures trailer.'}
            </p>
            <p className="mt-5 border-t border-white/10 pt-4 text-xs text-slate-400">
              Directed by <span className="font-semibold text-white">Nitesh Tiwari</span>
            </p>
            <p className="mt-2 text-xs text-slate-400">Hindi · Tamil · Telugu · Global (2026)</p>
          </aside>
        </div>
      </section>
    </main>
  );
}
