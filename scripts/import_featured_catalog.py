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

def parse_detail_page(path):
    url = f"{BASE_URL}{path}"
    content = fetch_html_curl(url)
    if not content:
        return None

    h1 = re.search(r"<h1[^>]*>(.*?)<\/h1>", content)
    if not h1:
        return None
    title = html.unescape(h1.group(1).strip())

    og_img = re.search(r'<meta property="og:image" content="([^"]+)"', content)
    backdrop = og_img.group(1) if og_img else ""

    poster = backdrop
    posters = re.findall(r'src=[\"\'](https://image\.tmdb\.org/t/p/(?:w780|w500|original)/[^\"\']+)[\"\']', content)
    if posters:
        poster = posters[0]

    desc = re.search(r'<meta name="description" content="([^"]+)"', content)
    synopsis = html.unescape(desc.group(1).strip()) if desc else ""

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

    # Cast members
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

    # Servers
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

    content_type = "series" if "/series/" in path else "movie"
    slug_raw = path.split("/")[-1]
    # Clean trailing numeric id
    base_slug = re.sub(r"-\d+$", "", slug_raw)
    slug = re.sub(r"[^a-z0-9\-]", "", base_slug.lower())

    return {
        "id": f"mov-{slug}",
        "slug": slug,
        "title": title,
        "type": content_type,
        "tagline": f"Experience {title} in HD on Umbrella Movie.",
        "synopsis": synopsis,
        "releaseYear": year,
        "runtimeMinutes": runtime,
        "imdbRating": 7.5,
        "popularityScore": 88,
        "language": "Hindi" if any(w in title.lower() for w in ["stree", "jawan", "pathaan", "adipurush", "satluj", "jaat"]) else "English",
        "country": "India" if any(w in title.lower() for w in ["stree", "jawan", "pathaan", "adipurush", "satluj", "jaat"]) else "United States",
        "maturityRating": "PG-13" if content_type == "movie" else "TV-14",
        "licenseLabel": "2024-2026 Featured Theatrical Pipeline",
        "genres": genres,
        "director": cast_list[0]["name"] if cast_list else "Featured Creator",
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

    print("Fetching all pages for featured catalog...")
    all_links = []
    seen_pages_hashes = set()

    for page in range(1, 10):
        url = f"{BASE_URL}/catalog?featured=1&sort=latest&page={page}"
        html_page = fetch_html_curl(url)
        if not html_page:
            break
        links = list(dict.fromkeys(re.findall(r'href=[\"\'](/(?:movie|series)/[a-zA-Z0-9\-]+)[\"\']', html_page)))
        page_sig = "".join(links[:5])
        if not links or page_sig in seen_pages_hashes:
            print(f"Page {page} has no new links or duplicates previous page. Stopping pagination.")
            break
        seen_pages_hashes.add(page_sig)
        print(f"Page {page}: {len(links)} item links found.")
        for l in links:
            if l not in all_links:
                all_links.append(l)

    print(f"\nTotal unique featured titles found across all pages: {len(all_links)}")

    new_items_to_add = []
    already_existing_updated = 0

    with ThreadPoolExecutor(max_workers=5) as executor:
        future_to_path = {executor.submit(parse_detail_page, p): p for p in all_links}
        for future in as_completed(future_to_path):
            p = future_to_path[future]
            item = future.result()
            if not item:
                continue

            # Check if exists in db
            title_norm = re.sub(r"[^a-z0-9]", "", item["title"].lower())
            slug = item["slug"]

            existing_movie = None
            if slug in existing_slugs:
                existing_movie = next((m for m in db["movies"] if m["slug"] == slug), None)
            elif title_norm in existing_titles_norm:
                existing_movie = existing_titles_norm[title_norm]

            if existing_movie:
                # Update embedServers if missing
                if not existing_movie.get("embedServers") and item.get("embedServers"):
                    existing_movie["embedServers"] = item["embedServers"]
                    existing_movie["releaseStatus"] = "released"
                    already_existing_updated += 1
                    print(f"UPDATED SERVERS for existing: {existing_movie['title']} ({len(item['embedServers'])} servers)")
            else:
                new_items_to_add.append(item)
                existing_slugs.add(slug)
                existing_titles_norm[title_norm] = item
                print(f"NEW TITLE TO ADD: {item['title']} ({item['type']}, {item['releaseYear']}, {len(item['embedServers'])} servers)")

    print(f"\nSummary:")
    print(f"  - New movies/series to add: {len(new_items_to_add)}")
    print(f"  - Existing movies updated with servers: {already_existing_updated}")

    if new_items_to_add:
        db["movies"].extend(new_items_to_add)
        catalog.extend(new_items_to_add)

        with open(DB_PATH, "w", encoding="utf-8") as f:
            json.dump(db, f, indent=2)

        with open(CATALOG_PATH, "w", encoding="utf-8") as f:
            json.dump(catalog, f, indent=2)

        print(f"Successfully added {len(new_items_to_add)} new titles to umbrella-db.json and global-catalog-2025-2027.json!")
    else:
        # Save updates if any existing were updated
        if already_existing_updated > 0:
            with open(DB_PATH, "w", encoding="utf-8") as f:
                json.dump(db, f, indent=2)
            with open(CATALOG_PATH, "w", encoding="utf-8") as f:
                json.dump(catalog, f, indent=2)

if __name__ == "__main__":
    main()
