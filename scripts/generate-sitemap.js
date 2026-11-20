import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.dirname(__dirname);

const dbPath = path.join(rootDir, 'data', 'umbrella-db.json');
const outputPath = path.join(rootDir, 'public', 'sitemap.xml');

if (!fs.existsSync(dbPath)) {
  console.error(`Database not found at ${dbPath}`);
  process.exit(1);
}

const rawDb = fs.readFileSync(dbPath, 'utf8');
const db = JSON.parse(rawDb);
const movies = db.movies || [];

const DOMAIN = 'https://umbrellamovie.com';
const today = new Date().toISOString().split('T')[0];

function escapeXml(unsafe) {
  if (!unsafe) return '';
  return String(unsafe)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

let xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${DOMAIN}/</loc>
    <lastmod>${today}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
`;

const addedSlugs = new Set();

// Add all movies & series with clean, fragment-free canonical URLs
for (const m of movies) {
  if (!m.slug) continue;
  const cleanSlug = m.slug.trim().toLowerCase();
  if (addedSlugs.has(cleanSlug)) continue;
  addedSlugs.add(cleanSlug);

  const cleanLoc = `${DOMAIN}/movie/${encodeURIComponent(cleanSlug)}`;
  const priority = m.isHeroFeatured ? '0.9' : m.isRecentlyAdded ? '0.8' : '0.7';

  xml += `  <url>
    <loc>${escapeXml(cleanLoc)}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>${priority}</priority>
  </url>
`;
}

xml += `</urlset>\n`;

fs.writeFileSync(outputPath, xml, 'utf8');
console.log(`✓ Generated clean Google-compliant sitemap at: ${outputPath} (${addedSlugs.size + 1} URLs, ${(fs.statSync(outputPath).size / 1024).toFixed(1)} KB)`);

