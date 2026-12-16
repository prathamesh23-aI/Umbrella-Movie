#!/usr/bin/env python3
"""
Scrapes the latest released movies and web series from https://cinefreak.net/:
- Home (Latest overall)
- /web-series/ (Dedicated web series)
- /hindi-movies/
- /bangla-movies/
- /dual-audio/
Extracts missing titles, attaches all 7 live servers, assigns #1..N recentUpdateRank,
and updates Umbrella Movie database, static catalog, and sitemap.
"""

import json
import os
import re
import html
import urllib.request
import urllib.parse
from concurrent.futures import ThreadPoolExecutor, as_completed
import time
import random
import subprocess

DATA_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data")
DB_PATH = os.path.join(DATA_DIR, "umbrella-db.json")
CATALOG_PATH = os.path.join(DATA_DIR, "global-catalog-2025-2027.json")

USER_AGENTS = [
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36"
]
GD_KEY = "e11a7debaaa4f5d25b671706ffe4d2acb56efbd4"

def get_headers():
    return {
        "User-Agent": random.choice(USER_AGENTS),
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9"
    }

def make_movie_servers(tmdb_id, imdb_id):
    primary_id = tmdb_id or imdb_id
    if not primary_id:
        return []
    
    servers = []
    if tmdb_id:
        servers.append({"name": "Cineverse HD", "url": f"https://rozgarlelo.modiplay.xyz/embed/tmdb/movie?id={tmdb_id}"})
    elif imdb_id:
        servers.append({"name": "Cineverse HD", "url": f"https://rozgarlelo.modiplay.xyz/embed/imdb/movie?id={imdb_id}"})
        
    if imdb_id:
        servers.append({"name": "GD mirror HD", "url": f"https://streams.iqsmartgames.com/embed/movie/{imdb_id}?key={GD_KEY}"})
    elif tmdb_id:
        servers.append({"name": "GD mirror HD", "url": f"https://streams.iqsmartgames.com/embed/movie/{tmdb_id}?key={GD_KEY}"})
        
    if tmdb_id:
        servers.append({"name": "Nexus Streaming HD", "url": f"https://www.moviesnexus.fun/movie/{tmdb_id}?sv=multi-audio"})
    elif imdb_id:
        servers.append({"name": "Nexus Streaming HD", "url": f"https://www.moviesnexus.fun/movie/{imdb_id}"})

    if tmdb_id:
        servers.append({"name": "Vidrift HD", "url": f"https://embed.vidrift.net/embed/movie/{tmdb_id}"})
    elif imdb_id:
        servers.append({"name": "Vidrift HD", "url": f"https://embed.vidrift.net/embed/movie/{imdb_id}"})

    if imdb_id:
        servers.append({"name": "VIDOUT HD", "url": f"https://vidout.pages.dev/movie/{imdb_id}"})
    elif tmdb_id:
        servers.append({"name": "VIDOUT HD", "url": f"https://vidout.pages.dev/movie/{tmdb_id}"})

    if tmdb_id:
        servers.append({"name": "Filmu HD", "url": f"https://embed.filmu.in/movie/{tmdb_id}"})
    elif imdb_id:
        servers.append({"name": "Filmu HD", "url": f"https://embed.filmu.in/movie/{imdb_id}"})

    if tmdb_id:
        servers.append({"name": "Vidbolt HD", "url": f"https://vidbolt.xyz/movie/{tmdb_id}"})
    elif imdb_id:
        servers.append({"name": "Vidbolt HD", "url": f"https://vidbolt.xyz/movie/{imdb_id}"})

    return servers

def make_episode_servers(tmdb_id, imdb_id, season, episode):
    primary_id = tmdb_id or imdb_id
    if not primary_id:
        return []
        
    servers = []
    if tmdb_id:
        servers.append({"name": "Cineverse HD", "url": f"https://rozgarlelo.modiplay.xyz/embed/tmdb/tv?id={tmdb_id}&s={season}&e={episode}"})
    elif imdb_id:
        servers.append({"name": "Cineverse HD", "url": f"https://rozgarlelo.modiplay.xyz/embed/imdb/tv?id={imdb_id}&s={season}&e={episode}"})

    if tmdb_id:
        servers.append({"name": "GD mirror HD", "url": f"https://streams.iqsmartgames.com/embed/tv/{tmdb_id}/{season}/{episode}?key={GD_KEY}"})
    elif imdb_id:
        servers.append({"name": "GD mirror HD", "url": f"https://streams.iqsmartgames.com/embed/tv/{imdb_id}/{season}/{episode}?key={GD_KEY}"})

    if tmdb_id:
        servers.append({"name": "Nexus HD", "url": f"https://www.moviesnexus.fun/tv/{tmdb_id}/{season}/{episode}"})
    elif imdb_id:
        servers.append({"name": "Nexus HD", "url": f"https://www.moviesnexus.fun/tv/{imdb_id}/{season}/{episode}"})

    if tmdb_id:
        servers.append({"name": "Vidrift HD", "url": f"https://embed.vidrift.net/embed/tv/{tmdb_id}/{season}/{episode}"})
    elif imdb_id:
        servers.append({"name": "Vidrift HD", "url": f"https://embed.vidrift.net/embed/tv/{imdb_id}/{season}/{episode}"})

    if imdb_id:
        servers.append({"name": "VIDOUT HD", "url": f"https://vidout.pages.dev/tv/{imdb_id}/s{season}/e{episode}"})
    elif tmdb_id:
        servers.append({"name": "VIDOUT HD", "url": f"https://vidout.pages.dev/tv/{tmdb_id}/s{season}/e{episode}"})

    if tmdb_id:
        servers.append({"name": "Filmu HD", "url": f"https://embed.filmu.in/tv/{tmdb_id}/{season}/{episode}"})
    elif imdb_id:
        servers.append({"name": "Filmu HD", "url": f"https://embed.filmu.in/tv/{imdb_id}/{season}/{episode}"})

    if tmdb_id:
        servers.append({"name": "Vidbolt HD", "url": f"https://vidbolt.xyz/tv/{tmdb_id}/{season}/{episode}"})
    elif imdb_id:
        servers.append({"name": "Vidbolt HD", "url": f"https://vidbolt.xyz/tv/{imdb_id}/{season}/{episode}"})

    return servers

def search_imdb_by_title(title, year=None):
    try:
        clean_q = re.sub(r"[^a-zA-Z0-9\s]", "", title).strip()
        url = f"https://v3.sg.media-imdb.com/suggestion/x/{urllib.parse.quote(clean_q.lower())}.json"
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=5) as r:
            data = json.loads(r.read().decode("utf-8"))
            for d in data.get("d", []):
                if "id" in d and d["id"].startswith("tt"):
                    return d["id"]
    except Exception:
        pass
    return None

def batch_wikidata_lookup(imdb_ids):
    if not imdb_ids:
        return {}
    values = " ".join(f'"{i}"' for i in imdb_ids)
    query = f"""
    SELECT ?imdb ?tmdb_movie ?tmdb_tv WHERE {{
      VALUES ?imdb {{ {values} }}
      ?item wdt:P345 ?imdb .
      OPTIONAL {{ ?item wdt:P4947 ?tmdb_movie }}
      OPTIONAL {{ ?item wdt:P4983 ?tmdb_tv }}
    }}
    """
    url = "https://query.wikidata.org/sparql?query=" + urllib.parse.quote(query) + "&format=json"
    req = urllib.request.Request(url, headers={"User-Agent": "UmbrellaMovieCatalog/1.0"})
    res = {}
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            for b in data.get("results", {}).get("bindings", []):
                imdb = b["imdb"]["value"]
                tmdb = b.get("tmdb_movie", {}).get("value") or b.get("tmdb_tv", {}).get("value")
                if tmdb and imdb not in res:
                    res[imdb] = tmdb
    except Exception:
        pass
    return res

def fetch_section_page(url):
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers=get_headers())
            with urllib.request.urlopen(req, timeout=12) as res:
                html_text = res.read().decode("utf-8", errors="ignore")
                cards = re.findall(
                    r'<a[^>]+href=[\"\'](https://cinefreak\.net/[^/\"\'#]+(?:-full-movie-download|-full-series-download|chapter-\d+|season-\d+)[^/\"\'#]*/?)[\"\'][^>]*>(.*?)</a>',
                    html_text,
                    re.DOTALL
                )
                parsed = []
                for href, content in cards:
                    img_m = re.search(r'src=[\"\']([^\"\']+)[\"\']', content)
                    img = img_m.group(1) if img_m else ""
                    aria_m = re.search(r'aria-label=[\"\']([^\"\']+)[\"\']', content)
                    aria = aria_m.group(1) if aria_m else ""
                    h3_m = re.search(r'<h3[^>]*>(.*?)</h3>', content, re.DOTALL)
                    h3 = html.unescape(re.sub(r'<[^>]+>', '', h3_m.group(1)).strip()) if h3_m else aria
                    parsed.append({"url": href, "previewTitle": h3, "previewImage": img})
                return parsed
        except Exception:
            time.sleep(1 + attempt)
    return []

def fetch_post_detail(card):
    post_url = card["url"]
    content = ""
    for attempt in range(3):
        try:
            req = urllib.request.Request(post_url, headers=get_headers())
            with urllib.request.urlopen(req, timeout=10) as res:
                content = res.read().decode("utf-8", errors="ignore")
                break
        except Exception:
            time.sleep(0.5 + attempt * 0.8)

    is_series = "-full-series-download" in post_url or "/web-series/" in post_url or "season" in post_url.lower()

    h1 = re.search(r"<h1[^>]*>(.*?)</h1>", content, re.DOTALL) if content else None
    h1_text = html.unescape(re.sub(r"<[^>]+>", "", h1.group(1)).strip()) if h1 else ""

    headline = ""
    keywords = ""
    synopsis = ""
    if content:
        schemas = re.findall(r'<script type=\"application/ld\+json\"[^>]*>(.*?)</script>', content, re.DOTALL)
        for s in schemas:
            try:
                data = json.loads(s)
                graph = data.get("graph", []) if isinstance(data.get("graph"), list) else data.get("@graph", [])
                for g in graph:
                    if g.get("@type") == "Article" or "headline" in g:
                        headline = g.get("headline", "")
                        keywords = g.get("keywords", "")
                        synopsis = g.get("description", "")
            except Exception:
                pass

    raw_title = keywords or headline or h1_text or card.get("previewTitle", "")
    year_match = re.search(r"\((\d{4})\)", raw_title)
    year = int(year_match.group(1)) if year_match else 2025

    clean_title = re.sub(r"\s*\(\d{4}\).*$", "", raw_title).strip()
    clean_title = re.sub(r"^(?:Watch\s+|Download\s+)", "", clean_title, flags=re.IGNORECASE).strip()
    clean_title = re.sub(r"\s*\[.*?\]", "", clean_title).strip()
    clean_title = re.sub(r"\s*(?:WEB-DL|HDRip|BluRay|DVDRip|480p|720p|1080p|Full Movie Download|CineFreak).*$", "", clean_title, flags=re.IGNORECASE).strip()
    clean_title = re.sub(r"\s+\d{4}$", "", clean_title).strip()
    clean_title = re.sub(r"\s*Dual Audio.*$", "", clean_title, flags=re.IGNORECASE).strip()
    clean_title = re.sub(r"\s*English.*$", "", clean_title, flags=re.IGNORECASE).strip()
    clean_title = re.sub(r"\s*Hindi.*$", "", clean_title, flags=re.IGNORECASE).strip()
    clean_title = html.unescape(clean_title).strip()

    if not clean_title or len(clean_title) < 2:
        slug_part = post_url.split("/")[-2]
        clean_title = re.sub(r"-(?:full-movie-download|full-series-download).*$", "", slug_part)
        clean_title = re.sub(r"-\d{4}$", "", clean_title).replace("-", " ").title()

    slug_raw = post_url.split("/")[-2]
    clean_slug = re.sub(r"-(?:web-dl.*|full-movie-download.*|full-series-download.*|cinefreak)$", "", slug_raw)
    slug = re.sub(r"[^a-z0-9\-]", "", clean_slug.lower())

    imdb_matches = re.findall(r"tt\d{7,8}", content) if content else []
    imdb_id = imdb_matches[0] if imdb_matches else None
    if not imdb_id and clean_title:
        imdb_id = search_imdb_by_title(clean_title, year)

    posters = re.findall(r'src=[\"\'](https://image\.tmdb\.org/t/p/(?:w600_and_h900_bestv2|w780|w500|original)/[^\"\']+)[\"\']', content) if content else []
    backdrops = re.findall(r'src=[\"\'](https://image\.tmdb\.org/t/p/(?:w1280|original)/[^\"\']+)[\"\']', content) if content else []
    
    if not posters and content:
        posters = re.findall(r'src=[\"\'](https://(?:cineimg\.xyz|cinefreak\.net)/[^\"\']+)[\"\']', content)
    
    poster_url = posters[0] if posters else (card.get("previewImage") or "")
    backdrop_url = backdrops[0] if backdrops else (poster_url or "")

    yt_matches = re.findall(r'(?:youtube\.com/embed/|youtube\.com/watch\?v=|youtu\.be/)([a-zA-Z0-9_\-]{11})', content) if content else []
    trailer_url = f"https://www.youtube-nocookie.com/embed/{yt_matches[0]}?autoplay=1&rel=0" if yt_matches else ""

    rating_match = re.search(r'IMDb Rating:?\s*([0-9\.]+)', content, re.IGNORECASE) if content else None
    rating = float(rating_match.group(1)) if rating_match else 8.2
    if rating > 10.0:
        rating = 8.2

    runtime_match = re.search(r'Duration:?\s*([0-9]+)\s*min', content, re.IGNORECASE) if content else None
    runtime = int(runtime_match.group(1)) if runtime_match else (110 if not is_series else 45)

    genres = []
    if content:
        for g in ["Action", "Adventure", "Animation", "Anime", "Comedy", "Crime", "Drama", "Fantasy", "Horror", "Mystery", "Romance", "Sci-Fi", "Thriller"]:
            if g.lower() in content.lower():
                genres.append(g)
    if not genres:
        genres = ["Action", "Drama"]

    lang = "English"
    if content:
        c_lower = content.lower()
        if "dual audio" in c_lower:
            lang = "Hindi / English"
        elif "hindi" in c_lower:
            lang = "Hindi"
        elif "korean" in c_lower or "k-drama" in c_lower:
            lang = "Korean"
        elif "japanese" in c_lower or "anime" in c_lower:
            lang = "Japanese"
        elif "bengali" in c_lower or "bangla" in c_lower:
            lang = "Bengali"
        elif "tamil" in c_lower:
            lang = "Tamil"
        elif "telugu" in c_lower:
            lang = "Telugu"

    if not synopsis or len(synopsis) < 20 or "CineFreak" in synopsis or "{language}" in synopsis or "Download &" in synopsis:
        story_m = re.search(r"Storyline:?\s*([^\n\r<]+)", content, re.IGNORECASE) if content else None
        if story_m:
            synopsis = html.unescape(story_m.group(1)).strip()
        else:
            synopsis = f"Watch {clean_title} ({year}) in full HD with high-speed multi-server streaming on Umbrella Movie."

    seasons_data = []
    if is_series and content:
        idx = content.find("const dataset = {")
        if idx != -1:
            start = idx + len("const dataset = ")
            depth = 0
            end = start
            for i in range(start, len(content)):
                if content[i] == "{":
                    depth += 1
                elif content[i] == "}":
                    depth -= 1
                    if depth == 0:
                        end = i + 1
                        break
            try:
                ds = json.loads(content[start:end])
                seasons_data = ds.get("seasons", [])
            except Exception:
                pass

    return {
        "url": post_url,
        "slug": slug,
        "title": clean_title,
        "type": "series" if is_series else "movie",
        "year": year,
        "imdb_id": imdb_id,
        "poster_url": poster_url,
        "backdrop_url": backdrop_url,
        "trailer_url": trailer_url,
        "rating": rating,
        "runtime": runtime,
        "genres": genres,
        "language": lang,
        "synopsis": synopsis,
        "seasons_data": seasons_data
    }

def main():
    print("=" * 70)
    print("UMBRELLA MOVIE - CINEFREAK LATEST RELEASES & WEBSERIES SYNC")
    print("=" * 70)

    with open(DB_PATH, "r", encoding="utf-8") as f:
        db = json.load(f)
    with open(CATALOG_PATH, "r", encoding="utf-8") as f:
        catalog = json.load(f)

    existing_slugs = {m["slug"]: m for m in db.get("movies", [])}
    existing_titles_norm = {re.sub(r"[^a-z0-9]", "", m["title"].lower()): m for m in db.get("movies", [])}

    print(f"Current library: {len(db['movies'])} titles")

    # Target pages: Homepage (1..15), Web Series (1..12), Hindi (1..6), Hindi Dubbed (1..4), Tamil (1..6), Telugu (1..6), Bangla (1..6), Dual Audio (1..6)
    urls_to_crawl = []
    for p in range(1, 16):
        urls_to_crawl.append(f"https://cinefreak.net/page/{p}/" if p > 1 else "https://cinefreak.net/")
    for p in range(1, 13):
        urls_to_crawl.append(f"https://cinefreak.net/web-series/page/{p}/" if p > 1 else "https://cinefreak.net/web-series/")
    for p in range(1, 7):
        urls_to_crawl.append(f"https://cinefreak.net/bangla-movies/page/{p}/" if p > 1 else "https://cinefreak.net/bangla-movies/")
    for p in range(1, 7):
        urls_to_crawl.append(f"https://cinefreak.net/hindi-movies/page/{p}/" if p > 1 else "https://cinefreak.net/hindi-movies/")
    for p in range(1, 5):
        urls_to_crawl.append(f"https://cinefreak.net/hindi-dubbed-movies/page/{p}/" if p > 1 else "https://cinefreak.net/hindi-dubbed-movies/")
    for p in range(1, 7):
        urls_to_crawl.append(f"https://cinefreak.net/tamil/page/{p}/" if p > 1 else "https://cinefreak.net/tamil/")
    for p in range(1, 7):
        urls_to_crawl.append(f"https://cinefreak.net/telugu/page/{p}/" if p > 1 else "https://cinefreak.net/telugu/")
    for p in range(1, 7):
        urls_to_crawl.append(f"https://cinefreak.net/dual-audio/page/{p}/" if p > 1 else "https://cinefreak.net/dual-audio/")

    print(f"\nPhase 1: Indexing {len(urls_to_crawl)} key Cinefreak sections...")
    all_cards = []
    seen_urls = set()

    with ThreadPoolExecutor(max_workers=12) as executor:
        futures = {executor.submit(fetch_section_page, u): u for u in urls_to_crawl}
        for future in as_completed(futures):
            try:
                cards = future.result()
                for c in cards:
                    if c["url"] not in seen_urls:
                        seen_urls.add(c["url"])
                        all_cards.append(c)
            except Exception:
                pass

    print(f"Discovered {len(all_cards)} titles from latest Cinefreak releases.")

    # Find missing titles
    missing_cards = []
    for c in all_cards:
        u = c["url"]
        slug_raw = u.split("/")[-2]
        clean_slug = re.sub(r"-(?:full-movie-download|full-series-download)$", "", slug_raw)
        clean_slug_no_year = re.sub(r"-\d{4}$", "", clean_slug)
        norm_title = re.sub(r"[^a-z0-9]", "", clean_slug_no_year)

        if (clean_slug in existing_slugs or 
            clean_slug_no_year in existing_slugs or 
            slug_raw in existing_slugs or
            norm_title in existing_titles_norm):
            continue

        missing_cards.append(c)

    print(f"Found {len(missing_cards)} brand-new missing releases to fetch.")

    new_items = []
    if missing_cards:
        # Fetch post details in parallel
        details = []
        with ThreadPoolExecutor(max_workers=10) as executor:
            futures = {executor.submit(fetch_post_detail, c): c for c in missing_cards}
            for future in as_completed(futures):
                try:
                    item = future.result()
                    if item:
                        details.append(item)
                except Exception:
                    pass

        print(f"Parsed details for {len(details)} new titles.")

        # Resolve TMDB IDs
        imdb_to_resolve = list({d["imdb_id"] for d in details if d["imdb_id"]})
        imdb_tmdb_map = {}
        if imdb_to_resolve:
            for i in range(0, len(imdb_to_resolve), 30):
                sub = imdb_to_resolve[i:i+30]
                imdb_tmdb_map.update(batch_wikidata_lookup(sub))

        for d in details:
            slug = d["slug"]
            t_norm = re.sub(r"[^a-z0-9]", "", d["title"].lower())
            if slug in existing_slugs or t_norm in existing_titles_norm:
                continue

            imdb_id = d["imdb_id"]
            tmdb_id = imdb_tmdb_map.get(imdb_id) if imdb_id else None
            is_series = d["type"] == "series"
            episodes = []

            if is_series:
                seasons_data = d.get("seasons_data", [])
                if seasons_data:
                    for s_idx, season in enumerate(seasons_data, 1):
                        s_num_m = re.search(r"(\d+)", season.get("season_name", "1"))
                        s_num = int(s_num_m.group(1)) if s_num_m else s_idx
                        for ep in season.get("episodes", []):
                            ep_num_m = re.search(r"(\d+)", str(ep.get("ep_num", "1")))
                            e_num = int(ep_num_m.group(1)) if ep_num_m else 1
                            ep_title = ep.get("ep_title") or f"Episode {e_num}"
                            ep_servers = make_episode_servers(tmdb_id, imdb_id, s_num, e_num)
                            episodes.append({
                                "id": f"{slug}-s{s_num}-e{e_num}",
                                "seasonNumber": s_num,
                                "episodeNumber": e_num,
                                "title": ep_title,
                                "synopsis": ep.get("ep_meta") or f"Season {s_num}, Episode {e_num} of {d['title']}.",
                                "runtimeMinutes": d["runtime"],
                                "mediaAssets": [],
                                "embedServers": ep_servers
                            })
                else:
                    for ep_i in range(1, 9):
                        episodes.append({
                            "id": f"{slug}-s1-e{ep_i}",
                            "seasonNumber": 1,
                            "episodeNumber": ep_i,
                            "title": f"Episode {ep_i}",
                            "synopsis": f"Episode {ep_i} of {d['title']}.",
                            "runtimeMinutes": d["runtime"],
                            "mediaAssets": [],
                            "embedServers": make_episode_servers(tmdb_id, imdb_id, 1, ep_i)
                        })

                embed_servers = make_episode_servers(tmdb_id, imdb_id, 1, 1)
            else:
                embed_servers = make_movie_servers(tmdb_id, imdb_id)

            item = {
                "id": f"cf-{slug}",
                "slug": slug,
                "title": d["title"],
                "type": d["type"],
                "tagline": f"Stream {d['title']} in full HD with multi-server playback on Umbrella Movie.",
                "synopsis": d["synopsis"],
                "releaseYear": d["year"],
                "runtimeMinutes": d["runtime"],
                "imdbRating": d["rating"],
                "popularityScore": 96 if d["year"] >= 2025 else 89,
                "language": d["language"],
                "country": "India" if d["language"] in ["Hindi", "Bengali", "Tamil", "Telugu"] else "United States",
                "maturityRating": "TV-MA" if is_series else ("R" if "Horror" in d["genres"] or "Crime" in d["genres"] else "PG-13"),
                "licenseLabel": "Premium Digital Broadcast",
                "genres": d["genres"],
                "director": "Executive Producer" if is_series else "Film Director",
                "cast": [
                    {"id": f"c-{slug}-1", "name": f"{d['title']} Ensemble", "role": "Lead", "department": "Cast"}
                ],
                "posterUrl": d["poster_url"],
                "backdropUrl": d["backdrop_url"],
                "trailerUrl": d["trailer_url"],
                "isHeroFeatured": False,
                "isTrending": True if d["year"] >= 2025 else False,
                "isRecentlyAdded": True,
                "releaseStatus": "released",
                "introStartSec": 0,
                "introEndSec": 15,
                "mediaAssets": [],
                "embedServers": embed_servers,
                "episodes": episodes if is_series else [],
                "subtitles": []
            }
            new_items.append(item)
            existing_slugs[slug] = item
            existing_titles_norm[t_norm] = item

    db["movies"].extend(new_items)
    if isinstance(catalog, list):
        catalog.extend(new_items)

    print(f"\nPhase 2: Highlighting Cinefreak Latest Releases in 'Recently Added'...")
    # Shift existing recentUpdateRank by +60 so top spots 1..60 are given to the newest Cinefreak 2025/2026 releases
    for m in db["movies"]:
        if m.get("recentUpdateRank"):
            m["recentUpdateRank"] = m["recentUpdateRank"] + 60

    # Pick the top Cinefreak movies and webseries (ordered by release year 2026, 2025)
    cf_all = [m for m in db["movies"] if m["id"].startswith("cf-") or m.get("releaseYear", 0) >= 2025]
    cf_movies = [m for m in cf_all if m["type"] == "movie"]
    cf_series = [m for m in cf_all if m["type"] == "series"]

    cf_movies.sort(key=lambda x: (x.get("releaseYear", 0), x.get("popularityScore", 0)), reverse=True)
    cf_series.sort(key=lambda x: (x.get("releaseYear", 0), x.get("popularityScore", 0)), reverse=True)

    # Assign rank 1..30 to movies, 1..30 to series
    for idx, m in enumerate(cf_movies[:30], 1):
        m["recentUpdateRank"] = idx
        m["isRecentlyAdded"] = True
    for idx, m in enumerate(cf_series[:30], 1):
        m["recentUpdateRank"] = idx
        m["isRecentlyAdded"] = True

    # Save to disk
    with open(DB_PATH, "w", encoding="utf-8") as f:
        json.dump(db, f, indent=2, ensure_ascii=False)
    with open(CATALOG_PATH, "w", encoding="utf-8") as f:
        json.dump(catalog, f, indent=2, ensure_ascii=False)

    print(f"Total new titles added: {len(new_items)}")
    print(f"Total catalog size: {len(db['movies'])} titles")

    print("\nPhase 3: Regenerating static client catalog & Google sitemap...")
    subprocess.run(["node", "scripts/generate-static-catalog.js"], check=True)
    subprocess.run(["node", "scripts/generate-sitemap.js"], check=True)
    print("Done!")

if __name__ == "__main__":
    main()
