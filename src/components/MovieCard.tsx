import { memo } from 'react';
import { Check, Info, Play, Plus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import type { MovieItem } from '../types/umbrella';
import { SmartImage } from './SmartImage';

interface MovieCardProps {
  movie: MovieItem;
  onSelect: (movie: MovieItem) => void;
  onPlay: (movie: MovieItem) => void;
  progressPercent?: number;
  subtitleNote?: string;
}

export const MovieCard = memo(function MovieCard({
  movie,
  onSelect,
  onPlay,
  progressPercent,
  subtitleNote,
}: MovieCardProps) {
  const { watchlistIds, toggleWatchlist } = useAuth();
  const { releasedWatchlistMovieIds } = useNotifications();
  const isSaved = watchlistIds.includes(movie.id);
  const isUpcoming = movie.releaseStatus === 'upcoming';
  const hasNewReleaseAlert = !isUpcoming && releasedWatchlistMovieIds.has(movie.id);
  const episodeCount = movie.episodes?.length || movie.episodeCount || 0;
  const canPlay = !isUpcoming && (
    movie.slug === 'jailer-2' ||
    movie.slug === 'ramayana-rise-of-a-legend' ||
    movie.mediaAssets.length > 0 ||
    Boolean(movie.embedServers?.length) ||
    episodeCount > 0 ||
    Boolean(movie.episodes?.some((episode) => episode.mediaAssets.length > 0 || episode.embedServers?.length))
  );

  const matchPercent = Math.min(99, Math.max(82, Math.round((movie.imdbRating || 7.5) * 10 + 12)));
  const durationText = movie.type === 'series'
    ? `${episodeCount > 0 ? `${episodeCount} Ep` : 'Series'}`
    : movie.runtimeMinutes > 0
    ? `${Math.floor(movie.runtimeMinutes / 60)}h ${movie.runtimeMinutes % 60}m`
    : 'Movie';

  return (
    <article className="group flex flex-col gap-2 w-full transition-all duration-300">
      {/* 2:3 Standard Vertical Poster Frame (Netflix Proportion) */}
      <div className="relative aspect-[2/3] w-full rounded-md sm:rounded-lg overflow-hidden bg-[#181818] border border-white/[0.08] group-hover:border-white/30 transition-all duration-300 group-hover:shadow-[0_10px_25px_-5px_rgba(0,0,0,0.85)] group-hover:scale-[1.04] active:scale-[0.97] z-10 group-hover:z-20">
        <button
          type="button"
          onClick={() => onSelect(movie)}
          className="block w-full h-full text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
          aria-label={`View details for ${movie.title}`}
        >
          <SmartImage
            src={movie.posterUrl}
            alt={`${movie.title} poster`}
            fallbackTitle={movie.title}
            width={320}
            className="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
          />
          {/* Multi-stage dark vignette */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/20 to-black/20 opacity-60 group-hover:opacity-85 transition-opacity duration-300" />
        </button>

        {/* Top Badges (Netflix Style) */}
        <div className="absolute top-2 inset-x-2 flex items-center justify-between gap-1 pointer-events-none z-10">
          <div className="flex items-center gap-1">
            {movie.type === 'series' ? (
              <span className="bg-[#E50914] text-white text-[9px] font-black tracking-wider px-1.5 py-0.5 rounded-[2px] uppercase shadow-sm">
                Series
              </span>
            ) : isUpcoming ? (
              <span className="bg-amber-500 text-black text-[9px] font-extrabold tracking-wide px-1.5 py-0.5 rounded-[2px] shadow-sm">
                Soon
              </span>
            ) : hasNewReleaseAlert ? (
              <span className="bg-[#E50914] text-white text-[9px] font-black tracking-wider px-1.5 py-0.5 rounded-[2px] shadow-sm">
                New
              </span>
            ) : (
              <span className="border border-white/40 bg-black/60 backdrop-blur-sm text-[9px] font-bold text-white/90 px-1.5 py-0.5 rounded-[2px]">
                HD
              </span>
            )}
          </div>

          {movie.imdbRating > 0 && (
            <span className="bg-black/70 backdrop-blur-md text-[10px] font-bold px-1.5 py-0.5 rounded text-amber-400 inline-flex items-center gap-0.5 border border-white/10">
              <span>★</span>
              <span>{movie.imdbRating.toFixed(1)}</span>
            </span>
          )}
        </div>

        {/* Hover Quick Action Tray (Netflix Circular Controls) */}
        <div className="absolute inset-x-2.5 bottom-2.5 flex items-center justify-between opacity-0 translate-y-1.5 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-200 z-10">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (canPlay) onPlay(movie);
                else onSelect(movie);
              }}
              className="w-8 h-8 rounded-full bg-white hover:bg-white/90 text-black flex items-center justify-center cursor-pointer shadow-lg transition-transform active:scale-95"
              title={canPlay ? 'Play' : 'Details'}
            >
              <Play className="w-3.5 h-3.5 fill-black ml-0.5" />
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void toggleWatchlist(movie.id, movie.title);
              }}
              className="w-8 h-8 rounded-full border border-white/60 hover:border-white bg-black/70 text-white flex items-center justify-center cursor-pointer backdrop-blur-sm transition-transform active:scale-95"
              aria-label={isSaved ? 'In Watchlist' : 'Add to Watchlist'}
              title={isSaved ? 'In Watchlist' : 'Add to Watchlist'}
            >
              {isSaved ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Plus className="w-3.5 h-3.5" />}
            </button>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelect(movie);
            }}
            className="w-8 h-8 rounded-full border border-white/60 hover:border-white bg-black/70 text-white flex items-center justify-center cursor-pointer backdrop-blur-sm transition-transform active:scale-95"
            title="More Info"
          >
            <Info className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Resume Progress Bar */}
        {typeof progressPercent === 'number' && progressPercent > 0 && (
          <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20 z-10">
            <div
              className="h-full bg-[#E50914]"
              style={{ width: `${Math.min(100, Math.max(4, progressPercent))}%` }}
            />
          </div>
        )}
      </div>

      {/* Card Metadata (Netflix Style) */}
      <button
        type="button"
        onClick={() => onSelect(movie)}
        className="text-left focus:outline-none cursor-pointer w-full"
      >
        <h3 className="font-sans text-xs sm:text-[13px] font-semibold text-white/90 group-hover:text-white transition-colors truncate">
          {movie.title}
        </h3>
        <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-0.5 truncate">
          <span className="text-[#46d369] font-bold text-[10px]">{matchPercent}% Match</span>
          <span>•</span>
          <span className="font-mono tabular-nums">{movie.releaseYear}</span>
          <span>•</span>
          <span className="text-[10px] px-1 py-px rounded border border-white/20 text-slate-300 uppercase">
            {movie.maturityRating || '16+'}
          </span>
          <span>•</span>
          <span className="text-[10px]">{durationText}</span>
        </div>
      </button>
    </article>
  );
});
