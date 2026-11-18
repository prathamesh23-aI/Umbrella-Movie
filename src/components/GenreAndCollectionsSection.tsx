import { ArrowRight } from 'lucide-react';
import type {
  FeaturedCollection,
  GenreSummary,
  MovieItem,
} from '../types/umbrella';
import { SmartImage } from './SmartImage';

interface GenreAndCollectionsProps {
  genres: GenreSummary[];
  collections: FeaturedCollection[];
  allMovies: MovieItem[];
  onSelectGenre: (genreName: string) => void;
  onSelectMovie: (movie: MovieItem) => void;
}

export function GenreAndCollectionsSection({
  genres,
  collections,
  allMovies,
  onSelectGenre,
  onSelectMovie,
}: GenreAndCollectionsProps) {
  return (
    <div className="space-y-14">
      {/* Browse By Genre */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
            Browse By Genre
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            Jump straight into curated worlds across cinema and animation
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
          {genres.slice(0, 10).map((genre) => (
            <button
              key={genre.slug}
              type="button"
              onClick={() => onSelectGenre(genre.name)}
              className="group relative h-28 rounded-xl overflow-hidden border border-white/[0.08] bg-[#111827] text-left p-4 flex flex-col justify-end transition-transform duration-150 hover:-translate-y-0.5 hover:border-[#FFC400]/50 cursor-pointer"
            >
              <SmartImage
                src={genre.backdropUrl}
                alt={genre.name}
                className="absolute inset-0 w-full h-full object-cover opacity-35 group-hover:opacity-50 transition-opacity"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#080B18] via-[#080B18]/65 to-transparent" />
              <div className="relative z-10 flex items-end justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-semibold text-white group-hover:text-[#FFC400] transition-colors">
                    {genre.name}
                  </h3>
                  <p className="text-xs text-slate-400 font-mono tabular-nums">
                    {genre.count} {genre.count === 1 ? 'title' : 'titles'}
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#FFC400] transition-colors shrink-0" />
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Featured Collections */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
            Featured Collections
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            Editorial spotlights hand-picked by the Umbrella Movie curation desk
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {collections.map((collection) => {
            const items = collection.movieIds
              .map((id) => allMovies.find((m) => m.id === id))
              .filter((m): m is MovieItem => Boolean(m));

            return (
              <div
                key={collection.id}
                className="rounded-2xl border border-white/[0.08] bg-[#111827] p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-2">
                  <p
                    className="text-xs font-semibold"
                    style={{ color: collection.accentColor }}
                  >
                    Curated Spotlight
                  </p>
                  <h3 className="font-display text-xl font-bold text-white">
                    {collection.title}
                  </h3>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    {collection.subtitle}
                  </p>
                  <p className="text-xs text-slate-400">{collection.curatorNote}</p>
                </div>

                <div className="grid grid-cols-4 gap-2.5">
                  {items.slice(0, 4).map((movie) => (
                    <button
                      key={movie.id}
                      type="button"
                      onClick={() => onSelectMovie(movie)}
                      className="group relative aspect-[2/3] rounded-lg overflow-hidden border border-white/10 hover:border-[#FFC400] transition-colors cursor-pointer"
                      title={movie.title}
                    >
                      <SmartImage
                        src={movie.posterUrl}
                        alt={movie.title}
                        fallbackTitle={movie.title}
                        className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-200"
                      />
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
