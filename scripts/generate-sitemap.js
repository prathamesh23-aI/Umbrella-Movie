import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.dirname(__dirname);

const dbPath = path.join(rootDir, 'data', 'umbrella-db.json');
const publicOutputPath = path.join(rootDir, 'public', 'sitemap.xml');
const distOutputPath = path.join(rootDir, 'dist', 'sitemap.xml');

const DOMAIN = 'https://umbrellamovie.com';

function escapeXml(unsafe) {
  if (!unsafe) return '';
  return String(unsafe)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function generateSitemap() {
  if (!fs.existsSync(dbPath)) {
    console.error(`Database not found at ${dbPath}`);
    return null;
  }

  const rawDb = fs.readFileSync(dbPath, 'utf8');
  const db = JSON.parse(rawDb);
  const allMovies = db.movies || [];
  // Only include released, playable titles in sitemap.xml so Google doesn't waste crawl budget on unreleased stubs
  const movies = allMovies.filter((m) => {
    if (!m || !m.slug || m.releaseStatus === 'upcoming') return false;
    const hasStreams =
      (Array.isArray(m.embedServers) && m.embedServers.length > 0) ||
      (Array.isArray(m.mediaAssets) && m.mediaAssets.length > 0) ||
      (Array.isArray(m.episodes) && m.episodes.length > 0);
    return hasStreams;
  });

  const today = new Date().toISOString().split('T')[0];

  // Separate and prioritize latest release movies and web series
  // Tier 1: Freshly updated & featured releases (Top of sitemap for Googlebot rapid crawl)
  const tier1 = movies.filter((m) => m.isRecentlyAdded || m.isHeroFeatured);
  tier1.sort((a, b) => {
    const aRank = a.heroRank || a.recentUpdateRank || 9999;
    const bRank = b.heroRank || b.recentUpdateRank || 9999;
    if (aRank !== bRank) return aRank - bRank;
    if ((b.releaseYear || 0) !== (a.releaseYear || 0)) return (b.releaseYear || 0) - (a.releaseYear || 0);
    return (b.popularityScore || 0) - (a.popularityScore || 0);
  });

  // Tier 2: New releases (2025 - 2027) not in Tier 1
  const tier1Ids = new Set(tier1.map((m) => m.id));
  const tier2 = movies.filter((m) => !tier1Ids.has(m.id) && (m.releaseYear || 0) >= 2025);
  tier2.sort((a, b) => {
    if ((b.releaseYear || 0) !== (a.releaseYear || 0)) return (b.releaseYear || 0) - (a.releaseYear || 0);
    return (b.popularityScore || 0) - (a.popularityScore || 0);
  });

  // Tier 3: All other established library titles
  const tier2Ids = new Set(tier2.map((m) => m.id));
  const tier3 = movies.filter((m) => !tier1Ids.has(m.id) && !tier2Ids.has(m.id));
  tier3.sort((a, b) => (b.popularityScore || 0) - (a.popularityScore || 0));

  let xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <!-- Homepage: Highest priority daily index -->
  <url>
    <loc>${DOMAIN}/</loc>
    <lastmod>${today}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
`;

  const addedSlugs = new Set();

  function appendMovieUrl(m, priority, changefreq) {
    if (!m.slug) return;
    const cleanSlug = m.slug.trim().toLowerCase();
    if (addedSlugs.has(cleanSlug)) return;
    addedSlugs.add(cleanSlug);

    const cleanLoc = `${DOMAIN}/movie/${encodeURIComponent(cleanSlug)}`;
    xml += `  <url>
    <loc>${escapeXml(cleanLoc)}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>
  </url>
`;
  }

  // 1. Write Tier 1 (Latest releases & fresh updates) first
  for (const m of tier1) {
    appendMovieUrl(m, '0.9', 'daily');
  }

  // 2. Write Tier 2 (2025-2027 releases) next
  for (const m of tier2) {
    appendMovieUrl(m, '0.8', 'daily');
  }

  // 3. Write Tier 3 (Full library)
  for (const m of tier3) {
    appendMovieUrl(m, '0.7', 'weekly');
  }

  xml += `</urlset>\n`;

  // Write to public/sitemap.xml (source)
  fs.writeFileSync(publicOutputPath, xml, 'utf8');

  // Also write to dist/sitemap.xml if dist directory exists
  if (fs.existsSync(path.dirname(distOutputPath))) {
    fs.writeFileSync(distOutputPath, xml, 'utf8');
  }

  const kbSize = (fs.statSync(publicOutputPath).size / 1024).toFixed(1);
  console.log(
    `✓ Generated clean Google-compliant sitemap at: ${publicOutputPath} (${addedSlugs.size + 1} URLs, ${kbSize} KB)`
  );
  console.log(`  -> Tier 1 (Latest Updates & Hero): ${tier1.length} URLs (priority 0.9, daily)`);
  console.log(`  -> Tier 2 (2025-2027 Releases): ${tier2.length} URLs (priority 0.8, daily)`);
  console.log(`  -> Tier 3 (Library Catalog): ${tier3.length} URLs (priority 0.7, weekly)`);

  return publicOutputPath;
}

// Execute immediately when called directly
generateSitemap();
