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

def parse_anime_detail(path):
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

    # Check watchConfig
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
    genres = ["Anime", "Animation", "Action"]
    year = 2024
    runtime = 100

    for b in badges:
        b_clean = html.unescape(b).strip()
        if "•" in b_clean or any(g in b_clean for g in ["Action", "Drama", "Comedy", "Thriller", "Sci-Fi", "Romance", "Horror", "Adventure", "Crime", "Animation", "Fantasy", "Mystery"]):
            parsed_genres = [g.strip() for g in b_clean.replace("•", ",").split(",") if g.strip()]
            for pg in parsed_genres:
                if pg not in genres:
                    genres.append(pg)
        elif re.match(r"^(19|20)\d{2}$", b_clean):
            year = int(b_clean)
        elif re.search(r"(\d+)\s*h(?:our)?\s*(\d+)?\s*m", b_clean):
            m = re.search(r"(\d+)\s*h(?:our)?\s*(\d+)?\s*m", b_clean)
            h = int(m.group(1))
            mins = int(m.group(2)) if m.group(2) else 0
            runtime = h * 60 + mins
        elif re.search(r"^(\d+)\s*m$", b_clean):
            runtime = int(re.search(r"^(\d+)\s*m$", b_clean).group(1))

    if "Anime" not in genres:
        genres.insert(0, "Anime")
    if "Animation" not in genres:
        genres.insert(1, "Animation")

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

    content_type = "series" if "/series/" in path else "movie"

    return {
        "id": f"mov-{slug}",
        "slug": slug,
        "title": title,
        "type": content_type,
        "tagline": f"Experience {title} in Japanese audio with HD streaming on Umbrella Movie.",
        "synopsis": synopsis,
        "releaseYear": year,
        "runtimeMinutes": runtime,
        "imdbRating": 8.0,
        "popularityScore": 91,
        "language": "Japanese",
        "country": "Japan",
        "maturityRating": "PG-13",
        "licenseLabel": "Anime Cinema Theatrical Pipeline",
        "genres": genres,
        "director": cast_list[0]["name"] if cast_list else "Anime Studio Director",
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

    print("Fetching all 7 pages for genre/anime-movies...")
    all_anime_links = []
    seen_links_set = set()

    for page in range(1, 10):
        url = f"{BASE_URL}/catalog?genre=anime-movies&sort=latest&page={page}"
        html_page = fetch_html_curl(url)
        if not html_page:
            break
        links = list(dict.fromkeys(re.findall(r'href=[\"\'](/(?:movie|series)/[a-zA-Z0-9\-]+)[\"\']', html_page)))
        if not links:
            print(f"Page {page} returned 0 links. End.")
            break
        new_on_page = 0
        for l in links:
            if l not in seen_links_set:
                seen_links_set.add(l)
                all_anime_links.append(l)
                new_on_page += 1
        print(f"Page {page}: {len(links)} links found ({new_on_page} new).")
        if new_on_page == 0:
            print(f"No new links on page {page}. Stopping pagination.")
            break

    print(f"\nTotal unique anime movie links collected: {len(all_anime_links)}")

    new_items_to_add = []
    already_existing_updated = 0

    print("Cross-checking and parsing anime movie metadata with embed servers...")
    with ThreadPoolExecutor(max_workers=8) as executor:
        future_to_path = {executor.submit(parse_anime_detail, p): p for p in all_anime_links}
        done_count = 0
        total = len(all_anime_links)
        for future in as_completed(future_to_path):
            done_count += 1
            item = future.result()
            if not item:
                continue

            title_norm = re.sub(r"[^a-z0-9]", "", item["title"].lower())
            slug = item["slug"]

            existing_movie = None
            if slug in existing_slugs:
                existing_movie = next((m for m in db["movies"] if m["slug"] == slug), None)
            elif title_norm in existing_titles_norm:
                existing_movie = existing_titles_norm[title_norm]

            if existing_movie:
                if (not existing_movie.get("embedServers") or len(existing_movie["embedServers"]) == 0) and item.get("embedServers"):
                    existing_movie["embedServers"] = item["embedServers"]
                    existing_movie["releaseStatus"] = "released"
                    if "Anime" not in existing_movie["genres"]:
                        existing_movie["genres"].insert(0, "Anime")
                    already_existing_updated += 1
                    print(f"[{done_count}/{total}] UPDATED SERVERS: {existing_movie['title']} ({len(item['embedServers'])} servers)")
            else:
                new_items_to_add.append(item)
                existing_slugs.add(slug)
                existing_titles_norm[title_norm] = item
                print(f"[{done_count}/{total}] NEW ANIME ADDED: {item['title']} ({item['releaseYear']}, {len(item['embedServers'])} servers)")

    print(f"\nSummary of Anime Movies Sync:")
    print(f"  - New anime titles added to Umbrella Movie: {len(new_items_to_add)}")
    print(f"  - Existing anime titles updated with servers: {already_existing_updated}")

    if new_items_to_add:
        db["movies"].extend(new_items_to_add)
        catalog.extend(new_items_to_add)

    if new_items_to_add or already_existing_updated > 0:
        with open(DB_PATH, "w", encoding="utf-8") as f:
            json.dump(db, f, indent=2)

        with open(CATALOG_PATH, "w", encoding="utf-8") as f:
            json.dump(catalog, f, indent=2)

        print(f"Successfully saved all updates to umbrella-db.json and global-catalog-2025-2027.json!")
    else:
        print("All anime titles are already in sync.")

if __name__ == "__main__":
    main()
