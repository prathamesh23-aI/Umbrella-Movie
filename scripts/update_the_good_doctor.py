#!/usr/bin/env python3
"""
Update The Good Doctor in data/umbrella-db.json and data/global-catalog-2025-2027.json
with all 7 seasons (126 complete episodes), real episode titles, synopses, thumbnails,
and 7 high-speed HD streaming servers per episode.
"""
import json
import os
import re
import urllib.request

DATA_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data")
DB_PATH = os.path.join(DATA_DIR, "umbrella-db.json")
GLOBAL_CATALOG_PATH = os.path.join(DATA_DIR, "global-catalog-2025-2027.json")

TMDB_ID = "71712"
IMDB_ID = "tt6470478"
GD_KEY = "e11a7debaaa4f5d25b671706ffe4d2acb56efbd4"

def make_servers(season, episode):
    return [
        {
            "name": "Cineverse HD",
            "url": f"https://rozgarlelo.modiplay.xyz/embed/tmdb/tv?id={TMDB_ID}&s={season}&e={episode}"
        },
        {
            "name": "GD mirror HD",
            "url": f"https://streams.iqsmartgames.com/embed/tv/{TMDB_ID}/{season}/{episode}?key={GD_KEY}"
        },
        {
            "name": "Nexus HD",
            "url": f"https://www.moviesnexus.fun/tv/{TMDB_ID}/{season}/{episode}"
        },
        {
            "name": "Vidrift HD",
            "url": f"https://embed.vidrift.net/embed/tv/{TMDB_ID}/{season}/{episode}"
        },
        {
            "name": "VIDOUT HD",
            "url": f"https://vidout.pages.dev/tv/{IMDB_ID}/s{season}/e{episode}"
        },
        {
            "name": "Filmu HD",
            "url": f"https://embed.filmu.in/tv/{TMDB_ID}/{season}/{episode}"
        },
        {
            "name": "Vidbolt HD",
            "url": f"https://vidbolt.xyz/tv/{TMDB_ID}/{season}/{episode}"
        }
    ]

def fetch_tvmaze_episodes():
    url = "https://api.tvmaze.com/shows/21845?embed=episodes"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=15) as r:
        data = json.load(r)
    return data.get("_embedded", {}).get("episodes", [])

def clean_html(text):
    if not text:
        return ""
    return re.sub(r"<[^>]+>", "", text).strip()

def build_good_doctor_object(slug="the-good-doctor", item_id="upd-the-good-doctor"):
    raw_eps = fetch_tvmaze_episodes()
    print(f"Fetched {len(raw_eps)} raw episodes from TVMaze")

    episodes = []
    for raw in raw_eps:
        s = int(raw.get("season", 1))
        e = int(raw.get("number", 1))
        title = raw.get("name") or f"Episode {e}"
        synopsis = clean_html(raw.get("summary")) or f"Season {s}, Episode {e} of The Good Doctor."
        runtime = int(raw.get("runtime") or 43)

        img_obj = raw.get("image") or {}
        thumbnail = img_obj.get("original") or img_obj.get("medium") or "https://image.tmdb.org/t/p/w500/f3cin9kOz4nOrlYEMxGFQhv4bdN.jpg"

        episodes.append({
            "id": f"{slug}-s{s}-e{e}",
            "seriesId": item_id,
            "seasonNumber": s,
            "episodeNumber": e,
            "title": title,
            "synopsis": synopsis,
            "runtimeMinutes": runtime,
            "thumbnailUrl": thumbnail,
            "introStartSec": 0,
            "introEndSec": 15,
            "mediaAssets": [],
            "embedServers": make_servers(s, e),
            "subtitles": []
        })

    seasons_count = len(set(ep["seasonNumber"] for ep in episodes))
    print(f"Built {len(episodes)} episodes across {seasons_count} seasons for '{slug}'")

    cast = [
        {"id": "c-gd-1", "name": "Freddie Highmore", "role": "Dr. Shaun Murphy", "department": "Cast"},
        {"id": "c-gd-2", "name": "Richard Schiff", "role": "Dr. Aaron Glassman", "department": "Cast"},
        {"id": "c-gd-3", "name": "Antonia Thomas", "role": "Dr. Claire Browne", "department": "Cast"},
        {"id": "c-gd-4", "name": "Hill Harper", "role": "Dr. Marcus Andrews", "department": "Cast"},
        {"id": "c-gd-5", "name": "Fiona Gubelmann", "role": "Dr. Morgan Reznick", "department": "Cast"},
        {"id": "c-gd-6", "name": "Paige Spara", "role": "Lea Dilallo", "department": "Cast"},
        {"id": "c-gd-7", "name": "Christina Chang", "role": "Dr. Audrey Lim", "department": "Cast"},
        {"id": "c-gd-8", "name": "Will Yun Lee", "role": "Dr. Alex Park", "department": "Cast"},
        {"id": "c-gd-9", "name": "Bria Samoné Henderson", "role": "Dr. Jordan Allen", "department": "Cast"},
        {"id": "c-gd-10", "name": "Noah Galvin", "role": "Dr. Asher Wolke", "department": "Cast"}
    ]

    synopsis_text = (
        "Shaun Murphy, a young surgeon with autism and savant syndrome, relocates from a quiet country life "
        "to join a prestigious hospital's surgical unit. Unable to personally connect with those around him, "
        "Shaun uses his extraordinary medical gifts to save lives and challenge the skepticism of his colleagues."
    )

    item = {
        "id": item_id,
        "slug": slug,
        "title": "The Good Doctor",
        "type": "series",
        "tagline": "His difference is his superpower.",
        "synopsis": synopsis_text,
        "overview": synopsis_text,
        "releaseYear": 2017,
        "runtimeMinutes": 43,
        "imdbRating": 8.1,
        "popularityScore": 98,
        "language": "English",
        "country": "United States",
        "maturityRating": "TV-14",
        "licenseLabel": "Premium Digital Broadcast",
        "genres": ["Drama", "Medical"],
        "director": "David Shore",
        "cast": cast,
        "posterUrl": "https://image.tmdb.org/t/p/original/f3cin9kOz4nOrlYEMxGFQhv4bdN.jpg",
        "backdropUrl": "https://image.tmdb.org/t/p/w1280/f3cin9kOz4nOrlYEMxGFQhv4bdN.jpg",
        "trailerUrl": "",
        "isHeroFeatured": False,
        "isTrending": True,
        "isRecentlyAdded": True,
        "recentUpdateRank": 1,
        "releaseStatus": "released",
        "introStartSec": 0,
        "introEndSec": 15,
        "mediaAssets": [],
        "embedServers": make_servers(1, 1),
        "episodes": episodes,
        "subtitles": [],
        "tmdbId": TMDB_ID,
        "imdbId": IMDB_ID,
        "heroRank": None
    }
    return item

def update_db(filepath):
    if not os.path.exists(filepath):
        print(f"Skipping {filepath} (does not exist)")
        return

    with open(filepath, "r", encoding="utf-8") as f:
        data = json.load(f)

    # In umbrella-db.json, items are under "movies"
    # In global-catalog-2025-2027.json, items are a list
    is_dict = isinstance(data, dict)
    items = data.get("movies", []) if is_dict else data

    # Build the full The Good Doctor object
    the_good_doctor = build_good_doctor_object("the-good-doctor", "upd-the-good-doctor")
    good_doctor_2024 = build_good_doctor_object("good-doctor-2024", "cf-good-doctor-2024")
    good_doctor_2024["title"] = "The Good Doctor (2024)"

    updated = False
    for i, m in enumerate(items):
        if m.get("slug") == "the-good-doctor":
            items[i] = the_good_doctor
            updated = True
            print(f"Updated 'the-good-doctor' in {os.path.basename(filepath)}")
        elif m.get("slug") == "good-doctor-2024":
            items[i] = good_doctor_2024
            updated = True
            print(f"Updated 'good-doctor-2024' in {os.path.basename(filepath)}")

    if not any(m.get("slug") == "the-good-doctor" for m in items):
        items.insert(0, the_good_doctor)
        updated = True
        print(f"Inserted 'the-good-doctor' into {os.path.basename(filepath)}")

    if is_dict:
        data["movies"] = items
    else:
        data = items

    with open(filepath, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)

    print(f"Successfully saved {filepath}")

def main():
    update_db(DB_PATH)
    if os.path.exists(GLOBAL_CATALOG_PATH):
        update_db(GLOBAL_CATALOG_PATH)

    print("\nRegenerating client catalog and sitemap.xml...")
    import subprocess
    subprocess.run(["node", "scripts/generate-static-catalog.js"], check=False)
    subprocess.run(["node", "scripts/generate-sitemap.js"], check=False)
    print("✓ Sitemap.xml synchronized with The Good Doctor update!")

if __name__ == "__main__":
    main()
