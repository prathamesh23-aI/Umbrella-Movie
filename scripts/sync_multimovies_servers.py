#!/usr/bin/env python3
import json
import os
import re
import time
import urllib.parse
import urllib.request
import difflib
import html
from concurrent.futures import ThreadPoolExecutor, as_completed

BASE_URL = "https://m1.multimovies.courses"
DATA_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data")
DB_PATH = os.path.join(DATA_DIR, "umbrella-db.json")
CATALOG_PATH = os.path.join(DATA_DIR, "global-catalog-2025-2027.json")

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.5",
}

ROMAN_MAP = {
    "viii": "8", "vii": "7", "vi": "6", "iv": "4", "v": "5",
    "iii": "3", "ii": "2", "ix": "9", "x": "10", "three": "3", "two": "2", "one": "1"
}

def roman_to_int(text):
    words = text.split()
    res = []
    for w in words:
        low = w.lower()
        if low in ROMAN_MAP:
            res.append(ROMAN_MAP[low])
        else:
            res.append(w)
    return " ".join(res)

def fetch_url(url, timeout=7):
    try:
        req = urllib.request.Request(url, headers=HEADERS)
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            if resp.status == 200:
                return resp.read().decode("utf-8", errors="ignore")
    except Exception:
        pass
    return ""

def extract_numbers(s):
    clean = re.sub(r"(\d+)[a-zA-Z]\b", r"\1", s)
    return re.findall(r"\b\d+\b", clean)

def is_title_match(orig_title, page_title):
    t0 = roman_to_int(html.unescape(orig_title).lower().strip())
    t1 = roman_to_int(html.unescape(page_title).lower().strip())

    nums0 = extract_numbers(t0)
    nums1 = extract_numbers(t1)

    if nums0 != nums1:
        if not ("l2" in t1 and nums0 == []):
            return False

    c0 = re.sub(r"[^a-z0-9]", "", t0)
    c1 = re.sub(r"[^a-z0-9]", "", t1)
    if c0 == c1:
        return True

    t0_clean = re.sub(r"[:–—\-\(\)\*\'\"]", " ", t0)
    t1_clean = re.sub(r"[:–—\-\(\)\*\'\"]", " ", t1)

    words0 = [w for w in t0_clean.split() if w not in ("the", "a", "an", "movie", "part", "series")]
    words1 = [w for w in t1_clean.split() if w not in ("the", "a", "an", "movie", "part", "series")]

    if not words0 or not words1:
        return False

    if "".join(words0) == "".join(words1):
        return True

    ratio = difflib.SequenceMatcher(None, c0, c1).ratio()
    if ratio >= 0.85:
        return True

    # If both have subtitles, their subtitles MUST match
    has_sub0 = any(d in orig_title for d in [":", "–", "—", " - "])
    has_sub1 = any(d in page_title for d in [":", "–", "—", " - "])

    if has_sub0 and has_sub1:
        sub0 = re.split(r"[:–—]| - ", orig_title)[-1].strip().lower()
        sub1 = re.split(r"[:–—]| - ", page_title)[-1].strip().lower()
        sub0_words = [w for w in re.sub(r"[^a-z0-9]", " ", sub0).split() if w not in ("the", "a", "an", "part", "movie")]
        sub1_words = [w for w in re.sub(r"[^a-z0-9]", " ", sub1).split() if w not in ("the", "a", "an", "part", "movie")]
        if sub0_words and sub1_words:
            if not any(w in sub1_words for w in sub0_words):
                return False

    # Prevent single word matching long titles
    if len(words0) == 1:
        if len(words1) > 2:
            return False
        return words0[0] == words1[0]

    # If all words of t0 are in t1 and words0 length >= 2
    if len(words0) >= 2 and all(w in words1 for w in words0):
        return True

    return False

def search_and_extract_movie(movie_item):
    title = movie_item.get("title", "").strip()
    if not title:
        return None

    queries = []
    # 1. Raw title (keeps apostrophes, e.g. Hell's Paradise)
    raw_q = title.replace("*", "").strip()
    if raw_q:
        queries.append(raw_q)

    # 2. Main title before colon / dash
    for delim in [":", "–", "—", " - "]:
        if delim in title:
            base = title.split(delim)[0].strip()
            if base and base not in queries and len(base) >= 3:
                queries.append(base)

    # 3. Clean title without punctuation
    clean_q = re.sub(r"[*:\-–—\(\)\'\"]", " ", title).strip()
    clean_q = " ".join(clean_q.split())
    if clean_q and clean_q not in queries:
        queries.append(clean_q)

    roman_q = roman_to_int(clean_q)
    if roman_q not in queries:
        queries.append(roman_q)

    # 4. Acronym query e.g. G.O.A.T -> GOAT / goat
    acronym = re.sub(r"[^a-zA-Z0-9]", "", title)
    if len(acronym) in (3, 4, 5) and acronym not in queries:
        queries.append(acronym)

    all_paths = []
    for q in queries:
        search_url = f"{BASE_URL}/search?q={urllib.parse.quote(q)}"
        page_search = fetch_url(search_url)
        if page_search:
            paths = list(dict.fromkeys(re.findall(r"href=[\"\'](/(?:movie|series)/[a-zA-Z0-9\-]+)[\"\']", page_search)))
            for p in paths:
                if p not in all_paths:
                    all_paths.append(p)
        if len(all_paths) >= 5:
            break

    if not all_paths:
        return None

    for path in all_paths[:6]:
        page_url = f"{BASE_URL}{path}"
        page_html = fetch_url(page_url)
        if not page_html:
            continue

        h1_match = re.search(r"<h1[^>]*>(.*?)<\/h1>", page_html)
        raw_h1 = h1_match.group(1).strip() if h1_match else path
        page_title = html.unescape(raw_h1)

        if is_title_match(title, page_title):
            cfg_match = re.search(r"const watchConfig\s*=\s*(\{.*?\});", page_html)
            if not cfg_match:
                continue
            try:
                cfg = json.loads(cfg_match.group(1))
                servers = cfg.get("initialServers", [])
                if servers and len(servers) > 0:
                    embed_servers = []
                    for s in servers:
                        name = f"{s.get('name', 'Server')} {s.get('quality', 'HD')}".strip()
                        url = s.get("url", "")
                        if url:
                            embed_servers.append({"name": name, "url": url})

                    if not embed_servers:
                        continue

                    og_img = re.search(r'<meta property="og:image" content="(https://image\.tmdb\.org/t/p/[^"]+)"', page_html)
                    backdrop_url = og_img.group(1) if og_img else None

                    desc_match = re.search(r'<meta name="description" content="([^"]+)"', page_html)
                    synopsis = html.unescape(desc_match.group(1).strip()) if desc_match else None

                    return {
                        "slug": movie_item.get("slug"),
                        "title": title,
                        "matched_page_title": page_title,
                        "matched_path": path,
                        "embed_servers": embed_servers,
                        "backdrop_url": backdrop_url,
                        "synopsis": synopsis,
                    }
            except Exception:
                pass
    return None

def main():
    if not os.path.exists(DB_PATH):
        print(f"Error: {DB_PATH} not found.")
        return

    with open(DB_PATH, "r", encoding="utf-8") as f:
        db = json.load(f)

    with open(CATALOG_PATH, "r", encoding="utf-8") as f:
        catalog = json.load(f)

    movies_to_process = [
        m for m in db.get("movies", [])
        if not m.get("embedServers") or len(m["embedServers"]) == 0 or all("youtube" in s.get("url", "").lower() for s in m.get("embedServers", []))
    ]
    print(f"Total movies in database: {len(db.get('movies', []))}")
    print(f"Movies without embed servers to process: {len(movies_to_process)}")

    matched_results = []
    start_time = time.time()

    with ThreadPoolExecutor(max_workers=6) as executor:
        future_to_movie = {executor.submit(search_and_extract_movie, m): m for m in movies_to_process}
        done_count = 0
        total = len(movies_to_process)
        for future in as_completed(future_to_movie):
            done_count += 1
            res = future.result()
            if res:
                matched_results.append(res)
                print(f"[{done_count}/{total}] FOUND: {res['title']} -> {res['matched_page_title']} ({res['matched_path']}, {len(res['embed_servers'])} servers)")
            else:
                if done_count % 25 == 0:
                    print(f"[{done_count}/{total}] Processed... ({len(matched_results)} matches found so far)")

    elapsed = time.time() - start_time
    print(f"\nScan completed in {elapsed:.1f}s. Total newly matched titles with stream servers: {len(matched_results)}")

    if not matched_results:
        print("No new movies matched.")
        return

    match_map = {r["slug"]: r for r in matched_results}

    for m in db.get("movies", []):
        slug = m.get("slug")
        if slug in match_map:
            r = match_map[slug]
            m["embedServers"] = r["embed_servers"]
            m["releaseStatus"] = "released"
            if r["backdrop_url"] and (not m.get("backdropUrl") or "placeholder" in m.get("backdropUrl", "")):
                m["backdropUrl"] = r["backdrop_url"]
            if r["synopsis"] and (not m.get("synopsis") or len(m.get("synopsis", "")) < 20):
                m["synopsis"] = r["synopsis"]

    with open(DB_PATH, "w", encoding="utf-8") as f:
        json.dump(db, f, indent=2)

    for m in catalog:
        slug = m.get("slug")
        if slug in match_map:
            r = match_map[slug]
            m["embedServers"] = r["embed_servers"]
            m["releaseStatus"] = "released"
            if r["backdrop_url"] and (not m.get("backdropUrl") or "placeholder" in m.get("backdropUrl", "")):
                m["backdropUrl"] = r["backdrop_url"]
            if r["synopsis"] and (not m.get("synopsis") or len(m.get("synopsis", "")) < 20):
                m["synopsis"] = r["synopsis"]

    with open(CATALOG_PATH, "w", encoding="utf-8") as f:
        json.dump(catalog, f, indent=2)

    print(f"\nSuccessfully updated {len(matched_results)} additional titles in umbrella-db.json and global-catalog-2025-2027.json!")

if __name__ == "__main__":
    main()
