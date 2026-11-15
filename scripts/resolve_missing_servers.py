#!/usr/bin/env python3
"""
Resolves IMDb and TMDB IDs for titles without servers via Wikidata SPARQL
and equips them with the 7 multi-server streaming embed links.
"""

import json
import os
import re
import urllib.request
import urllib.parse
from concurrent.futures import ThreadPoolExecutor, as_completed
import time

DATA_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data")
DB_PATH = os.path.join(DATA_DIR, "umbrella-db.json")
CATALOG_PATH = os.path.join(DATA_DIR, "global-catalog-2025-2027.json")
GD_KEY = "e11a7debaaa4f5d25b671706ffe4d2acb56efbd4"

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

def lookup_title(m):
    title = m.get("title", "").strip()
    clean = title.split("(")[0].strip()
    clean = re.sub(r'^(?:Watch|Download)\s+', '', clean, flags=re.IGNORECASE)
    clean = re.sub(r'\[.*?\]', '', clean).strip()
    query = f"""
    SELECT ?imdb ?tmdb_tv ?tmdb_movie WHERE {{
      ?item rdfs:label "{clean}"@en .
      OPTIONAL {{ ?item wdt:P345 ?imdb }}
      OPTIONAL {{ ?item wdt:P4983 ?tmdb_tv }}
      OPTIONAL {{ ?item wdt:P4947 ?tmdb_movie }}
    }} LIMIT 2
    """
    url = "https://query.wikidata.org/sparql?query=" + urllib.parse.quote(query) + "&format=json"
    req = urllib.request.Request(url, headers={"User-Agent": "UmbrellaMovieCatalog/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=6) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            for b in data.get("results", {}).get("bindings", []):
                imdb = b.get("imdb", {}).get("value")
                tmdb = b.get("tmdb_tv", {}).get("value") or b.get("tmdb_movie", {}).get("value")
                if imdb or tmdb:
                    return m["id"], imdb, tmdb
    except Exception:
        pass
    return m["id"], None, None

def main():
    with open(DB_PATH, "r", encoding="utf-8") as f:
        db = json.load(f)
    with open(CATALOG_PATH, "r", encoding="utf-8") as f:
        catalog = json.load(f)

    cf_without = [
        m for m in db["movies"]
        if m.get("id", "").startswith("cf-")
        and not (m.get("embedServers") or (m.get("episodes") and any(e.get("embedServers") for e in m["episodes"])))
    ]
    print(f"Resolving Wikidata IDs for {len(cf_without)} titles without servers...")

    results = {}
    with ThreadPoolExecutor(max_workers=12) as executor:
        futures = {executor.submit(lookup_title, m): m for m in cf_without}
        done = 0
        for future in as_completed(futures):
            done += 1
            if done % 100 == 0 or done == len(cf_without):
                print(f"  Checked {done}/{len(cf_without)} titles...")
            try:
                m_id, imdb, tmdb = future.result()
                if imdb or tmdb:
                    results[m_id] = (imdb, tmdb)
            except Exception:
                pass

    print(f"Successfully found IDs for {len(results)} additional titles.")

    updated_count = 0
    id_map = {m["id"]: m for m in db["movies"]}
    for m_id, (imdb_id, tmdb_id) in results.items():
        m = id_map.get(m_id)
        if not m:
            continue
        is_series = m.get("type") == "series"
        if is_series:
            eps = m.get("episodes", [])
            if not eps:
                for ep_i in range(1, 9):
                    eps.append({
                        "id": f"{m['slug']}-s1-e{ep_i}",
                        "seasonNumber": 1,
                        "episodeNumber": ep_i,
                        "title": f"Episode {ep_i}",
                        "synopsis": f"Episode {ep_i} of {m['title']}.",
                        "runtimeMinutes": m.get("runtimeMinutes", 45),
                        "mediaAssets": [],
                        "embedServers": make_episode_servers(tmdb_id, imdb_id, 1, ep_i)
                    })
                m["episodes"] = eps
            else:
                for ep in eps:
                    s_num = ep.get("seasonNumber", 1)
                    e_num = ep.get("episodeNumber", 1)
                    ep["embedServers"] = make_episode_servers(tmdb_id, imdb_id, s_num, e_num)
            m["embedServers"] = make_episode_servers(tmdb_id, imdb_id, 1, 1)
        else:
            m["embedServers"] = make_movie_servers(tmdb_id, imdb_id)
        updated_count += 1

    # Also update global-catalog
    cat_map = {m["id"]: m for m in catalog if isinstance(m, dict) and "id" in m}
    for m_id, (imdb_id, tmdb_id) in results.items():
        m = cat_map.get(m_id)
        if not m:
            continue
        is_series = m.get("type") == "series"
        if is_series:
            m["embedServers"] = make_episode_servers(tmdb_id, imdb_id, 1, 1)
            for ep in m.get("episodes", []):
                s_num = ep.get("seasonNumber", 1)
                e_num = ep.get("episodeNumber", 1)
                ep["embedServers"] = make_episode_servers(tmdb_id, imdb_id, s_num, e_num)
        else:
            m["embedServers"] = make_movie_servers(tmdb_id, imdb_id)

    with open(DB_PATH, "w", encoding="utf-8") as f:
        json.dump(db, f, indent=2, ensure_ascii=False)
    with open(CATALOG_PATH, "w", encoding="utf-8") as f:
        json.dump(catalog, f, indent=2, ensure_ascii=False)

    print(f"Updated {updated_count} titles with 7 live servers and episode playlists.")

if __name__ == "__main__":
    main()
