import type { CatalogResponse, Episode, MovieItem } from '../types/umbrella';
import { isSlowConnection } from './cloudinary';

export const CATALOG_SHARD_COUNT = 8;
export const EPISODE_SHARD_COUNT = 8;

const SHARD_CACHE_NAME = 'umbrella-catalog-v1';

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

async function readFromBrowserCache<T>(url: string): Promise<T | null> {
  if (typeof caches === 'undefined') return null;
  try {
    const cache = await caches.open(SHARD_CACHE_NAME);
    const match = await cache.match(url);
    if (!match || !match.ok) return null;
    return (await match.json()) as T;
  } catch {
    return null;
  }
}

async function writeToBrowserCache(url: string, response: Response): Promise<void> {
  if (typeof caches === 'undefined') return;
  try {
    const cache = await caches.open(SHARD_CACHE_NAME);
    await cache.put(url, response.clone());
  } catch {
    // Ignore cache storage quota or private-mode errors
  }
}

async function refreshShardInBackground(url: string): Promise<void> {
  try {
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) return;
    await writeToBrowserCache(url, res.clone());
    const fresh = await res.json();
    shardDataCache.set(url, fresh);
  } catch {
    // Ignore background revalidation failures when offline or on flaky links
  }
}

/**
 * Fetches a JSON shard with in-memory, browser CacheStorage, and in-flight deduplication.
 * On repeat visits, returns cached data immediately while refreshing in the background.
 */
export async function fetchShardCached<T>(url: string): Promise<T> {
  if (shardDataCache.has(url)) {
    return shardDataCache.get(url) as T;
  }

  const inflight = inflightShardRequests.get(url);
  if (inflight) {
    return inflight as Promise<T>;
  }

  const req = (async (): Promise<T> => {
    const cached = await readFromBrowserCache<T>(url);
    if (cached !== null) {
      shardDataCache.set(url, cached);
      void refreshShardInBackground(url);
      return cached;
    }

    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Shard fetch failed (${res.status}) for ${url}`);
    }
    await writeToBrowserCache(url, res.clone());
    const data = (await res.json()) as T;
    shardDataCache.set(url, data);
    return data;
  })().finally(() => {
    inflightShardRequests.delete(url);
  });

  inflightShardRequests.set(url, req);
  return req;
}

/**
 * Runs shard fetches with bounded concurrency to avoid saturating slow connections.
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

function buildPartialAllItems(meta: ShardedCatalogMeta): MovieItem[] {
  const seen = new Set<string>();
  const items: MovieItem[] = [];
  const buckets = [
    meta.heroItems,
    meta.trending,
    meta.popular,
    meta.recentlyAdded,
    meta.topRated,
    meta.recommended,
  ];
  for (const list of buckets) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (item && item.id && !seen.has(item.id)) {
        seen.add(item.id);
        items.push(item);
      }
    }
  }
  return items;
}

/**
 * Loads sharded static catalog progressively:
 * 1. Fetches lightweight /api/catalog-meta.json (~353 KB, ~60 KB Brotli) and invokes onPartial immediately
 * 2. Hydrates /api/catalog-shard-{0..N-1}.json in parallel (lower concurrency on slow connections)
 */
export async function fetchShardedCatalog(
  onPartial?: (partial: CatalogResponse) => void
): Promise<CatalogResponse> {
  const meta = await fetchShardCached<ShardedCatalogMeta>('/api/catalog-meta.json');
  const baseCatalog = {
    heroItems: meta.heroItems || [],
    trending: meta.trending || [],
    popular: meta.popular || [],
    recentlyAdded: meta.recentlyAdded || [],
    topRated: meta.topRated || [],
    recommended: meta.recommended || [],
    genres: meta.genres || [],
    collections: meta.collections || [],
    trendingSearches: meta.trendingSearches || [],
  };

  if (onPartial) {
    onPartial({
      ...baseCatalog,
      allItems: buildPartialAllItems(meta),
    });
  }

  const shardCount = meta.sharding?.catalogShardCount || CATALOG_SHARD_COUNT;
  const shardUrls = Array.from(
    { length: shardCount },
    (_, i) => `/api/catalog-shard-${i}.json`
  );

  // Keep shard concurrency gentle on 2G/3G/Save-Data so hero images and CSS/JS aren't starved
  const concurrency = isSlowConnection() ? 2 : 4;
  const shardArrays = await fetchShardsParallel<MovieItem[]>(shardUrls, concurrency);
  const allItems = shardArrays.flat();

  return {
    ...baseCatalog,
    allItems,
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
  if (typeof caches !== 'undefined') {
    void caches.delete(SHARD_CACHE_NAME).catch(() => {});
  }
}
