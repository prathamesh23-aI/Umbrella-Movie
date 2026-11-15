#!/usr/bin/env python3
import json
import os
import re
import subprocess
import time
import html
from concurrent.futures import ThreadPoolExecutor, as_completed

BASE_URL = "https://m1.multimovies.courses"
DATA_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data")
DB_PATH = os.path.join(DATA_DIR, "umbrella-db.json")
CATALOG_PATH = os.path.join(DATA_DIR, "global-catalog-2025-2027.json")

HEADERS_USER_AGENT = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"

def fetch_html_curl(url):
    cmd = [
        "curl", "-s", "-L",
        "-A", HEADERS_USER_AGENT,
        url
    ]
    try:
        res = subprocess.run(cmd, capture_output=True, text=True, timeout=12)
        if res.returncode == 0:
            return res.stdout
    except Exception:
        pass
    return ""

def make_episode_servers(tmdb_id, season, episode, gd_key="e11a7debaaa4f5d25b671706ffe4d2acb56efbd4"):
    if not tmdb_id:
        return []
    return [
        {"name": "Cineverse HD", "url": f"https://rozgarlelo.modiplay.xyz/embed/tmdb/tv?id={tmdb_id}&s={season}&e={episode}"},
        {"name": "GD mirror HD", "url": f"https://streams.iqsmartgames.com/embed/tv/{tmdb_id}/{season}/{episode}?key={gd_key}"},
        {"name": "Nexus HD", "url": f"https://www.moviesnexus.fun/tv/{tmdb_id}/{season}/{episode}"},
        {"name": "Vidrift HD", "url": f"https://embed.vidrift.net/embed/tv/{tmdb_id}/{season}/{episode}"},
        {"name": "VIDOUT HD", "url": f"https://vidout.pages.dev/tv/{tmdb_id}/s{season}/e{episode}"},
        {"name": "Filmu HD", "url": f"https://embed.filmu.in/tv/{tmdb_id}/{season}/{episode}"},
        {"name": "Vidbolt HD", "url": f"https://vidbolt.xyz/tv/{tmdb_id}/{season}/{episode}"}
    ]

def parse_series_detail(path):
    url = f"{BASE_URL}{path}"
    content = fetch_html_curl(url)
    if not content:
        return None

    h1 = re.search(r"<h1[^>]*>(.*?)<\/h1>", content)
    if not h1:
        return None
    title = html.unescape(h1.group(1).strip())
    if not title:
        return None

    # TMDB ID and GD key from watchConfig
    tmdb_id = None
    gd_key = "e11a7debaaa4f5d25b671706ffe4d2acb56efbd4"
    top_embed_servers = []

    cfg_match = re.search(r"const watchConfig\s*=\s*(\{.*?\});", content)
    if cfg_match:
        try:
            cfg = json.loads(cfg_match.group(1))
            for s in cfg.get("initialServers", []):
                u = s.get("url", "")
                name = f"{s.get('name', 'Server')} {s.get('quality', 'HD')}".strip()
                if u:
                    top_embed_servers.append({"name": name, "url": u})
                id_m = re.search(r"id=(\d+)", u)
                if id_m:
                    tmdb_id = id_m.group(1)
                key_m = re.search(r"key=([a-f0-9]+)", u)
                if key_m:
                    gd_key = key_m.group(1)
        except Exception:
            pass

    og_img = re.search(r'<meta property="og:image" content="([^"]+)"', content)
    backdrop = og_img.group(1) if og_img else ""

    poster = backdrop
    posters = re.findall(r'src=[\"\'](https://image\.tmdb\.org/t/p/(?:w780|w500|original)/[^\"\']+)[\"\']', content)
    if posters:
        poster = posters[0]

    desc = re.search(r'<meta name="description" content="([^"]+)"', content)
    synopsis = html.unescape(desc.group(1).strip()) if desc else ""
    synopsis = re.sub(r"^[\r\n\s]+", "", synopsis)

    badges = re.findall(r'class=[\"\'][^\"\']*(?:badge|genre|meta|tag|pill|info)[^\"\']*[\"\'][^>]*>(.*?)<\/', content, re.IGNORECASE)
    genres = ["Drama", "Action"]
    year = 2024
    runtime = 45

    for b in badges:
        b_clean = html.unescape(b).strip()
        if "•" in b_clean or any(g in b_clean for g in ["Action", "Drama", "Comedy", "Thriller", "Sci-Fi", "Romance", "Horror", "Adventure", "Crime", "Animation", "Mystery", "Fantasy", "Biography", "History"]):
            genres = [g.strip() for g in b_clean.replace("•", ",").split(",") if g.strip()]
        elif re.match(r"^(19|20)\d{2}$", b_clean):
            year = int(b_clean)
        elif re.search(r"(\d+)\s*h(?:our)?\s*(\d+)?\s*m", b_clean):
            m = re.search(r"(\d+)\s*h(?:our)?\s*(\d+)?\s*m", b_clean)
            h = int(m.group(1))
            mins = int(m.group(2)) if m.group(2) else 0
            runtime = h * 60 + mins
        elif re.search(r"^(\d+)\s*m$", b_clean):
            runtime = int(re.search(r"^(\d+)\s*m$", b_clean).group(1))

    cast_names = re.findall(r'<div class="cinejoy-cast-name">([^<]+)<\/div>', content)
    cast_roles = re.findall(r'<div class="cinejoy-cast-role">([^<]+)<\/div>', content)
    cast_list = []
    for i, name in enumerate(cast_names[:6]):
        role = cast_roles[i] if i < len(cast_roles) else "Cast"
        cast_list.append({
            "id": f"c-{i}",
            "name": html.unescape(name.strip()),
            "role": html.unescape(role.strip()),
            "department": "Cast"
        })

    slug_raw = path.split("/")[-1]
    base_slug = re.sub(r"-\d+$", "", slug_raw)
    slug = re.sub(r"[^a-z0-9\-]", "", base_slug.lower())

    # Parse all episode cards
    episodes = []
    chunks = content.split('class="cinejoy-ep-card')[1:]

    for i, chunk in enumerate(chunks, 1):
        s_m = re.search(r'data-season=[\"\'](\d+)[\"\']', chunk)
        e_m = re.search(r'data-episode=[\"\'](\d+)[\"\']', chunk)
        name_m = re.search(r'class=[\"\']cinejoy-ep-name[\"\'][^>]*title=[\"\']([^\"\']*)[\"\']', chunk)
        if not name_m:
            name_m = re.search(r'class=[\"\']cinejoy-ep-name[\"\'][^>]*>(.*?)<\/a>', chunk, re.DOTALL)
        desc_m = re.search(r'<p class=[\"\']cinejoy-ep-desc[\"\']>(.*?)<\/p>', chunk, re.DOTALL)
        time_m = re.search(r'cinejoy-ep-badge-time\">(\d+)\s*m', chunk)
        thumb_m = re.search(r'src=[\"\'](https://image\.tmdb\.org/t/p/[^\"\']+)[\"\']', chunk)

        season = int(s_m.group(1)) if s_m else 1
        ep = int(e_m.group(1)) if e_m else i
        ep_title = html.unescape(name_m.group(1).strip()) if name_m else f"Episode {ep}"
        ep_synopsis = html.unescape(desc_m.group(1).strip()) if desc_m else f"Episode {ep} of {title}."
        ep_runtime = int(time_m.group(1)) if time_m else runtime
        ep_thumb = thumb_m.group(1) if thumb_m else (poster or backdrop)

        ep_servers = make_episode_servers(tmdb_id, season, ep, gd_key) if tmdb_id else top_embed_servers

        episodes.append({
            "id": f"mov-{slug}-s{season}-e{ep}",
            "seriesId": f"mov-{slug}",
            "seasonNumber": season,
            "episodeNumber": ep,
            "title": ep_title,
            "synopsis": ep_synopsis,
            "runtimeMinutes": ep_runtime,
            "thumbnailUrl": ep_thumb,
            "introStartSec": 0,
            "introEndSec": 15,
            "mediaAssets": [],
            "embedServers": ep_servers,
            "subtitles": []
        })

    # If series didn't have cards but has episodes count from text, generate default episodes
    if not episodes and tmdb_id:
        episodes.append({
            "id": f"mov-{slug}-s1-e1",
            "seriesId": f"mov-{slug}",
            "seasonNumber": 1,
            "episodeNumber": 1,
            "title": f"Episode 1",
            "synopsis": f"Premiere episode of {title}.",
            "runtimeMinutes": runtime,
            "thumbnailUrl": poster or backdrop,
            "introStartSec": 0,
            "introEndSec": 15,
            "mediaAssets": [],
            "embedServers": make_episode_servers(tmdb_id, 1, 1, gd_key),
            "subtitles": []
        })

    if not top_embed_servers and episodes and episodes[0].get("embedServers"):
        top_embed_servers = episodes[0]["embedServers"]

    return {
        "id": f"mov-{slug}",
        "slug": slug,
        "title": title,
        "type": "series",
        "tagline": f"Stream {title} all episodes in HD on Umbrella Movie.",
        "synopsis": synopsis,
        "releaseYear": year,
        "runtimeMinutes": runtime,
        "imdbRating": 7.6,
        "popularityScore": 89,
        "language": "Hindi" if any(w in title.lower() for w in ["hostel", "haadsa", "diwali", "patel", "panga", "pedro"]) else "English",
        "country": "India" if any(w in title.lower() for w in ["hostel", "haadsa", "diwali", "patel", "panga", "pedro"]) else "United States",
        "maturityRating": "TV-14",
        "licenseLabel": "2024-2026 Trending Web Series",
        "genres": genres,
        "director": cast_list[0]["name"] if cast_list else "Showrunner",
        "cast": cast_list,
        "posterUrl": poster,
        "backdropUrl": backdrop,
        "trailerUrl": "",
        "isHeroFeatured": False,
        "isTrending": True,
        "isRecentlyAdded": True,
        "releaseStatus": "released",
        "introStartSec": 0,
        "introEndSec": 15,
        "mediaAssets": [],
        "embedServers": top_embed_servers,
        "subtitles": [],
        "episodes": episodes
    }

def parse_movie_detail(path):
    url = f"{BASE_URL}{path}"
    content = fetch_html_curl(url)
    if not content:
        return None

    h1 = re.search(r"<h1[^>]*>(.*?)<\/h1>", content)
    if not h1:
        return None
    title = html.unescape(h1.group(1).strip())
    if not title:
        return None

    cfg_match = re.search(r"const watchConfig\s*=\s*(\{.*?\});", content)
    embed_servers = []
    if cfg_match:
        try:
            cfg = json.loads(cfg_match.group(1))
            for s in cfg.get("initialServers", []):
                name = f"{s.get('name', 'Server')} {s.get('quality', 'HD')}".strip()
                server_url = s.get("url", "")
                if server_url:
                    embed_servers.append({"name": name, "url": server_url})
        except Exception:
            pass

    if not embed_servers:
        return None

    og_img = re.search(r'<meta property="og:image" content="([^"]+)"', content)
    backdrop = og_img.group(1) if og_img else ""

    poster = backdrop
    posters = re.findall(r'src=[\"\'](https://image\.tmdb\.org/t/p/(?:w780|w500|original)/[^\"\']+)[\"\']', content)
    if posters:
        poster = posters[0]

    desc = re.search(r'<meta name="description" content="([^"]+)"', content)
    synopsis = html.unescape(desc.group(1).strip()) if desc else ""
    synopsis = re.sub(r"^[\r\n\s]+", "", synopsis)

    badges = re.findall(r'class=[\"\'][^\"\']*(?:badge|genre|meta|tag|pill|info)[^\"\']*[\"\'][^>]*>(.*?)<\/', content, re.IGNORECASE)
    genres = ["Action", "Drama"]
    year = 2024
    runtime = 120

    for b in badges:
        b_clean = html.unescape(b).strip()
        if "•" in b_clean or any(g in b_clean for g in ["Action", "Drama", "Comedy", "Thriller", "Sci-Fi", "Romance", "Horror", "Adventure", "Crime", "Animation", "Mystery", "Fantasy"]):
            genres = [g.strip() for g in b_clean.replace("•", ",").split(",") if g.strip()]
        elif re.match(r"^(19|20)\d{2}$", b_clean):
            year = int(b_clean)
        elif re.search(r"(\d+)\s*h(?:our)?\s*(\d+)?\s*m", b_clean):
            m = re.search(r"(\d+)\s*h(?:our)?\s*(\d+)?\s*m", b_clean)
            h = int(m.group(1))
            mins = int(m.group(2)) if m.group(2) else 0
            runtime = h * 60 + mins

    cast_names = re.findall(r'<div class="cinejoy-cast-name">([^<]+)<\/div>', content)
    cast_roles = re.findall(r'<div class="cinejoy-cast-role">([^<]+)<\/div>', content)
    cast_list = []
    for i, name in enumerate(cast_names[:6]):
        role = cast_roles[i] if i < len(cast_roles) else "Cast"
        cast_list.append({
            "id": f"c-{i}",
            "name": html.unescape(name.strip()),
            "role": html.unescape(role.strip()),
            "department": "Cast"
        })

    slug_raw = path.split("/")[-1]
    base_slug = re.sub(r"-\d+$", "", slug_raw)
    slug = re.sub(r"[^a-z0-9\-]", "", base_slug.lower())

    return {
        "id": f"mov-{slug}",
        "slug": slug,
        "title": title,
        "type": "movie",
        "tagline": f"Experience {title} in HD on Umbrella Movie.",
        "synopsis": synopsis,
        "releaseYear": year,
        "runtimeMinutes": runtime,
        "imdbRating": 7.4,
        "popularityScore": 86,
        "language": "Hindi" if any(w in title.lower() for w in ["p se pyaar", "ishqan", "lohardaga", "salma", "arjun", "mangapuram"]) else "English",
        "country": "India" if any(w in title.lower() for w in ["p se pyaar", "ishqan", "lohardaga", "salma", "arjun", "mangapuram"]) else "United States",
        "maturityRating": "PG-13",
        "licenseLabel": "2024-2026 Trending Release",
        "genres": genres,
        "director": cast_list[0]["name"] if cast_list else "Director",
        "cast": cast_list,
        "posterUrl": poster,
        "backdropUrl": backdrop,
        "trailerUrl": "",
        "isHeroFeatured": False,
        "isTrending": True,
        "isRecentlyAdded": True,
        "releaseStatus": "released",
        "introStartSec": 0,
        "introEndSec": 15,
        "mediaAssets": [],
        "embedServers": embed_servers,
        "subtitles": []
    }

def main():
    with open(DB_PATH, "r", encoding="utf-8") as f:
        db = json.load(f)

    with open(CATALOG_PATH, "r", encoding="utf-8") as f:
        catalog = json.load(f)

    existing_slugs = {m["slug"] for m in db.get("movies", [])}
    existing_titles_norm = {re.sub(r"[^a-z0-9]", "", m["title"].lower()): m for m in db.get("movies", [])}

    print("Fetching trending links from https://m1.multimovies.courses/trending and series hubs...")
    trending_urls = [
        f"{BASE_URL}/trending",
        f"{BASE_URL}/series",
        f"{BASE_URL}/catalog?type=series&sort=trending",
        f"{BASE_URL}/catalog?type=series&sort=latest&page=1",
        f"{BASE_URL}/catalog?type=series&sort=latest&page=2"
    ]

    series_paths = set()
    movie_paths = set()

    for u in trending_urls:
        html_page = fetch_html_curl(u)
        if html_page:
            for s in re.findall(r'href=[\"\'](/series/[a-zA-Z0-9\-]+)[\"\']', html_page):
                series_paths.add(s)
            for m in re.findall(r'href=[\"\'](/movie/[a-zA-Z0-9\-]+)[\"\']', html_page):
                movie_paths.add(m)

    print(f"Collected {len(series_paths)} unique series and {len(movie_paths)} unique trending movies.")

    new_items_to_add = []
    existing_series_updated = 0
    existing_movies_updated = 0

    # 1. Process all series with full episode parsing
    print("\nProcessing and extracting episodes for all series...")
    with ThreadPoolExecutor(max_workers=6) as executor:
        future_to_path = {executor.submit(parse_series_detail, p): p for p in series_paths}
        for future in as_completed(future_to_path):
            series_item = future.result()
            if not series_item:
                continue

            title_norm = re.sub(r"[^a-z0-9]", "", series_item["title"].lower())
            slug = series_item["slug"]

            existing_item = None
            if slug in existing_slugs:
                existing_item = next((m for m in db["movies"] if m["slug"] == slug), None)
            elif title_norm in existing_titles_norm:
                existing_item = existing_titles_norm[title_norm]

            if existing_item:
                # Update episodes and servers on existing series
                ep_count = len(series_item.get("episodes", []))
                existing_item["episodes"] = series_item["episodes"]
                existing_item["type"] = "series"
                existing_item["releaseStatus"] = "released"
                if series_item.get("embedServers") and not existing_item.get("embedServers"):
                    existing_item["embedServers"] = series_item["embedServers"]
                existing_series_updated += 1
                print(f"UPDATED EPISODES on existing series: {existing_item['title']} ({ep_count} episodes)")
            else:
                new_items_to_add.append(series_item)
                existing_slugs.add(slug)
                existing_titles_norm[title_norm] = series_item
                print(f"NEW WEBSERIES ADDED: {series_item['title']} ({len(series_item.get('episodes', []))} episodes, {len(series_item.get('embedServers', []))} servers)")

    # 2. Process all movies
    print("\nProcessing trending movies...")
    with ThreadPoolExecutor(max_workers=6) as executor:
        future_to_path = {executor.submit(parse_movie_detail, p): p for p in movie_paths}
        for future in as_completed(future_to_path):
            movie_item = future.result()
            if not movie_item:
                continue

            title_norm = re.sub(r"[^a-z0-9]", "", movie_item["title"].lower())
            slug = movie_item["slug"]

            existing_item = None
            if slug in existing_slugs:
                existing_item = next((m for m in db["movies"] if m["slug"] == slug), None)
            elif title_norm in existing_titles_norm:
                existing_item = existing_titles_norm[title_norm]

            if existing_item:
                if (not existing_item.get("embedServers") or len(existing_item["embedServers"]) == 0) and movie_item.get("embedServers"):
                    existing_item["embedServers"] = movie_item["embedServers"]
                    existing_item["releaseStatus"] = "released"
                    existing_movies_updated += 1
                    print(f"UPDATED SERVERS on existing movie: {existing_item['title']} ({len(movie_item['embedServers'])} servers)")
            else:
                new_items_to_add.append(movie_item)
                existing_slugs.add(slug)
                existing_titles_norm[title_norm] = movie_item
                print(f"NEW TRENDING MOVIE ADDED: {movie_item['title']} ({movie_item['releaseYear']}, {len(movie_item['embedServers'])} servers)")

    print(f"\nSummary of Trending Web Series & Movies Sync:")
    print(f"  - New titles added to Umbrella Movie: {len(new_items_to_add)}")
    print(f"  - Existing series updated with full episode list: {existing_series_updated}")
    print(f"  - Existing movies updated with servers: {existing_movies_updated}")

    if new_items_to_add:
        db["movies"].extend(new_items_to_add)
        catalog.extend(new_items_to_add)

    with open(DB_PATH, "w", encoding="utf-8") as f:
        json.dump(db, f, indent=2)

    with open(CATALOG_PATH, "w", encoding="utf-8") as f:
        json.dump(catalog, f, indent=2)

    print(f"Successfully saved all updates to umbrella-db.json and global-catalog-2025-2027.json!")

if __name__ == "__main__":
    main()
