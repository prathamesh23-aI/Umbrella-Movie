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

const staticRoutes = [
  { path: '', changefreq: 'daily', priority: '1.0' },
  { path: '#movies', changefreq: 'daily', priority: '0.9' },
  { path: '#series', changefreq: 'daily', priority: '0.9' },
  { path: '#coming-soon', changefreq: 'daily', priority: '0.8' },
];

let xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
`;

// Add core landing pages
for (const route of staticRoutes) {
  const loc = route.path ? `${DOMAIN}/${route.path}` : `${DOMAIN}/`;
  xml += `  <url>
    <loc>${escapeXml(loc)}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${route.changefreq}</changefreq>
    <priority>${route.priority}</priority>
  </url>
`;
}

// Add all movies & series
for (const m of movies) {
  if (!m.slug) continue;
  const loc = `${DOMAIN}/#movie/${encodeURIComponent(m.slug)}`;
  const cleanLoc = `${DOMAIN}/movie/${encodeURIComponent(m.slug)}`;
  const imgUrl = m.posterUrl || m.backdropUrl;
  const title = escapeXml(m.title);

  xml += `  <url>
    <loc>${escapeXml(cleanLoc)}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>${m.isHeroFeatured ? '0.9' : m.isRecentlyAdded ? '0.8' : '0.7'}</priority>
`;

  if (imgUrl) {
    xml += `    <image:image>
      <image:loc>${escapeXml(imgUrl)}</image:loc>
      <image:title>${title} (${m.releaseYear || ''}) Watch Free HD</image:title>
      <image:caption>${escapeXml(m.synopsis ? m.synopsis.slice(0, 200) : title)}</image:caption>
    </image:image>
`;
  }

  xml += `  </url>
`;
}

xml += `</urlset>\n`;

fs.writeFileSync(outputPath, xml, 'utf8');
console.log(`✓ Generated sitemap at: ${outputPath} (${staticRoutes.length + movies.length} URLs, ${(fs.statSync(outputPath).size / 1024 / 1024).toFixed(2)} MB)`);
