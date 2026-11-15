#!/usr/bin/env python3
"""
Imports additional anime franchises and popular anime series from multimovies:
- /catalog?genre=naruto-movies
- /catalog?genre=shinchan-movies
- /catalog?genre=doraemon
- /catalog?genre=anime-series&page=1..2
Extracts full metadata, poster/backdrop, and all 7 streaming embed servers per movie and episode.
"""
import json
import os
import re
import subprocess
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

def parse_item_detail(path):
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

    tmdb_id = None
    imdb_id = None
    gd_key = "e11a7debaaa4f5d25b671706ffe4d2acb56efbd4"
    embed_servers = []

    cfg_match = re.search(r"const watchConfig\s*=\s*(\{.*?\});", content)
    if cfg_match:
        try:
            cfg = json.loads(cfg_match.group(1))
            for s in cfg.get("initialServers", []):
                u = s.get("url", "")
                name = f"{s.get('name', 'Server')} {s.get('quality', 'HD')}".strip()
                if u:
                    embed_servers.append({"name": name, "url": u})
                id_m = re.search(r"(?:id=|(?:movie|tv)/)(\d+)", u)
                if id_m and not tmdb_id:
                    tmdb_id = id_m.group(1)
                imdb_m = re.search(r"(tt\d+)", u)
                if imdb_m and not imdb_id:
                    imdb_id = imdb_m.group(1)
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
    if not synopsis or len(synopsis) < 20:
        synopsis = f"Stream {title} in high definition with Japanese audio and multi-server streaming on Umbrella Movie."

    year_match = re.search(r"\((\d{4})\)", title)
    year = int(year_match.group(1)) if year_match else 2024
    clean_title = re.sub(r"\s*\(\d{4}\)$", "", title).strip()

    runtime_match = re.search(r"(\d+)\s*min", content)
    runtime = int(runtime_match.group(1)) if runtime_match else 105

    genres = ["Anime", "Animation"]
    for g in ["Action", "Adventure", "Fantasy", "Comedy", "Sci-Fi", "Drama", "Thriller"]:
        if g.lower() in content.lower():
            genres.append(g)

    cast_names = re.findall(r'<div class="cinejoy-cast-name">([^<]+)<\/div>', content)
    cast_roles = re.findall(r'<div class="cinejoy-cast-role">([^<]+)<\/div>', content)
    cast_list = []
    for i, name in enumerate(cast_names[:6]):
        role = cast_roles[i] if i < len(cast_roles) else "Voice Cast"
        cast_list.append({
            "id": f"c-{i}",
            "name": html.unescape(name.strip()),
            "role": html.unescape(role.strip()),
            "department": "Cast"
        })

    slug_raw = path.split("/")[-1]
    base_slug = re.sub(r"-\d+$", "", slug_raw)
    slug = re.sub(r"[^a-z0-9\-]", "", base_slug.lower())

    is_series = "/series/" in path
    episodes = []

    if is_series:
        ep_matches = re.findall(r'data-season=[\"\'](\d+)[\"\'][^>]*data-episode=[\"\'](\d+)[\"\'][^>]*>(.*?)<\/li>', content, re.DOTALL)
        if not ep_matches:
            ep_matches = re.findall(r'data-episode=[\"\'](\d+)[\"\'][^>]*>(.*?)<\/li>', content, re.DOTALL)
            ep_matches = [("1", ep, text) for ep, text in ep_matches]

        seen_eps = set()
        for s_num, e_num, text in ep_matches:
            key = (int(s_num), int(e_num))
            if key in seen_eps:
                continue
            seen_eps.add(key)
            title_m = re.search(r'<div class="episode-title">([^<]+)<\/div>', text)
            ep_title = html.unescape(title_m.group(1).strip()) if title_m else f"Episode {e_num}"
            ep_servers = make_episode_servers(tmdb_id, int(s_num), int(e_num), gd_key)
            episodes.append({
                "id": f"ep-s{s_num}-e{e_num}",
                "seasonNumber": int(s_num),
                "episodeNumber": int(e_num),
                "title": ep_title,
                "synopsis": f"Season {s_num}, Episode {e_num} of {clean_title}.",
                "runtimeMinutes": 24,
                "mediaAssets": [],
                "embedServers": ep_servers
            })

        # Fallback if no episodes found in DOM
        if not episodes and tmdb_id:
            for ep_i in range(1, 13):
                episodes.append({
                    "id": f"ep-s1-e{ep_i}",
                    "seasonNumber": 1,
                    "episodeNumber": ep_i,
                    "title": f"Episode {ep_i}",
                    "synopsis": f"Episode {ep_i} of {clean_title}.",
                    "runtimeMinutes": 24,
                    "mediaAssets": [],
                    "embedServers": make_episode_servers(tmdb_id, 1, ep_i, gd_key)
                })

    return {
        "id": f"ani-{slug}",
        "slug": slug,
        "title": clean_title,
        "type": "series" if is_series else "movie",
        "tagline": f"Experience {clean_title} in Japanese audio with HD multi-server streaming on Umbrella Movie.",
        "synopsis": synopsis,
        "releaseYear": year,
        "runtimeMinutes": runtime if not is_series else 24,
        "imdbRating": 8.3,
        "popularityScore": 92,
        "language": "Japanese",
        "country": "Japan",
        "maturityRating": "PG-13",
        "licenseLabel": "Anime Theatrical Broadcast Pipeline",
        "genres": genres,
        "director": cast_list[0]["name"] if cast_list else "Anime Director",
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
        "episodes": episodes if is_series else [],
        "subtitles": []
    }

def main():
    with open(DB_PATH, "r", encoding="utf-8") as f:
        db = json.load(f)
    with open(CATALOG_PATH, "r", encoding="utf-8") as f:
        catalog = json.load(f)

    existing_slugs = {m["slug"] for m in db.get("movies", [])}
    existing_titles_norm = {re.sub(r"[^a-z0-9]", "", m["title"].lower()): m for m in db.get("movies", [])}

    candidate_links = []
    seen = set()

    sources = [
        ("naruto-movies", 1),
        ("shinchan-movies", 2),
        ("doraemon", 2),
        ("anime-series", 2),
    ]

    for genre, pages in sources:
        for p in range(1, pages + 1):
            url = f"{BASE_URL}/catalog?genre={genre}&sort=latest&page={p}"
            page_html = fetch_html_curl(url)
            if not page_html:
                continue
            links = list(dict.fromkeys(re.findall(r'href=[\"\'](/(?:movie|series)/[a-zA-Z0-9\-]+)[\"\']', page_html)))
            for l in links:
                if l not in seen:
                    seen.add(l)
                    candidate_links.append(l)

    print(f"Total candidate franchise/series anime links to process: {len(candidate_links)}")

    imported_items = []
    with ThreadPoolExecutor(max_workers=8) as executor:
        futures = {executor.submit(parse_item_detail, link): link for link in candidate_links}
        for future in as_completed(futures):
            try:
                res = future.result()
                if res and (res.get("embedServers") or res.get("episodes")):
                    imported_items.append(res)
            except Exception as e:
                pass

    print(f"Successfully scraped details for {len(imported_items)} anime items.")

    new_count = 0
    updated_count = 0

    for item in imported_items:
        slug = item["slug"]
        t_norm = re.sub(r"[^a-z0-9]", "", item["title"].lower())

        if t_norm in existing_titles_norm:
            existing = existing_titles_norm[t_norm]
            if not existing.get("embedServers") and item.get("embedServers"):
                existing["embedServers"] = item["embedServers"]
                existing["releaseStatus"] = "released"
                updated_count += 1
            if item.get("episodes") and not existing.get("episodes"):
                existing["episodes"] = item["episodes"]
                existing["type"] = "series"
                existing["releaseStatus"] = "released"
                updated_count += 1
            continue

        if slug in existing_slugs:
            continue

        existing_slugs.add(slug)
        existing_titles_norm[t_norm] = item
        db["movies"].append(item)
        if "allItems" in catalog:
            catalog["allItems"].append(item)
        if "popular" in catalog and len(catalog["popular"]) < 100:
            catalog["popular"].append(item)
        new_count += 1

    with open(DB_PATH, "w", encoding="utf-8") as f:
        json.dump(db, f, indent=2, ensure_ascii=False)
    with open(CATALOG_PATH, "w", encoding="utf-8") as f:
        json.dump(catalog, f, indent=2, ensure_ascii=False)

    print(f"Finished: {new_count} new anime titles added, {updated_count} existing titles updated with servers.")

if __name__ == "__main__":
    main()
