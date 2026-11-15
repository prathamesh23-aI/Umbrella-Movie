import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  EmbedServer,
  Episode,
  MaturityRating,
  MediaAsset,
  MovieItem,
  SubtitleTrack,
} from '../src/types/umbrella.ts';
import type { UmbrellaDatabase } from '../server/db.ts';

const DB_FILE_PATH = path.resolve(process.cwd(), 'data/umbrella-db.json');

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function parseCSVLine(text: string): string[] {
  const result: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"' || char === "'") {
      if (inQuotes && text[i + 1] === char) {
        cur += char;
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += char;
    }
  }
  result.push(cur.trim());
  return result;
}

function parseCSV(content: string): Array<Record<string, string>> {
  const lines = content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'));

  if (lines.length < 2) return [];

  const headers = parseCSVLine(lines[0]).map((h) =>
    h.toLowerCase().replace(/[^a-z0-9_]/g, '')
  );

  const rows: Array<Record<string, string>> = [];
  for (let i = 1; i < lines.length; i++) {
    const values = parseCSVLine(lines[i]);
    const row: Record<string, string> = {};
    headers.forEach((h, index) => {
      row[h] = values[index] || '';
    });
    rows.push(row);
  }
  return rows;
}

function normalizeItem(raw: Record<string, any>): MovieItem | null {
  const title = (raw.title || raw.name || '').trim();
  if (!title) return null;

  const type = raw.type === 'series' || raw.type === 'webseries' ? 'series' : 'movie';
  const slug = (raw.slug || slugify(title)).trim();
  const id = raw.id || `${type === 'series' ? 'ser' : 'mov'}-${slug}`;

  // Parse genres
  let genres: string[] = [];
  if (Array.isArray(raw.genres)) {
    genres = raw.genres.map(String).map((g) => g.trim()).filter(Boolean);
  } else if (typeof raw.genres === 'string') {
    genres = raw.genres.split(/[,|]/).map((g: string) => g.trim()).filter(Boolean);
  }
  if (genres.length === 0) {
    genres = ['Drama'];
  }

  // Parse servers
  const embedServers: EmbedServer[] = [];
  if (Array.isArray(raw.embedServers)) {
    for (const s of raw.embedServers) {
      if (s && typeof s === 'object' && s.url) {
        embedServers.push({
          name: (s.name || 'HD Server').trim(),
          url: String(s.url).trim(),
        });
      }
    }
  }

  // Also check CSV-style server columns: server1_name, server1_url, ...
  for (let i = 1; i <= 10; i++) {
    const sUrl = raw[`server${i}_url`] || raw[`server_${i}_url`] || raw[`server${i}`];
    const sName = raw[`server${i}_name`] || raw[`server_${i}_name`] || `Server ${i} HD`;
    if (sUrl && typeof sUrl === 'string' && sUrl.trim()) {
      embedServers.push({
        name: String(sName).trim(),
        url: sUrl.trim(),
      });
    }
  }

  // Direct media assets
  const mediaAssets: MediaAsset[] = [];
  if (Array.isArray(raw.mediaAssets)) {
    for (const m of raw.mediaAssets) {
      if (m && m.url) {
        mediaAssets.push({
          id: m.id || crypto.randomUUID(),
          quality: m.quality || 'Auto (HLS)',
          format: m.format || (m.url.endsWith('.m3u8') ? 'hls' : 'mp4'),
          url: m.url,
        });
      }
    }
  } else if (raw.streamUrl || raw.stream_url || raw.videoUrl) {
    const url = (raw.streamUrl || raw.stream_url || raw.videoUrl).trim();
    mediaAssets.push({
      id: crypto.randomUUID(),
      quality: 'Auto (HLS)',
      format: url.endsWith('.m3u8') ? 'hls' : 'mp4',
      url,
    });
  }

  // Cast members
  const cast: MovieItem['cast'] = [];
  if (Array.isArray(raw.cast)) {
    raw.cast.forEach((c, index) => {
      if (typeof c === 'string') {
        cast.push({ id: `c-${index}`, name: c.trim(), role: 'Cast', department: 'Cast' });
      } else if (c && c.name) {
        cast.push({
          id: c.id || `c-${index}`,
          name: c.name.trim(),
          role: c.role || 'Cast',
          department: c.department || 'Cast',
        });
      }
    });
  } else if (typeof raw.cast === 'string' && raw.cast.trim()) {
    raw.cast.split(/[,|]/).forEach((c: string, index: number) => {
      const name = c.trim();
      if (name) {
        cast.push({ id: `c-${index}`, name, role: 'Cast', department: 'Cast' });
      }
    });
  }

  // Subtitles
  const subtitles: SubtitleTrack[] = [];
  if (Array.isArray(raw.subtitles)) {
    raw.subtitles.forEach((s) => {
      if (s && s.url) {
        subtitles.push({
          id: s.id || `${slug}-${s.lang || 'en'}`,
          lang: s.lang || 'en',
          label: s.label || 'English',
          url: s.url,
        });
      }
    });
  } else {
    subtitles.push({
      id: `${slug}-en`,
      lang: 'en',
      label: 'English',
      url: `/api/subtitles/${slug}/en.vtt`,
    });
  }

  // Episodes for series
  let episodes: Episode[] | undefined;
  if (type === 'series') {
    episodes = [];
    if (Array.isArray(raw.episodes)) {
      raw.episodes.forEach((ep, epIndex) => {
        if (!ep || typeof ep !== 'object') return;
        const epServers: EmbedServer[] = [];
        if (Array.isArray(ep.embedServers)) {
          ep.embedServers.forEach((s: any) => {
            if (s && s.url) epServers.push({ name: s.name || 'HD Server', url: s.url });
          });
        }
        for (let i = 1; i <= 10; i++) {
          const sUrl = ep[`server${i}_url`] || ep[`server${i}`];
          const sName = ep[`server${i}_name`] || `Server ${i} HD`;
          if (sUrl) epServers.push({ name: sName, url: sUrl });
        }

        const epMedia: MediaAsset[] = [];
        if (ep.streamUrl || ep.videoUrl) {
          const u = (ep.streamUrl || ep.videoUrl).trim();
          epMedia.push({
            id: crypto.randomUUID(),
            quality: 'Auto (HLS)',
            format: u.endsWith('.m3u8') ? 'hls' : 'mp4',
            url: u,
          });
        }

        episodes!.push({
          id: ep.id || `ep-${id}-${epIndex + 1}`,
          seriesId: id,
          seasonNumber: Number(ep.seasonNumber || ep.season) || 1,
          episodeNumber: Number(ep.episodeNumber || ep.episode) || epIndex + 1,
          title: ep.title || `Episode ${epIndex + 1}`,
          synopsis: ep.synopsis || '',
          runtimeMinutes: Number(ep.runtimeMinutes || ep.runtime) || 45,
          thumbnailUrl: ep.thumbnailUrl || ep.thumbnail || raw.backdropUrl || raw.posterUrl || '',
          introStartSec: Number(ep.introStartSec) || 0,
          introEndSec: Number(ep.introEndSec) || 0,
          mediaAssets: epMedia,
          embedServers: epServers,
          subtitles: [],
        });
      });
    }
  }

  return {
    id,
    slug,
    title,
    type,
    tagline: raw.tagline || `${title} streaming on Umbrella Movie.`,
    synopsis: raw.synopsis || raw.description || `${title} (${raw.releaseYear || new Date().getFullYear()}).`,
    releaseYear: Number(raw.releaseYear || raw.year) || new Date().getFullYear(),
    runtimeMinutes: Number(raw.runtimeMinutes || raw.runtime) || (type === 'series' ? 45 : 120),
    imdbRating: Number(raw.imdbRating || raw.rating) || 7.5,
    popularityScore: Number(raw.popularityScore) || 85,
    language: raw.language || 'English',
    country: raw.country || 'Global',
    maturityRating: (raw.maturityRating || raw.maturity || 'TV-14') as MaturityRating,
    licenseLabel: raw.licenseLabel || 'Authorized Multi-Server Stream',
    genres,
    director: raw.director || 'Director',
    cast,
    posterUrl: raw.posterUrl || raw.poster || 'https://image.tmdb.org/t/p/w500/m0ks2o59mOAz6WdCybJ5FAUNTOU.jpg',
    backdropUrl: raw.backdropUrl || raw.backdrop || raw.posterUrl || raw.poster || 'https://image.tmdb.org/t/p/w1280/m0ks2o59mOAz6WdCybJ5FAUNTOU.jpg',
    trailerUrl: raw.trailerUrl || raw.trailer || '',
    isHeroFeatured: Boolean(raw.isHeroFeatured || raw.featured),
    isTrending: raw.isTrending !== undefined ? Boolean(raw.isTrending) : true,
    isRecentlyAdded: raw.isRecentlyAdded !== undefined ? Boolean(raw.isRecentlyAdded) : true,
    releaseStatus: raw.releaseStatus === 'upcoming' ? 'upcoming' : 'released',
    introStartSec: Number(raw.introStartSec) || 0,
    introEndSec: Number(raw.introEndSec) || 0,
    mediaAssets,
    embedServers,
    subtitles,
    episodes,
  };
}

async function main() {
  const args = process.argv.slice(2);
  const isDryRun = args.includes('--dry-run');
  const isReplaceAll = args.includes('--replace-all');
  const fileArg = args.find((a) => !a.startsWith('--'));

  if (!fileArg || args.includes('--help') || args.includes('-h')) {
    console.log(`
=============================================================
   Umbrella Movie — Batch Titles & Server Ingestion Tool
=============================================================

Usage:
  npm run import -- <path-to-file.json|csv> [options]

Options:
  --dry-run       Preview parsed titles without saving to database
  --replace-all   Replace existing catalog instead of upserting

Examples:
  npm run import -- data/sample-import.json
  npm run import -- data/sample-import.csv --dry-run
    `);
    process.exit(0);
  }

  const filePath = path.resolve(process.cwd(), fileArg);
  if (!fs.existsSync(filePath)) {
    console.error(`Error: File not found at ${filePath}`);
    process.exit(1);
  }

  console.log(`Reading import file: ${filePath}`);
  const content = fs.readFileSync(filePath, 'utf8');

  let rawItems: any[] = [];
  if (filePath.endsWith('.json')) {
    try {
      const parsed = JSON.parse(content);
      if (Array.isArray(parsed)) {
        rawItems = parsed;
      } else if (parsed && Array.isArray(parsed.movies)) {
        rawItems = parsed.movies;
      } else if (parsed && Array.isArray(parsed.items)) {
        rawItems = parsed.items;
      } else if (parsed && typeof parsed === 'object') {
        rawItems = [parsed];
      }
    } catch (err) {
      console.error(`Invalid JSON in ${filePath}:`, err);
      process.exit(1);
    }
  } else if (filePath.endsWith('.csv')) {
    rawItems = parseCSV(content);
  } else {
    console.error('Error: Only .json or .csv files are supported.');
    process.exit(1);
  }

  if (rawItems.length === 0) {
    console.log('No records found in the import file.');
    return;
  }

  const validItems: MovieItem[] = [];
  for (const raw of rawItems) {
    const item = normalizeItem(raw);
    if (item) {
      validItems.push(item);
    } else {
      console.warn('Skipping invalid entry (missing title):', raw);
    }
  }

  console.log(`Parsed ${validItems.length} valid title(s) from input.`);

  if (validItems.length === 0) {
    console.log('Nothing to import.');
    return;
  }

  // Load existing DB
  let db: UmbrellaDatabase;
  try {
    const dbRaw = fs.readFileSync(DB_FILE_PATH, 'utf8');
    db = JSON.parse(dbRaw);
  } catch (err) {
    console.error('Error reading data/umbrella-db.json:', err);
    process.exit(1);
  }

  let addedCount = 0;
  let updatedCount = 0;

  if (isReplaceAll) {
    db.movies = validItems;
    addedCount = validItems.length;
  } else {
    for (const newItem of validItems) {
      const existingIdx = db.movies.findIndex(
        (m) => m.id === newItem.id || m.slug === newItem.slug
      );
      if (existingIdx >= 0) {
        db.movies[existingIdx] = { ...db.movies[existingIdx], ...newItem };
        updatedCount++;
      } else {
        db.movies.push(newItem);
        addedCount++;
      }
    }
  }

  // Update trending searches
  const newTitles = validItems.map((v) => v.title);
  db.trendingSearches = Array.from(
    new Set([...newTitles.slice(0, 5), ...db.trendingSearches])
  ).slice(0, 10);

  console.log('\n--- Ingestion Summary ---');
  console.log(`Titles processed: ${validItems.length}`);
  console.log(`New titles added: ${addedCount}`);
  console.log(`Existing updated: ${updatedCount}`);
  console.log(`Total in catalog: ${db.movies.length}`);

  console.log('\nSample items imported:');
  validItems.slice(0, 5).forEach((item, idx) => {
    const serverCount = item.embedServers?.length || 0;
    const epCount = item.episodes?.length || 0;
    console.log(
      `  ${idx + 1}. [${item.type.toUpperCase()}] "${item.title}" (${item.releaseYear}) — ${serverCount} server(s)${
        epCount > 0 ? `, ${epCount} episode(s)` : ''
      }`
    );
  });

  if (isDryRun) {
    console.log('\n[DRY RUN] No changes were written to disk.');
  } else {
    fs.writeFileSync(DB_FILE_PATH, JSON.stringify(db, null, 2), 'utf8');
    console.log(`\nSuccessfully persisted updates to: ${DB_FILE_PATH}`);
  }
}

void main();
