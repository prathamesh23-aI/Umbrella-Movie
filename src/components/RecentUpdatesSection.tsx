import { ArrowRight, Clapperboard, Tv2 } from 'lucide-react';
import type { MovieItem } from '../types/umbrella';
import { SwimlaneRow } from './SwimlaneRow';
import { JoinTelegramLink } from './TelegramButton';

export function RecentUpdatesSection({
  movies,
  series,
  onSelectMovie,
  onPlayMovie,
  onBrowseMovies,
  onBrowseSeries,
}: {
  movies: MovieItem[];
  series: MovieItem[];
  onSelectMovie: (movie: MovieItem) => void;
  onPlayMovie: (movie: MovieItem) => void;
  onBrowseMovies: () => void;
  onBrowseSeries: () => void;
}) {
  return (
    <section aria-labelledby="recent-updates-heading" className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#FFC400]">New to Umbrella</p>
          <h2 id="recent-updates-heading" className="mt-1 font-display text-2xl font-bold text-white sm:text-3xl">Latest Updates</h2>
          <p className="mt-1 text-sm text-slate-400">Recently added movies and series, in one place.</p>
        </div>
        <JoinTelegramLink
          label="Join Us on Telegram"
          className="inline-flex items-center gap-2 h-10 px-4 rounded-xl border border-[#29B6F6]/40 bg-[#29B6F6]/12 hover:bg-[#29B6F6]/22 text-xs sm:text-sm font-semibold text-[#7DD3FC] hover:text-white transition-all shadow-sm shrink-0"
        />
      </div>

      {movies.length > 0 ? (
        <SwimlaneRow
          title="Recently added movies"
          subtitle={`${movies.length} ${movies.length === 1 ? 'movie' : 'movies'} to discover`}
          items={movies.map((movie) => ({ movie, subtitleNote: `${movie.releaseYear} · ${movie.genres[0] || 'Movie'}` }))}
          onSelectMovie={onSelectMovie}
          onPlayMovie={onPlayMovie}
          onViewAll={onBrowseMovies}
        />
      ) : (
        <EmptyUpdates icon="movie" title="Recently added movies" onBrowse={onBrowseMovies} />
      )}

      {series.length > 0 ? (
        <SwimlaneRow
          title="Recently added series"
          subtitle={`${series.length} ${series.length === 1 ? 'series' : 'series'} to explore`}
          items={series.map((movie) => ({ movie, subtitleNote: `${movie.releaseYear} · ${movie.genres[0] || 'Series'}` }))}
          onSelectMovie={onSelectMovie}
          onPlayMovie={onPlayMovie}
          onViewAll={onBrowseSeries}
        />
      ) : (
        <EmptyUpdates icon="series" title="Recently added series" onBrowse={onBrowseSeries} />
      )}
    </section>
  );
}

function EmptyUpdates({
  icon,
  title,
  onBrowse,
}: {
  icon: 'movie' | 'series';
  title: string;
  onBrowse: () => void;
}) {
  const Icon = icon === 'movie' ? Clapperboard : Tv2;
  return (
    <section className="space-y-4" aria-label={title}>
      <div className="flex items-end justify-between gap-4">
        <h3 className="font-display text-xl font-bold text-white">{title}</h3>
        <button type="button" onClick={onBrowse} className="inline-flex items-center gap-1.5 text-xs font-medium text-[#FFC400] hover:text-[#FFDA63]">
          Browse <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="flex min-h-32 items-center gap-4 rounded-2xl border border-dashed border-white/10 bg-[#111827]/45 p-5 sm:p-6">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-[#FFC400]/20 bg-[#FFC400]/[0.07] text-[#FFC400]"><Icon className="h-5 w-5" /></span>
        <div>
          <p className="text-sm font-semibold text-white">No recent additions yet</p>
          <p className="mt-1 text-xs leading-5 text-slate-400">New titles from your catalog will appear here.</p>
        </div>
      </div>
    </section>
  );
}
