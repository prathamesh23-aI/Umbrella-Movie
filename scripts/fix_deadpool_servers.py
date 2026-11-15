#!/usr/bin/env python3
import json
import os

DATA_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data")
DB_PATH = os.path.join(DATA_DIR, "umbrella-db.json")
CATALOG_PATH = os.path.join(DATA_DIR, "global-catalog-2025-2027.json")

DEADPOOL_WOLVERINE_SERVERS = [
    {"name": "Cineverse HD", "url": "https://rozgarlelo.modiplay.xyz/embed/tmdb/movie?id=533535"},
    {"name": "GD mirror HD", "url": "https://streams.iqsmartgames.com/embed/movie/tt6263850?key=e11a7debaaa4f5d25b671706ffe4d2acb56efbd4"},
    {"name": "Nexus HD", "url": "https://www.moviesnexus.fun/movie/533535?sv=multi-audio"},
    {"name": "Vidrift HD", "url": "https://embed.vidrift.net/embed/movie/533535"},
    {"name": "VIDOUT HD", "url": "https://vidout.pages.dev/movie/tt6263850"},
    {"name": "Filmu HD", "url": "https://embed.filmu.in/movie/533535"},
    {"name": "Vidbolt HD", "url": "https://vidbolt.xyz/movie/533535"}
]

DEADPOOL_1_SERVERS = [
    {"name": "Cineverse HD", "url": "https://rozgarlelo.modiplay.xyz/embed/tmdb/movie?id=293660"},
    {"name": "GD mirror HD", "url": "https://streams.iqsmartgames.com/embed/movie/tt1431045?key=e11a7debaaa4f5d25b671706ffe4d2acb56efbd4"},
    {"name": "Nexus HD", "url": "https://www.moviesnexus.fun/movie/293660?sv=multi-audio"},
    {"name": "Vidrift HD", "url": "https://embed.vidrift.net/embed/movie/293660"},
    {"name": "VIDOUT HD", "url": "https://vidout.pages.dev/movie/tt1431045"},
    {"name": "Filmu HD", "url": "https://embed.filmu.in/movie/293660"},
    {"name": "Vidbolt HD", "url": "https://vidbolt.xyz/movie/293660"}
]

DEADPOOL_2_SERVERS = [
    {"name": "Cineverse HD", "url": "https://rozgarlelo.modiplay.xyz/embed/tmdb/movie?id=383498"},
    {"name": "GD mirror HD", "url": "https://streams.iqsmartgames.com/embed/movie/tt5463162?key=e11a7debaaa4f5d25b671706ffe4d2acb56efbd4"},
    {"name": "Nexus HD", "url": "https://www.moviesnexus.fun/movie/383498?sv=multi-audio"},
    {"name": "Vidrift HD", "url": "https://embed.vidrift.net/embed/movie/383498"},
    {"name": "VIDOUT HD", "url": "https://vidout.pages.dev/movie/tt5463162"},
    {"name": "Filmu HD", "url": "https://embed.filmu.in/movie/383498"},
    {"name": "Vidbolt HD", "url": "https://vidbolt.xyz/movie/383498"}
]

DEADPOOL_1_ITEM = {
    "id": "mov-deadpool-1",
    "slug": "deadpool",
    "title": "Deadpool",
    "type": "movie",
    "tagline": "Witness the beginning of the Merc with a Mouth.",
    "synopsis": "A wisecracking mercenary gets experimented on and becomes immortal but ugly, and sets out to track down the man who ruined his looks.",
    "releaseYear": 2016,
    "runtimeMinutes": 108,
    "imdbRating": 8.0,
    "popularityScore": 96,
    "language": "English",
    "country": "United States",
    "maturityRating": "R",
    "licenseLabel": "Marvel Studios / 20th Century Fox",
    "genres": ["Action", "Comedy", "Sci-Fi"],
    "director": "Tim Miller",
    "cast": [
        {"id": "c-dp1-1", "name": "Ryan Reynolds", "role": "Wade Wilson / Deadpool", "department": "Cast"},
        {"id": "c-dp1-2", "name": "Morena Baccarin", "role": "Vanessa", "department": "Cast"},
        {"id": "c-dp1-3", "name": "Ed Skrein", "role": "Ajax", "department": "Cast"},
        {"id": "c-dp1-4", "name": "T.J. Miller", "role": "Weasel", "department": "Cast"}
    ],
    "posterUrl": "https://image.tmdb.org/t/p/w780/3E53WEZJqP6aM84D8C5Bz5aKk5u.jpg",
    "backdropUrl": "https://image.tmdb.org/t/p/original/en971MEXui9vgirXlogucQv8fl1.jpg",
    "trailerUrl": "",
    "isHeroFeatured": False,
    "isTrending": True,
    "isRecentlyAdded": True,
    "releaseStatus": "released",
    "introStartSec": 0,
    "introEndSec": 15,
    "mediaAssets": [],
    "embedServers": DEADPOOL_1_SERVERS,
    "subtitles": []
}

DEADPOOL_2_ITEM = {
    "id": "mov-deadpool-2",
    "slug": "deadpool-2",
    "title": "Deadpool 2",
    "type": "movie",
    "tagline": "The second coming.",
    "synopsis": "Foul-mouthed mutant mercenary Wade Wilson assembles a team of fellow mutant rogues to protect a young boy with supernatural abilities from the brutal, time-traveling cyborg Cable.",
    "releaseYear": 2018,
    "runtimeMinutes": 119,
    "imdbRating": 7.7,
    "popularityScore": 95,
    "language": "English",
    "country": "United States",
    "maturityRating": "R",
    "licenseLabel": "Marvel Studios / 20th Century Fox",
    "genres": ["Action", "Comedy", "Adventure"],
    "director": "David Leitch",
    "cast": [
        {"id": "c-dp2-1", "name": "Ryan Reynolds", "role": "Wade Wilson / Deadpool", "department": "Cast"},
        {"id": "c-dp2-2", "name": "Josh Brolin", "role": "Cable", "department": "Cast"},
        {"id": "c-dp2-3", "name": "Morena Baccarin", "role": "Vanessa", "department": "Cast"},
        {"id": "c-dp2-4", "name": "Julian Dennison", "role": "Russell Collins / Firefist", "department": "Cast"}
    ],
    "posterUrl": "https://image.tmdb.org/t/p/w780/to0spRl1CMDvyUbvdfr49avYwF5.jpg",
    "backdropUrl": "https://image.tmdb.org/t/p/original/3P52oz9HPQWxcwHOwxtyrVV0LKi.jpg",
    "trailerUrl": "",
    "isHeroFeatured": False,
    "isTrending": True,
    "isRecentlyAdded": True,
    "releaseStatus": "released",
    "introStartSec": 0,
    "introEndSec": 15,
    "mediaAssets": [],
    "embedServers": DEADPOOL_2_SERVERS,
    "subtitles": []
}

def update_catalog(file_path):
    with open(file_path, "r", encoding="utf-8") as f:
        data = json.load(f)

    is_dict = isinstance(data, dict)
    movie_list = data["movies"] if is_dict else data

    # Update any existing deadpool entries
    updated = 0
    for m in movie_list:
        slug = m.get("slug", "")
        title = m.get("title", "")
        if "deadpool" in title.lower() and "wolverine" in title.lower() or slug in ["deadpool-and-wolverine", "deadpool-wolverine"]:
            m["embedServers"] = DEADPOOL_WOLVERINE_SERVERS
            m["releaseStatus"] = "released"
            m["title"] = "Deadpool & Wolverine"
            updated += 1
            print(f"Updated Deadpool & Wolverine ({slug}) with 7 servers.")

    # Check if Deadpool 1 and 2 exist
    existing_slugs = {m.get("slug") for m in movie_list}
    if "deadpool" not in existing_slugs:
        movie_list.append(DEADPOOL_1_ITEM)
        print("Added Deadpool 1 (2016) with 7 servers.")
    if "deadpool-2" not in existing_slugs:
        movie_list.append(DEADPOOL_2_ITEM)
        print("Added Deadpool 2 (2018) with 7 servers.")

    with open(file_path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
    print(f"Saved {file_path}")

update_catalog(DB_PATH)
update_catalog(CATALOG_PATH)
print("Done fixing Deadpool & Wolverine and franchise servers!")
