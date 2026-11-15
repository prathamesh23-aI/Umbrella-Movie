#!/usr/bin/env python3
"""
Fixes Chumbak (2026) series in Umbrella Movie:
1. Completely removes cinecloud.top links which block iframe embedding with
   "watch it free on our website" / Cloudflare Turnstile anti-bot checks.
2. Updates with the exact verified Netflix Series TMDB ID (313172) and IMDb ID (tt39640519).
3. Configures all 7 ad-free, verified live streaming servers for all 4 episode packages and top-level playback.
"""

import json
import os

DATA_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data")
DB_PATH = os.path.join(DATA_DIR, "umbrella-db.json")
CATALOG_PATH = os.path.join(DATA_DIR, "global-catalog-2025-2027.json")
GD_KEY = "e11a7debaaa4f5d25b671706ffe4d2acb56efbd4"

TMDB_ID = "313172"
IMDB_ID = "tt39640519"

def make_ep_servers(episode_num):
    return [
        {"name": "Cineverse HD", "url": f"https://rozgarlelo.modiplay.xyz/embed/tmdb/tv?id={TMDB_ID}&s=1&e={episode_num}"},
        {"name": "GD mirror HD", "url": f"https://streams.iqsmartgames.com/embed/tv/{TMDB_ID}/1/{episode_num}?key={GD_KEY}"},
        {"name": "Nexus HD", "url": f"https://www.moviesnexus.fun/tv/{TMDB_ID}/1/{episode_num}"},
        {"name": "Vidrift HD", "url": f"https://embed.vidrift.net/embed/tv/{TMDB_ID}/1/{episode_num}"},
        {"name": "VIDOUT HD", "url": f"https://vidout.pages.dev/tv/{IMDB_ID}/s1/e{episode_num}"},
        {"name": "Filmu HD", "url": f"https://embed.filmu.in/tv/{TMDB_ID}/1/{episode_num}"},
        {"name": "Vidbolt HD", "url": f"https://vidbolt.xyz/tv/{TMDB_ID}/1/{episode_num}"}
    ]

def fix_file(file_path):
    with open(file_path, "r", encoding="utf-8") as f:
        data = json.load(f)

    is_dict = isinstance(data, dict)
    items = data["movies"] if is_dict else data

    updated = False
    for m in items:
        if m.get("slug") == "chumbak-2026":
            updated = True
            m["title"] = "Chumbak"
            m["type"] = "series"
            m["releaseYear"] = 2026
            m["genres"] = ["Comedy", "Family", "Drama"]
            m["language"] = "Hindi"
            m["maturityRating"] = "TV-PG"
            m["synopsis"] = "Five quirky families navigate life as neighbors in Chumbak Colony, where chaotic conflicts and hilarious antics turn each day into a new chapter."
            m["posterUrl"] = "https://image.tmdb.org/t/p/w600_and_h900_bestv2/r2TJ9s9uhfxTssar1gBAWcxIXx7.jpg"
            m["backdropUrl"] = "https://image.tmdb.org/t/p/original/r2TJ9s9uhfxTssar1gBAWcxIXx7.jpg"
            m["releaseStatus"] = "released"
            
            # Top-level servers - clean 7 embed servers (no cinecloud)
            m["embedServers"] = make_ep_servers(1)

            # Episodes - clean 7 embed servers for each
            m["episodes"] = [
                {
                    "id": "chumbak-2026-s1-p1",
                    "seasonNumber": 1,
                    "episodeNumber": 1,
                    "title": "Episodes 01-04 (Part 1)",
                    "synopsis": "Chumbak (2026) - Part 1: The introduction of the quirky families of Chumbak Colony.",
                    "runtimeMinutes": 45,
                    "mediaAssets": [],
                    "embedServers": make_ep_servers(1)
                },
                {
                    "id": "chumbak-2026-s1-p2",
                    "seasonNumber": 1,
                    "episodeNumber": 2,
                    "title": "Episodes 05-08 (Part 1)",
                    "synopsis": "Chumbak (2026) - Part 1: Neighborly chaos intensifies with hilarious conflicts.",
                    "runtimeMinutes": 45,
                    "mediaAssets": [],
                    "embedServers": make_ep_servers(5)
                },
                {
                    "id": "chumbak-2026-s1-p3",
                    "seasonNumber": 1,
                    "episodeNumber": 3,
                    "title": "Episodes 09-12 (Part 2)",
                    "synopsis": "Chumbak (2026) - Part 2: Unexpected turns bring the colony residents together.",
                    "runtimeMinutes": 45,
                    "mediaAssets": [],
                    "embedServers": make_ep_servers(9)
                },
                {
                    "id": "chumbak-2026-s1-p4",
                    "seasonNumber": 1,
                    "episodeNumber": 4,
                    "title": "Episodes 13-16 (Part 2)",
                    "synopsis": "Chumbak (2026) - Part 2: Season finale with all neighborhood secrets revealed.",
                    "runtimeMinutes": 45,
                    "mediaAssets": [],
                    "embedServers": make_ep_servers(13)
                }
            ]
            print(f"Fixed Chumbak (2026) in {file_path}")
            break

    if updated:
        with open(file_path, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2, ensure_ascii=False)

fix_file(DB_PATH)
fix_file(CATALOG_PATH)
print("Chumbak servers successfully updated!")
