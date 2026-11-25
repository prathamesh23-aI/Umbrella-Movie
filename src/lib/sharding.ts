import type { CatalogResponse, Episode, MovieItem } from '../types/umbrella';

export const CATALOG_SHARD_COUNT = 8;
export const EPISODE_SHARD_COUNT = 8;

/**
 * Deterministic 32-bit hash shard router.
 * Keep identical to scripts/generate-static-catalog.js and worker.js.
 */
export function getShardIndex(key: string, shardCount = CATALOG_SHARD_COUNT): number {
  let hash = 0;
  const str = String(key || '');
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return hash % shardCount;
}

export interface ShardedCatalogMeta extends Omit<CatalogResponse, 'allItems'> {
  sharding?: {
    version: number;
    catalogShardCount: number;
    episodeShardCount: number;
    totalTitles: number;
  };
}

const shardDataCache = new Map<string, unknown>();
const inflightShardRequests = new Map<string, Promise<unknown>>();

/**
 * Fetches a JSON shard with in-memory caching and in-flight request deduplication.
 */
export async function fetchShardCached<T>(url: string): Promise<T> {
  if (shardDataCache.has(url)) {
    return shardDataCache.get(url) as T;
  }

  const inflight = inflightShardRequests.get(url);
  if (inflight) {
    return inflight as Promise<T>;
  }

  const req = fetch(url)
    .then(async (res) => {
      if (!res.ok) {
        throw new Error(`Shard fetch failed (${res.status}) for ${url}`);
      }
      const data = (await res.json()) as T;
      shardDataCache.set(url, data);
      return data;
    })
    .finally(() => {
      inflightShardRequests.delete(url);
    });

  inflightShardRequests.set(url, req);
  return req;
}

/**
 * Runs shard fetches with bounded concurrency to avoid saturating connections.
 */
export async function fetchShardsParallel<T>(
  urls: string[],
  concurrency = 4
): Promise<T[]> {
  const results = new Array<T>(urls.length);
  let cursor = 0;

  async function worker() {
    while (cursor < urls.length) {
      const idx = cursor++;
      results[idx] = await fetchShardCached<T>(urls[idx]);
    }
  }

  const workers = Array.from(
    { length: Math.min(concurrency, urls.length) },
    () => worker()
  );
  await Promise.all(workers);
  return results;
}

/**
 * Loads sharded static catalog:
 * 1. Fetches lightweight /api/catalog-meta.json (~370 KB)
 * 2. Fetches /api/catalog-shard-{0..N-1}.json in parallel (~1 MB each)
 */
export async function fetchShardedCatalog(): Promise<CatalogResponse> {
  const meta = await fetchShardCached<ShardedCatalogMeta>('/api/catalog-meta.json');
  const shardCount = meta.sharding?.catalogShardCount || CATALOG_SHARD_COUNT;

  const shardUrls = Array.from(
    { length: shardCount },
    (_, i) => `/api/catalog-shard-${i}.json`
  );

  const shardArrays = await fetchShardsParallel<MovieItem[]>(shardUrls, 6);
  const allItems = shardArrays.flat();

  return {
    heroItems: meta.heroItems || [],
    trending: meta.trending || [],
    popular: meta.popular || [],
    recentlyAdded: meta.recentlyAdded || [],
    topRated: meta.topRated || [],
    recommended: meta.recommended || [],
    allItems,
    genres: meta.genres || [],
    collections: meta.collections || [],
    trendingSearches: meta.trendingSearches || [],
  };
}

/**
 * Hydrates series episodes on demand from /api/episodes-{shard}.json.
 */
export async function fetchShardedEpisodesForSeries(
  movieId: string,
  shardCount = EPISODE_SHARD_COUNT
): Promise<Episode[]> {
  const shardIdx = getShardIndex(movieId, shardCount);
  const shard = await fetchShardCached<Record<string, Episode[]>>(
    `/api/episodes-${shardIdx}.json`
  );
  return Array.isArray(shard?.[movieId]) ? shard[movieId] : [];
}

export function clearShardCaches(): void {
  shardDataCache.clear();
  inflightShardRequests.clear();
}
