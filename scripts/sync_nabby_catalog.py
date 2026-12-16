#!/usr/bin/env python3
"""
Inspects and syncs new movies and web series from https://nabby.pro/ into Umbrella Movie:
- Crawls /movies, /browse/movies/{trending,popular,top-rated}
- Crawls /series, /browse/series/{trending,airing-today,popular,on-the-air,top-rated}
- Explicitly includes Aakasamlo Oka Tara (TMDB 1322273 / IMDb tt33044571)
- Attaches Nabby's 6 streaming servers (FrameX HD, VidNest HD, VidLink HD, Videasy HD,
  VidAPI HD, VSEmbed HD) alongside Umbrella Movie's 7 standard HD mirrors.
- Updates data/umbrella-db.json, data/global-catalog-2025-2027.json,
  public/api/catalog.json, and public/sitemap.xml.
"""

import html
import json
import os
import re
import subprocess
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import date

BASE_URL = "https://nabby.pro"
DATA_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data")
DB_PATH = os.path.join(DATA_DIR, "umbrella-db.json")
CATALOG_PATH = os.path.join(DATA_DIR, "global-catalog-2025-2027.json")
GD_KEY = "e11a7debaaa4f5d25b671706ffe4d2acb56efbd4"
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"


def fetch_html(url, timeout=15):
    try:
        res = subprocess.run(
            ["curl", "-s", "-L", "-A", UA, url],
            capture_output=True,
            text=True,
            timeout=timeout,
        )
        return res.stdout if res.returncode == 0 else ""
    except Exception:
        return ""


def make_movie_servers(tmdb_id, imdb_id=None):
    gd_id = imdb_id or tmdb_id
    vidout_id = imdb_id or tmdb_id
    return [
        {"name": "FrameX HD", "url": f"https://framextv.tech/embed/{tmdb_id}?autoplay=1"},
        {"name": "VidNest HD", "url": f"https://vidnest.fun/movie/{tmdb_id}"},
        {"name": "VidLink HD", "url": f"https://vidlink.pro/movie/{tmdb_id}"},
        {"name": "Videasy HD", "url": f"https://player.videasy.to/movie/{tmdb_id}?color=86efac&overlay=true"},
        {"name": "VidAPI HD", "url": f"https://stream.vidapi.xyz/vkng?tmdb={tmdb_id}"},
        {"name": "VSEmbed HD", "url": f"https://vsembed.ru/embed/movie/{tmdb_id}/"},
        {"name": "Cineverse HD", "url": f"https://rozgarlelo.modiplay.xyz/embed/tmdb/movie?id={tmdb_id}"},
        {"name": "GD mirror HD", "url": f"https://streams.iqsmartgames.com/embed/movie/{gd_id}?key={GD_KEY}"},
        {"name": "Nexus HD", "url": f"https://www.moviesnexus.fun/movie/{tmdb_id}?sv=multi-audio"},
        {"name": "Vidrift HD", "url": f"https://embed.vidrift.net/embed/movie/{tmdb_id}"},
        {"name": "VIDOUT HD", "url": f"https://vidout.pages.dev/movie/{vidout_id}"},
        {"name": "Filmu HD", "url": f"https://embed.filmu.in/movie/{tmdb_id}"},
        {"name": "Vidbolt HD", "url": f"https://vidbolt.xyz/movie/{tmdb_id}"},
    ]


def make_episode_servers(tmdb_id, s, e):
    return [
        {"name": "FrameX HD", "url": f"https://framextv.tech/embed/{tmdb_id}/{s}/{e}?autoplay=1"},
        {"name": "VidNest HD", "url": f"https://vidnest.fun/tv/{tmdb_id}/{s}/{e}"},
        {"name": "VidLink HD", "url": f"https://vidlink.pro/tv/{tmdb_id}/{s}/{e}"},
        {"name": "Videasy HD", "url": f"https://player.videasy.to/tv/{tmdb_id}/{s}/{e}?color=86efac&overlay=true&episodeSelector=true&nextEpisode=true"},
        {"name": "VidAPI HD", "url": f"https://stream.vidapi.xyz/vkng?tmdb={tmdb_id}&season={s}&episode={e}"},
        {"name": "VSEmbed HD", "url": f"https://vsembed.ru/embed/tv/{tmdb_id}/{s}/{e}/"},
        {"name": "Cineverse HD", "url": f"https://rozgarlelo.modiplay.xyz/embed/tmdb/tv?id={tmdb_id}&s={s}&e={e}"},
        {"name": "GD mirror HD", "url": f"https://streams.iqsmartgames.com/embed/tv/{tmdb_id}/{s}/{e}?key={GD_KEY}"},
        {"name": "Nexus HD", "url": f"https://www.moviesnexus.fun/tv/{tmdb_id}/{s}/{e}"},
        {"name": "Vidrift HD", "url": f"https://embed.vidrift.net/embed/tv/{tmdb_id}/{s}/{e}"},
        {"name": "VIDOUT HD", "url": f"https://vidout.pages.dev/tv/{tmdb_id}/s{s}/e{e}"},
        {"name": "Filmu HD", "url": f"https://embed.filmu.in/tv/{tmdb_id}/{s}/{e}"},
        {"name": "Vidbolt HD", "url": f"https://vidbolt.xyz/tv/{tmdb_id}/{s}/{e}"},
    ]


def slugify(text):
    s = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return s or "untitled"


def parse_duration_iso(dur):
    if not dur:
        return 115
    m = re.search(r"PT(?:(\d+)H)?(?:(\d+)M)?", str(dur))
    if not m:
        return 115
    h = int(m.group(1) or 0)
    mins = int(m.group(2) or 0)
    total = h * 60 + mins
    return total if total > 0 else 115


def extract_json_ld(html_text, target_types):
    blocks = re.findall(r'<script type="application/ld\+json"[^>]*>(.*?)</script>', html_text, re.DOTALL)
    for b in blocks:
        try:
            data = json.loads(b)
            if isinstance(data, dict) and data.get("@type") in target_types:
                return data
        except Exception:
            continue
    return None


def parse_nabby_item(kind, tmdb_id, trending_set):
    url = f"{BASE_URL}/{kind}/{tmdb_id}"
    page = fetch_html(url)
    if not page:
        return None

    is_series = kind == "series"
    ld = extract_json_ld(page, ["TVSeries"] if is_series else ["Movie"])
    if not ld:
        return None

    title = html.unescape(str(ld.get("name", "")).strip())
    if not title:
        return None

    date_str = str(ld.get("datePublished") or ld.get("startDate") or "").strip()
    year_m = re.search(r"(\d{4})", date_str)
    year = int(year_m.group(1)) if year_m else 2026
    full_date_m = re.search(r"(\d{4}-\d{2}-\d{2})", date_str)
    release_date = full_date_m.group(1) if full_date_m else ""
    today_iso = date.today().isoformat()
    is_future_release = bool(release_date and release_date > today_iso) or year > 2026
    release_status = "upcoming" if is_future_release else "released"

    synopsis = html.unescape(str(ld.get("description", "")).strip())
    if not synopsis:
        synopsis = f"Stream {title} in full HD on Umbrella Movie."

    poster = str(ld.get("image") or "")
    og_img = re.search(r'<meta property="og:image" content="([^"]+)"', page)
    backdrop = og_img.group(1) if og_img else poster
    if not poster:
        poster = backdrop

    raw_genres = ld.get("genre") or []
    if isinstance(raw_genres, str):
        raw_genres = [raw_genres]
    genres = [html.unescape(str(g).strip()) for g in raw_genres if g] or ["Drama"]

    director_obj = ld.get("director")
    director = "Nabby Showcase"
    if isinstance(director_obj, dict) and director_obj.get("name"):
        director = html.unescape(str(director_obj["name"]))
    elif isinstance(director_obj, list) and director_obj:
        first_d = director_obj[0]
        if isinstance(first_d, dict) and first_d.get("name"):
            director = html.unescape(str(first_d["name"]))

    actors = ld.get("actor") or []
    cast_list = []
    for idx, act in enumerate(actors[:8]):
        if isinstance(act, dict) and act.get("name"):
            cast_list.append({
                "id": f"c-nabby-{tmdb_id}-{idx}",
                "name": html.unescape(str(act["name"])),
                "role": "Cast",
                "department": "Cast",
            })

    rating_val = 8.2
    agg = ld.get("aggregateRating")
    if isinstance(agg, dict) and agg.get("ratingValue"):
        try:
            r = float(agg["ratingValue"])
            if r > 0:
                rating_val = round(r, 1)
        except Exception:
            pass

    runtime = 45 if is_series else parse_duration_iso(ld.get("duration"))
    slug = slugify(title)
    imdb_id = "tt33044571" if str(tmdb_id) == "1322273" else None

    episodes = []
    embed_servers = []
    if is_series:
        ep_pairs = re.findall(rf'/watch/series/{tmdb_id}\?s=(\d+)(?:&amp;|&)e=(\d+)', page)
        unique_pairs = sorted(set((int(s), int(e)) for s, e in ep_pairs))
        if not unique_pairs:
            num_eps = min(int(ld.get("numberOfEpisodes") or 8), 12)
            unique_pairs = [(1, e) for e in range(1, max(num_eps, 1) + 1)]
        for s_num, e_num in unique_pairs[:40]:
            episodes.append({
                "id": f"ep-s{s_num}-e{e_num}",
                "seasonNumber": s_num,
                "episodeNumber": e_num,
                "title": f"Episode {e_num}",
                "synopsis": f"Season {s_num}, Episode {e_num} of {title}.",
                "runtimeMinutes": 45,
                "thumbnailUrl": backdrop or poster,
                "mediaAssets": [],
                "embedServers": make_episode_servers(tmdb_id, s_num, e_num),
            })
    else:
        embed_servers = make_movie_servers(tmdb_id, imdb_id)

    is_special = str(tmdb_id) == "1322273"
    is_trending = is_special or (f"{kind}:{tmdb_id}" in trending_set) or year >= 2026

    return {
        "id": f"nabby-{kind}-{tmdb_id}",
        "slug": slug,
        "title": title,
        "type": "series" if is_series else "movie",
        "tagline": f"Stream {title} in full HD with multi-server playback on Umbrella Movie.",
        "synopsis": synopsis,
        "releaseYear": year,
        "releaseDate": release_date or None,
        "runtimeMinutes": runtime,
        "imdbRating": rating_val,
        "popularityScore": 99 if is_special else (95 if is_trending else 86),
        "language": "Telugu" if is_special else "English",
        "country": "India" if is_special else "United States",
        "maturityRating": "TV-MA" if is_series else "PG-13",
        "licenseLabel": "Nabby TMDB Showcase",
        "genres": genres,
        "director": director,
        "cast": cast_list or [{"id": f"c-nabby-{tmdb_id}", "name": f"{title} Cast", "role": "Lead", "department": "Cast"}],
        "posterUrl": poster,
        "backdropUrl": backdrop,
        "trailerUrl": "",
        "isHeroFeatured": is_special,
        "heroRank": 1 if is_special else None,
        "recentUpdateRank": 1 if is_special else None,
        "isTrending": is_trending,
        "isRecentlyAdded": is_special or (not is_future_release and (year >= 2025 or (release_date >= "2026-11-01"))),
        "releaseStatus": release_status,
        "introStartSec": 0,
        "introEndSec": 15,
        "mediaAssets": [],
        "embedServers": embed_servers,
        "episodes": episodes,
        "subtitles": [],
        "tmdbId": str(tmdb_id),
    }


def discover_catalog_ids():
    movie_pages = [
        "/",
        "/movies",
        "/browse/movies/now-playing",
        "/browse/movies/trending",
        "/browse/movies/trending-week",
        "/browse/movies/popular",
        "/browse/movies/top-rated",
        "/browse/movies/upcoming",
    ]
    series_pages = [
        "/",
        "/series",
        "/browse/series/trending",
        "/browse/series/trending-week",
        "/browse/series/airing-today",
        "/browse/series/popular",
        "/browse/series/on-the-air",
        "/browse/series/top-rated",
    ]

    crawl_urls = set()
    for p in movie_pages + series_pages:
        crawl_urls.add(BASE_URL + p)
        if "/browse/" in p:
            for page_num in range(2, 11):
                crawl_urls.add(f"{BASE_URL}{p}?page={page_num}")

    # Include sitemaps (movies, series, AI) and all genre pages
    crawl_urls.update([
        f"{BASE_URL}/sitemap-movies.xml",
        f"{BASE_URL}/sitemap-series.xml",
        f"{BASE_URL}/sitemap-ai.xml",
    ])
    sm_genres = fetch_html(f"{BASE_URL}/sitemap-genres.xml")
    genre_urls = sorted(set(re.findall(r"<loc>(https://nabby\.pro/[^<]+)</loc>", sm_genres)))
    crawl_urls.update(genre_urls)

    movie_ids = ["1322273", "1645554"]  # Aakasamlo Oka Tara & Dalimb
    series_ids = []
    movie_seen = set(movie_ids)
    series_seen = set()
    trending_set = {"movie:1322273", "movie:1645554"}

    def fetch_pair(u):
        return u, fetch_html(u)

    with ThreadPoolExecutor(max_workers=12) as pool:
        for u, txt in pool.map(fetch_pair, sorted(crawl_urls)):
            if not txt:
                continue
            is_trending_url = ("trending" in u) or ("airing-today" in u)
            for mid in re.findall(r"/movie/(\d+)", txt):
                if mid not in movie_seen:
                    movie_seen.add(mid)
                    movie_ids.append(mid)
                if is_trending_url:
                    trending_set.add(f"movie:{mid}")
            for sid in re.findall(r"/series/(\d+)", txt):
                if sid not in series_seen:
                    series_seen.add(sid)
                    series_ids.append(sid)
                if is_trending_url:
                    trending_set.add(f"series:{sid}")

    return movie_ids, series_ids, trending_set


def main():
    print("=" * 72)
    print("UMBRELLA MOVIE — NABBY.PRO FULL CATALOG & SERVER SYNC")
    print("=" * 72)

    movie_ids, series_ids, trending_set = discover_catalog_ids()
    print(f"Discovered {len(movie_ids)} unique movies and {len(series_ids)} unique series from nabby.pro.")

    targets = [("movie", mid) for mid in movie_ids] + [("series", sid) for sid in series_ids]
    parsed_items = []
    with ThreadPoolExecutor(max_workers=16) as pool:
        futures = {pool.submit(parse_nabby_item, kind, tid, trending_set): (kind, tid) for kind, tid in targets}
        for fut in as_completed(futures):
            res = fut.result()
            if res:
                parsed_items.append(res)

    print(f"Parsed {len(parsed_items)} valid items from nabby.pro.")

    with open(DB_PATH, "r", encoding="utf-8") as f:
        db = json.load(f)

    movies_list = db.get("movies", [])
    by_tmdb_type = {
        (str(m.get("tmdbId")), m.get("type")): m
        for m in movies_list
        if m.get("tmdbId")
    }
    by_slug_type = {(m.get("slug"), m.get("type")): m for m in movies_list}
    by_norm_type = {(re.sub(r"[^a-z0-9]", "", m.get("title", "").lower()), m.get("type")): m for m in movies_list}
    used_slugs = {m.get("slug") for m in movies_list if m.get("slug")}

    added = 0
    updated = 0

    for item in parsed_items:
        norm = re.sub(r"[^a-z0-9]", "", item["title"].lower())
        existing = (
            by_tmdb_type.get((str(item["tmdbId"]), item["type"]))
            or by_slug_type.get((item["slug"], item["type"]))
            or by_norm_type.get((norm, item["type"]))
        )

        if existing:
            if not existing.get("tmdbId"):
                existing["tmdbId"] = item["tmdbId"]
            # Merge Nabby servers upfront while retaining any unique existing mirrors
            if item["type"] == "movie":
                existing_urls = {s["url"] for s in item["embedServers"]}
                merged = list(item["embedServers"]) + [
                    s for s in existing.get("embedServers", []) if s.get("url") not in existing_urls
                ]
                existing["embedServers"] = merged
                existing["episodes"] = []
            else:
                if len(item["episodes"]) >= len(existing.get("episodes", [])):
                    existing["episodes"] = item["episodes"]
                else:
                    for new_ep in item["episodes"]:
                        m_ep = next(
                            (
                                e for e in existing.get("episodes", [])
                                if e.get("seasonNumber") == new_ep["seasonNumber"]
                                and e.get("episodeNumber") == new_ep["episodeNumber"]
                            ),
                            None,
                        )
                        if m_ep:
                            m_urls = {s["url"] for s in new_ep["embedServers"]}
                            m_ep["embedServers"] = list(new_ep["embedServers"]) + [
                                s for s in m_ep.get("embedServers", []) if s.get("url") not in m_urls
                            ]

            if item.get("posterUrl") and (not existing.get("posterUrl") or item["tmdbId"] == "1322273"):
                existing["posterUrl"] = item["posterUrl"]
            if item.get("backdropUrl") and (not existing.get("backdropUrl") or item["tmdbId"] == "1322273"):
                existing["backdropUrl"] = item["backdropUrl"]
            if item.get("releaseDate"):
                existing["releaseDate"] = item["releaseDate"]
            if existing.get("releaseStatus") == "upcoming" and item.get("releaseStatus") == "released":
                if existing.get("embedServers") or existing.get("episodes"):
                    existing["releaseStatus"] = "released"
                    existing["isRecentlyAdded"] = True
            if item["tmdbId"] == "1322273":
                existing["isHeroFeatured"] = True
                existing["heroRank"] = 1
                existing["recentUpdateRank"] = 1
                existing["isRecentlyAdded"] = True
                existing["isTrending"] = True
                existing["releaseYear"] = 2026
                existing["language"] = "Telugu"
                existing["country"] = "India"
                existing["director"] = "Pavan Sadineni"
                existing["cast"] = item["cast"]
                existing["synopsis"] = item["synopsis"]
            elif item["isRecentlyAdded"]:
                existing["isRecentlyAdded"] = True
            updated += 1
        else:
            candidate_slug = item["slug"]
            if candidate_slug in used_slugs:
                candidate_slug = f"{item['slug']}-{item['releaseYear']}"
            if candidate_slug in used_slugs:
                candidate_slug = f"{item['slug']}-{item['tmdbId']}"
            item["slug"] = candidate_slug
            used_slugs.add(candidate_slug)

            if item["tmdbId"] == "1322273":
                movies_list.insert(0, item)
            else:
                movies_list.append(item)
            by_tmdb_type[(str(item["tmdbId"]), item["type"])] = item
            by_slug_type[(item["slug"], item["type"])] = item
            by_norm_type[(norm, item["type"])] = item
            added += 1

    # Bump existing rank #1 hero/recent slots down cleanly if Aakasamlo Oka Tara took #1
    for m in movies_list:
        if m.get("slug") != "aakasamlo-oka-tara":
            if m.get("recentUpdateRank") == 1:
                m["recentUpdateRank"] = 2
            if m.get("heroRank") == 1:
                m["heroRank"] = 2

    db["movies"] = movies_list
    with open(DB_PATH, "w", encoding="utf-8") as f:
        json.dump(db, f, indent=2, ensure_ascii=False)

    with open(CATALOG_PATH, "w", encoding="utf-8") as f:
        json.dump(movies_list, f, indent=2, ensure_ascii=False)

    print(f"Sync complete: {added} brand-new titles added, {updated} existing titles upgraded with Nabby servers.")
    print(f"Total catalog size: {len(movies_list)} titles.")

    print("\nRegenerating public/api/catalog.json and public/sitemap.xml...")
    root_dir = os.path.dirname(DATA_DIR)
    subprocess.run(["node", "scripts/generate-static-catalog.js"], cwd=root_dir, check=True)
    subprocess.run(["node", "scripts/generate-sitemap.js"], cwd=root_dir, check=True)
    print("Done!")


if __name__ == "__main__":
    main()
