#!/usr/bin/env python3
"""
Pre-generates static public/api/catalog.json from data/umbrella-db.json.
This ensures the app has instant edge-cached catalog data on Cloudflare Pages/Workers
even without a separate running Node.js backend.
"""

import json
import os

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB_PATH = os.path.join(ROOT_DIR, "data", "umbrella-db.json")
OUTPUT_DIR = os.path.join(ROOT_DIR, "public", "api")
OUTPUT_PATH = os.path.join(OUTPUT_DIR, "catalog.json")

def generate():
    if not os.path.exists(DB_PATH):
        print(f"Error: {DB_PATH} not found.")
        return

    with open(DB_PATH, "r") as f:
        db = json.load(f)

    movies = db.get("movies", [])
    
    # Build genres
    genre_map = {}
    for m in movies:
        for g in m.get("genres", []):
            if g in genre_map:
                genre_map[g]["count"] += 1
            else:
                genre_map[g] = {"count": 1, "backdropUrl": m.get("backdropUrl", "")}

    genre_descriptions = {
        "Sci-Fi": "Near-future visions, orbital voyages, and cybernetic worlds",
        "Fantasy": "Mythic quests, ancient citadels, and elemental legends",
        "Animation": "Hand-crafted 3D storytelling from global open studios",
        "Action": "High-stakes espionage, kinetic choreography, and rescues",
        "Comedy": "Slapstick meadows, sharp dialogue, and playful twists",
        "Drama": "Character-driven cinema with emotional depth",
        "Adventure": "Expeditions across frozen peaks and uncharted horizons",
        "Family": "Warm stories rated for every generation",
        "Thriller": "Midnight mysteries, vaults, and high-tension suspense",
        "Mystery": "Labyrinths, hidden motives, and surreal enigmas",
    }

    genres = [
        {
            "name": name,
            "slug": name.lower().replace(" ", "-"),
            "description": genre_descriptions.get(name, "Curated titles from global cinema"),
            "count": info["count"],
            "backdropUrl": info["backdropUrl"],
        }
        for name, info in genre_map.items()
    ]
    genres.sort(key=lambda x: x["count"], reverse=True)

    hero_items = [m for m in movies if m.get("isHeroFeatured")]
    trending = sorted([m for m in movies if m.get("isTrending")], key=lambda x: x.get("popularityScore", 0), reverse=True)[:30]
    popular = sorted(movies, key=lambda x: x.get("popularityScore", 0), reverse=True)[:30]
    recently_added = sorted([m for m in movies if m.get("isRecentlyAdded")], key=lambda x: x.get("releaseYear", 0), reverse=True)[:30]
    top_rated = sorted(movies, key=lambda x: x.get("imdbRating", 0), reverse=True)[:30]

    catalog = {
        "heroItems": hero_items,
        "trending": trending,
        "popular": popular,
        "recentlyAdded": recently_added,
        "topRated": top_rated,
        "recommended": top_rated,
        "allItems": movies,
        "genres": genres,
        "collections": db.get("collections", []),
        "trendingSearches": db.get("trendingSearches", []),
    }

    os.makedirs(OUTPUT_DIR, exist_ok=True)
    with open(OUTPUT_PATH, "w") as f:
        json.dump(catalog, f)

    size_mb = os.path.getsize(OUTPUT_PATH) / (1024 * 1024)
    print(f"Generated {OUTPUT_PATH} ({size_mb:.2f} MB, {len(movies)} titles)")

if __name__ == "__main__":
    generate()
