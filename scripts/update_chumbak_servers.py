#!/usr/bin/env python3
"""
Updates Chumbak (2026) in Umbrella Movie database with direct CineCloud streaming links
extracted from https://cinefreak.net/chumbak-2026-full-series-download/ alongside
the 7 multi-server streaming embed links.
"""

import json
import os

DATA_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data")
DB_PATH = os.path.join(DATA_DIR, "umbrella-db.json")
CATALOG_PATH = os.path.join(DATA_DIR, "global-catalog-2025-2027.json")
GD_KEY = "e11a7debaaa4f5d25b671706ffe4d2acb56efbd4"

CINECLOUD_SERVERS = {
    "ep1": "https://cinecloud.top/f/UrA4pK8APTbwKWYen35v1sGzhEco-_qeSRGK4ZyeWtItIqjsEOu3d8_4lv6s8Q",
    "ep2": "https://cinecloud.top/f/6ybDH54iGBeRw4_hP6vLuhdOF_xe-h1Lbkp3GvLqiJKNbcCMmT0QPkX0N7PHDQ",
    "ep3": "https://cinecloud.top/f/YkzSAbAHM4QRAjOMIZ7_keBXdTCmn8DyLxNumfl68vTZND8UUY5Sz-bDbPCrlw",
    "ep4": "https://cinecloud.top/f/Vmtoq5H_MH3ifYwE6DfXu86R-PQGQKDFgdBgrO6DFfBcGm3gKERh8mdERgCQaQ",
}

def make_ep_servers(ep_key, episode_num):
    cc_url = CINECLOUD_SERVERS.get(ep_key)
    servers = []
    if cc_url:
        servers.append({"name": "CineCloud Stream HD", "url": cc_url})
    
    servers.extend([
        {"name": "Cineverse HD", "url": f"https://rozgarlelo.modiplay.xyz/embed/imdb/tv?id=tt6782838&s=1&e={episode_num}"},
        {"name": "GD mirror HD", "url": f"https://streams.iqsmartgames.com/embed/tv/tt6782838/1/{episode_num}?key={GD_KEY}"},
        {"name": "Nexus HD", "url": f"https://www.moviesnexus.fun/tv/tt6782838/1/{episode_num}"},
        {"name": "Vidrift HD", "url": f"https://embed.vidrift.net/embed/tv/tt6782838/1/{episode_num}"},
        {"name": "VIDOUT HD", "url": f"https://vidout.pages.dev/tv/tt6782838/s1/e{episode_num}"},
        {"name": "Filmu HD", "url": f"https://embed.filmu.in/tv/tt6782838/1/{episode_num}"},
        {"name": "Vidbolt HD", "url": f"https://vidbolt.xyz/tv/tt6782838/1/{episode_num}"}
    ])
    return servers

def update_file(file_path):
    with open(file_path, "r", encoding="utf-8") as f:
        data = json.load(f)

    is_dict = isinstance(data, dict)
    items = data["movies"] if is_dict else data

    found = False
    for m in items:
        if m.get("slug") == "chumbak-2026":
            found = True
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
            
            # Top-level servers
            m["embedServers"] = make_ep_servers("ep1", 1)

            # Episodes
            m["episodes"] = [
                {
                    "id": "chumbak-2026-s1-p1",
                    "seasonNumber": 1,
                    "episodeNumber": 1,
                    "title": "Episodes 01-04 (Part 1)",
                    "synopsis": "Chumbak (2026) - Part 1: The introduction of the quirky families of Chumbak Colony.",
                    "runtimeMinutes": 45,
                    "mediaAssets": [],
                    "embedServers": make_ep_servers("ep1", 1)
                },
                {
                    "id": "chumbak-2026-s1-p2",
                    "seasonNumber": 1,
                    "episodeNumber": 2,
                    "title": "Episodes 05-08 (Part 1)",
                    "synopsis": "Chumbak (2026) - Part 1: Neighborly chaos intensifies with hilarious conflicts.",
                    "runtimeMinutes": 45,
                    "mediaAssets": [],
                    "embedServers": make_ep_servers("ep2", 5)
                },
                {
                    "id": "chumbak-2026-s1-p3",
                    "seasonNumber": 1,
                    "episodeNumber": 3,
                    "title": "Episodes 09-12 (Part 2)",
                    "synopsis": "Chumbak (2026) - Part 2: Unexpected turns bring the colony residents together.",
                    "runtimeMinutes": 45,
                    "mediaAssets": [],
                    "embedServers": make_ep_servers("ep3", 9)
                },
                {
                    "id": "chumbak-2026-s1-p4",
                    "seasonNumber": 1,
                    "episodeNumber": 4,
                    "title": "Episodes 13-16 (Part 2)",
                    "synopsis": "Chumbak (2026) - Part 2: Season finale with all neighborhood secrets revealed.",
                    "runtimeMinutes": 45,
                    "mediaAssets": [],
                    "embedServers": make_ep_servers("ep4", 13)
                }
            ]
            print(f"Updated {m['title']} ({m['slug']}) in {file_path}")
            break

    if not found:
        print(f"Chumbak not found in {file_path}")

    with open(file_path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)

update_file(DB_PATH)
update_file(CATALOG_PATH)
print("Finished updating Chumbak servers!")
