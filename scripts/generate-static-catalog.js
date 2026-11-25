import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.dirname(__dirname);

const dbPath = path.join(rootDir, 'data', 'umbrella-db.json');
const outputDir = path.join(rootDir, 'public', 'api');
const outputPath = path.join(outputDir, 'catalog.json');

// Purge any stale _redirects that Cloudflare might restore from its build cache
const staleRedirects = [
  path.join(rootDir, 'public', '_redirects'),
  path.join(rootDir, 'dist', '_redirects'),
];
for (const p of staleRedirects) {
  if (fs.existsSync(p)) {
    try { fs.unlinkSync(p); } catch {}
  }
}

if (!fs.existsSync(dbPath)) {
  console.error(`Database not found at ${dbPath}`);
  process.exit(1);
}

const rawDb = fs.readFileSync(dbPath, 'utf8');
const db = JSON.parse(rawDb);
const movies = db.movies || [];

const genreMap = new Map();
for (const m of movies) {
  for (const g of m.genres || []) {
    const existing = genreMap.get(g);
    if (existing) {
      existing.count += 1;
    } else {
      genreMap.set(g, { count: 1, backdropUrl: m.backdropUrl || '' });
    }
  }
}

const genreDescriptions = {
  'Sci-Fi': 'Near-future visions, orbital voyages, and cybernetic worlds',
  Fantasy: 'Mythic quests, ancient citadels, and elemental legends',
  Animation: 'Hand-crafted 3D storytelling from global open studios',
  Action: 'High-stakes espionage, kinetic choreography, and rescues',
  Comedy: 'Slapstick meadows, sharp dialogue, and playful twists',
  Drama: 'Character-driven cinema with emotional depth',
  Adventure: 'Expeditions across frozen peaks and uncharted horizons',
  Family: 'Warm stories rated for every generation',
  Thriller: 'Midnight mysteries, vaults, and high-tension suspense',
  Mystery: 'Labyrinths, hidden motives, and surreal enigmas',
};

const genres = Array.from(genreMap.entries())
  .map(([name, info]) => ({
    name,
    slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    description: genreDescriptions[name] || 'Curated titles from global cinema',
    count: info.count,
    backdropUrl: info.backdropUrl,
  }))
  .sort((a, b) => b.count - a.count);

const toCatalogCard = (m) => {
  if (m.episodes && m.episodes.length > 0) {
    const copy = { ...m };
    copy.episodeCount = copy.episodes.length;
    delete copy.episodes;
    return copy;
  }
  return m;
};

const lightMovies = movies.map(toCatalogCard);
const heroItems = movies
  .filter((m) => m.isHeroFeatured)
  .sort((a, b) => {
    if (a.heroRank && b.heroRank) return a.heroRank - b.heroRank;
    if (a.heroRank) return -1;
    if (b.heroRank) return 1;
    if (a.recentUpdateRank && b.recentUpdateRank) return a.recentUpdateRank - b.recentUpdateRank;
    if (a.recentUpdateRank) return -1;
    if (b.recentUpdateRank) return 1;
    return (b.popularityScore || 0) - (a.popularityScore || 0);
  })
  .slice(0, 16)
  .map(toCatalogCard);
const trending = [...movies]
  .filter((m) => m.isTrending)
  .sort((a, b) => (b.popularityScore || 0) - (a.popularityScore || 0))
  .slice(0, 30)
  .map(toCatalogCard);
const popular = [...movies]
  .sort((a, b) => (b.popularityScore || 0) - (a.popularityScore || 0))
  .slice(0, 30)
  .map(toCatalogCard);
const recentlyAdded = [...movies]
  .filter((m) => m.isRecentlyAdded)
  .sort((a, b) => {
    const aRank = a.heroRank || a.recentUpdateRank || 9999;
    const bRank = b.heroRank || b.recentUpdateRank || 9999;
    if (aRank !== bRank) return aRank - bRank;
    const aServers = a.embedServers && a.embedServers.length > 0 ? 1 : 0;
    const bServers = b.embedServers && b.embedServers.length > 0 ? 1 : 0;
    if (bServers !== aServers) return bServers - aServers;
    if ((b.releaseYear || 0) !== (a.releaseYear || 0)) return (b.releaseYear || 0) - (a.releaseYear || 0);
    return (b.popularityScore || 0) - (a.popularityScore || 0);
  })
  .slice(0, 36)
  .map(toCatalogCard);
const topRated = [...movies]
  .sort((a, b) => (b.imdbRating || 0) - (a.imdbRating || 0))
  .slice(0, 30)
  .map(toCatalogCard);

const CATALOG_SHARD_COUNT = 8;
const EPISODE_SHARD_COUNT = 8;

function getShardIndex(key, shardCount) {
  let hash = 0;
  const str = String(key || '');
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return hash % shardCount;
}

const allCatalogItems = movies.map(toCatalogCard);

const catalogShards = Array.from({ length: CATALOG_SHARD_COUNT }, () => []);
for (const item of allCatalogItems) {
  const key = String(item.slug || item.id || '').toLowerCase();
  const shardIdx = getShardIndex(key, CATALOG_SHARD_COUNT);
  catalogShards[shardIdx].push(item);
}

const episodeShards = Array.from({ length: EPISODE_SHARD_COUNT }, () => ({}));
for (const m of movies) {
  if (m.episodes && m.episodes.length > 0) {
    const shard = getShardIndex(m.id, EPISODE_SHARD_COUNT);
    episodeShards[shard][m.id] = m.episodes;
  }
}

const catalogMeta = {
  heroItems,
  trending,
  popular,
  recentlyAdded,
  topRated,
  recommended: topRated,
  genres,
  collections: db.collections || [],
  trendingSearches: db.trendingSearches || [],
  sharding: {
    version: 1,
    catalogShardCount: CATALOG_SHARD_COUNT,
    episodeShardCount: EPISODE_SHARD_COUNT,
    totalTitles: movies.length,
  },
};

fs.mkdirSync(outputDir, { recursive: true });
const metaPath = path.join(outputDir, 'catalog-meta.json');
fs.writeFileSync(metaPath, JSON.stringify(catalogMeta));

let totalCatalogShardBytes = 0;
for (let i = 0; i < CATALOG_SHARD_COUNT; i++) {
  const shardPath = path.join(outputDir, `catalog-shard-${i}.json`);
  fs.writeFileSync(shardPath, JSON.stringify(catalogShards[i]));
  totalCatalogShardBytes += fs.statSync(shardPath).size;
}

for (let i = 0; i < EPISODE_SHARD_COUNT; i++) {
  fs.writeFileSync(path.join(outputDir, `episodes-${i}.json`), JSON.stringify(episodeShards[i]));
}

// Remove legacy monolithic catalog.json so Cloudflare Workers never hits the 25 MiB asset limit
if (fs.existsSync(outputPath)) {
  try { fs.unlinkSync(outputPath); } catch {}
}

const metaKb = (fs.statSync(metaPath).size / 1024).toFixed(1);
const shardsMb = (totalCatalogShardBytes / (1024 * 1024)).toFixed(2);
console.log(
  `✓ Pre-generated sharded catalog: catalog-meta.json (${metaKb} KB) + ${CATALOG_SHARD_COUNT} catalog shards (${shardsMb} MB total, ${movies.length} titles) + ${EPISODE_SHARD_COUNT} episode shards`
);

// Automatically synchronize Google Search Console sitemap.xml
try {
  const { generateSitemap } = await import('./generate-sitemap.js');
  if (typeof generateSitemap === 'function') {
    generateSitemap();
  }
} catch (e) {
  // Fallback direct execution
  console.log('Synchronizing sitemap.xml...');
  import('node:child_process').then(({ execSync }) => {
    try {
      execSync('node scripts/generate-sitemap.js', { stdio: 'inherit' });
    } catch {}
  });
}
