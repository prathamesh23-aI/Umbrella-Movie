#!/usr/bin/env python3
"""
Publishes recently updated, playable movies and web series from Umbrella Movie
to a configured Telegram channel using the Telegram Bot API.

Environment Variables (never commit secrets):
  TELEGRAM_BOT_TOKEN   Bot token from @BotFather (bot must be Admin in channel)
  TELEGRAM_CHANNEL_ID  Channel @username (e.g. @umbrellamovie) or numeric chat_id (-100...)

Usage:
  python3 scripts/publish_telegram_updates.py --dry-run --limit 10
  TELEGRAM_BOT_TOKEN="xxx" TELEGRAM_CHANNEL_ID="@yourchannel" python3 scripts/publish_telegram_updates.py --limit 15
  TELEGRAM_BOT_TOKEN="xxx" TELEGRAM_CHANNEL_ID="@yourchannel" python3 scripts/publish_telegram_updates.py --slug aakasamlo-oka-tara
"""

import argparse
import html
import json
import os
import sys
import time
import urllib.error
import urllib.request

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
API_DIR = os.path.join(ROOT_DIR, "public", "api")
DB_PATH = os.path.join(ROOT_DIR, "data", "umbrella-db.json")
STATE_PATH = os.path.join(ROOT_DIR, ".telegram-published.json")
SITE_URL = "https://umbrellamovie.com"


def load_dotenv_into_env():
    env_path = os.path.join(ROOT_DIR, ".env")
    if not os.path.exists(env_path):
        return
    with open(env_path, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            k = k.strip()
            v = v.strip().strip('"').strip("'")
            if k and k not in os.environ:
                os.environ[k] = v


def load_catalog_items():
    meta_path = os.path.join(API_DIR, "catalog-meta.json")
    if os.path.exists(meta_path):
        with open(meta_path, "r", encoding="utf-8") as f:
            meta = json.load(f)
        shard_count = meta.get("sharding", {}).get("catalogShardCount", 8)
        items = []
        for i in range(shard_count):
            shard_path = os.path.join(API_DIR, f"catalog-shard-{i}.json")
            if os.path.exists(shard_path):
                with open(shard_path, "r", encoding="utf-8") as sf:
                    items.extend(json.load(sf))
        if items:
            return items

    if os.path.exists(DB_PATH):
        with open(DB_PATH, "r", encoding="utf-8") as f:
            return json.load(f).get("movies", [])

    raise FileNotFoundError("No catalog shards or umbrella-db.json found.")


def is_playable_released(item):
    if item.get("releaseStatus") == "upcoming":
        return False
    if (item.get("releaseYear") or 0) > 2026:
        return False
    if item.get("type") == "series":
        return (item.get("episodeCount") or len(item.get("episodes") or [])) > 0
    return len(item.get("embedServers") or []) > 0 or len(item.get("mediaAssets") or []) > 0


INDIAN_LANGUAGES = (
    "hindi",
    "tamil",
    "telugu",
    "malayalam",
    "kannada",
    "marathi",
    "punjabi",
    "bengali",
    "gujarati",
    "bhojpuri",
)


def is_indian_title(item):
    country = str(item.get("country") or "").lower()
    if "india" in country:
        return True
    lang = str(item.get("language") or "").lower()
    return any(l in lang for l in INDIAN_LANGUAGES)


def select_recent_updates(
    items,
    content_type="all",
    limit=10,
    slug_filter=None,
    published_set=None,
    force=False,
    id_prefix=None,
    country_filter=None,
    indian_only=False,
):
    published_set = published_set or set()

    if slug_filter:
        targets = [s.strip() for s in str(slug_filter).split(",") if s.strip()]
        target_set = set(targets)
        by_key = {}
        for m in items:
            if m.get("slug") in target_set:
                by_key[m.get("slug")] = m
            if m.get("id") in target_set:
                by_key[m.get("id")] = m
        selected = [by_key[t] for t in targets if t in by_key]
        if not force:
            selected = [m for m in selected if m.get("slug") not in published_set]
        return selected

    candidates = [m for m in items if is_playable_released(m)]
    if id_prefix:
        candidates = [m for m in candidates if str(m.get("id") or "").startswith(id_prefix)]
    if country_filter:
        cf = country_filter.strip().lower()
        candidates = [m for m in candidates if cf in str(m.get("country") or "").lower()]
    if indian_only:
        candidates = [m for m in candidates if is_indian_title(m)]
    if content_type in ("movie", "series"):
        candidates = [m for m in candidates if m.get("type") == content_type]

    if not force:
        candidates = [m for m in candidates if m.get("slug") not in published_set]

    def sort_key(m):
        is_recent_flag = 0 if m.get("isRecentlyAdded") else 1
        hero_bonus = 0 if m.get("heroRank") == 1 else 1
        rank = m.get("recentUpdateRank") or m.get("heroRank") or 9999
        year = -(m.get("releaseYear") or 0)
        pop = -(m.get("popularityScore") or 0)
        rating = -(m.get("imdbRating") or 0)
        return (is_recent_flag, hero_bonus, rank, year, pop, rating)

    candidates.sort(key=sort_key)
    return candidates[:limit]


def format_caption(item):
    raw_title = str(item.get("title", "Untitled"))
    title = html.escape(raw_title)
    year = item.get("releaseYear") or ""
    kind = "Web Series" if item.get("type") == "series" else "Movie"
    icon = "📺" if item.get("type") == "series" else "🎬"
    lang = html.escape(str(item.get("language") or "Multi-Audio"))
    genres = ", ".join(html.escape(str(g)) for g in (item.get("genres") or [])[:3]) or "Cinema"
    rating = item.get("imdbRating")
    rating_str = f"⭐ IMDb: <b>{float(rating):.1f}/10</b>" if rating else ""

    if item.get("type") == "series":
        ep_count = item.get("episodeCount") or len(item.get("episodes") or [])
        stream_meta = f"🎞️ <b>{ep_count} Episodes</b> · Multi-Server HD"
    else:
        srv_count = len(item.get("embedServers") or [])
        stream_meta = f"⚡ <b>{srv_count} HD Servers</b>" if srv_count else "⚡ <b>HD Streaming</b>"

    synopsis = html.unescape(str(item.get("synopsis") or "").strip())
    if (
        len(synopsis) < 15
        or synopsis.startswith("Catalog listing.")
        or "cinefreak" in synopsis.lower()
        or "{language}" in synopsis.lower()
        or "download & watch online" in synopsis.lower()
    ):
        synopsis = f"Stream {raw_title} ({year}) free in full HD with multi-server playback on Umbrella Movie."
    if len(synopsis) > 260:
        synopsis = synopsis[:257].rsplit(" ", 1)[0] + "..."
    synopsis_safe = html.escape(synopsis)

    watch_url = f"{SITE_URL}/movie/{item.get('slug')}"

    lines = [
        f"{icon} <b>{title} ({year})</b>",
        f"📌 <i>{kind} · {lang} · {genres}</i>",
    ]
    meta_parts = [p for p in (rating_str, stream_meta) if p]
    if meta_parts:
        lines.append(" · ".join(meta_parts))
    if synopsis_safe:
        lines.append("")
        lines.append(f"📝 {synopsis_safe}")
    lines.append("")
    lines.append(f"🔗 <b>Watch Free in HD:</b> {watch_url}")
    return "\n".join(lines), watch_url


def telegram_request(token, method, payload):
    url = f"https://api.telegram.org/bot{token}/{method}"
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=data,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=20) as res:
                return json.loads(res.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            body = e.read().decode("utf-8", errors="ignore")
            try:
                err_json = json.loads(body)
            except Exception:
                err_json = {"description": body}
            if e.code == 429:
                retry_after = int(err_json.get("parameters", {}).get("retry_after", 5))
                print(f"  Rate limited by Telegram, waiting {retry_after}s...")
                time.sleep(retry_after + 1)
                continue
            raise RuntimeError(f"Telegram HTTP {e.code}: {err_json.get('description', body)}")
    raise RuntimeError("Telegram request failed after retries.")


def post_item(token, channel_id, item):
    caption, watch_url = format_caption(item)
    reply_markup = {
        "inline_keyboard": [
            [{"text": "▶ Watch Now in HD", "url": watch_url}]
        ]
    }
    poster = str(item.get("posterUrl") or item.get("backdropUrl") or "").strip()

    if poster.startswith("http"):
        try:
            return telegram_request(
                token,
                "sendPhoto",
                {
                    "chat_id": channel_id,
                    "photo": poster,
                    "caption": caption,
                    "parse_mode": "HTML",
                    "reply_markup": reply_markup,
                },
            )
        except Exception as e:
            print(f"  Photo send failed ({e}), falling back to text message...")

    return telegram_request(
        token,
        "sendMessage",
        {
            "chat_id": channel_id,
            "text": caption,
            "parse_mode": "HTML",
            "disable_web_page_preview": False,
            "reply_markup": reply_markup,
        },
    )


def load_published_state():
    if not os.path.exists(STATE_PATH):
        return set()
    try:
        with open(STATE_PATH, "r", encoding="utf-8") as f:
            data = json.load(f)
            return set(data.get("publishedSlugs", []))
    except Exception:
        return set()


def save_published_state(slugs):
    with open(STATE_PATH, "w", encoding="utf-8") as f:
        json.dump({"publishedSlugs": sorted(slugs)}, f, indent=2)


def main():
    load_dotenv_into_env()

    parser = argparse.ArgumentParser(description="Publish Umbrella Movie updates to Telegram")
    parser.add_argument("--limit", type=int, default=10, help="Max titles to publish")
    parser.add_argument("--type", choices=["all", "movie", "series"], default="all")
    parser.add_argument("--slug", type=str, default=None, help="Specific movie/series slug (comma-separated allowed)")
    parser.add_argument("--prefix", type=str, default=None, help="Filter by item id prefix (e.g. nabby-)")
    parser.add_argument("--country", type=str, default=None, help="Filter by country substring (e.g. India)")
    parser.add_argument("--indian", action="store_true", help="Filter to Indian/regional language titles")
    parser.add_argument("--force", action="store_true", help="Include already published titles")
    parser.add_argument("--dry-run", action="store_true", help="Preview posts without sending")
    args = parser.parse_args()

    items = load_catalog_items()
    published = load_published_state()
    selected = select_recent_updates(
        items,
        content_type=args.type,
        limit=args.limit,
        slug_filter=args.slug,
        published_set=published,
        force=args.force,
        id_prefix=args.prefix,
        country_filter=args.country,
        indian_only=args.indian,
    )

    if not selected:
        print("No new unposted playable updates found. Use --force to repost.")
        return

    print(f"Prepared {len(selected)} recently updated title(s) for Telegram:")

    if args.dry_run:
        for idx, item in enumerate(selected, 1):
            caption, watch_url = format_caption(item)
            print(f"\n--- [{idx}/{len(selected)}] {item.get('title')} ({item.get('type')}) ---")
            print(f"Poster: {item.get('posterUrl')}")
            print(caption)
        return

    token = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
    channel_id = os.environ.get("TELEGRAM_CHANNEL_ID", "").strip()
    if not token or not channel_id:
        print(
            "Error: TELEGRAM_BOT_TOKEN and TELEGRAM_CHANNEL_ID must be set in environment or .env.",
            file=sys.stderr,
        )
        sys.exit(1)

    posted_count = 0
    for idx, item in enumerate(selected, 1):
        title = item.get("title")
        slug = item.get("slug")
        print(f"[{idx}/{len(selected)}] Posting '{title}' ({slug})...")
        post_item(token, channel_id, item)
        if slug:
            published.add(slug)
            save_published_state(published)
        posted_count += 1
        if idx < len(selected):
            time.sleep(1.5)

    print(f"\nSuccessfully published {posted_count} update(s) to Telegram channel {channel_id}.")


if __name__ == "__main__":
    main()
