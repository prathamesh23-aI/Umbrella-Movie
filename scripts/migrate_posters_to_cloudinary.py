#!/usr/bin/env python3
"""
Migrate movie posters and backdrops in Umbrella Movie to Cloudinary.
Uses concurrent workers and handles remote TMDB URLs + fallback to browser download.
"""
import os
import sys
import json
import time
import hashlib
import urllib.request
import urllib.parse
import urllib.error
import base64
from concurrent.futures import ThreadPoolExecutor, as_completed

CLOUD_NAME = os.getenv('CLOUDINARY_CLOUD_NAME', 'ii0ylwbp')
API_KEY = os.getenv('CLOUDINARY_API_KEY', '')
API_SECRET = os.getenv('CLOUDINARY_API_SECRET', '')

if not API_KEY or not API_SECRET:
    print("Notice: CLOUDINARY_API_KEY or CLOUDINARY_API_SECRET not set in environment.", file=sys.stderr)

DB_PATH = 'data/umbrella-db.json'
CATALOG_PATH = 'data/global-catalog-2025-2027.json'

def upload_image_to_cloudinary(url, public_id):
    """Uploads remote URL to Cloudinary, with fallback to local download if source blocks Cloudinary."""
    timestamp = str(int(time.time()))
    api_url = f'https://api.cloudinary.com/v1_1/{CLOUD_NAME}/image/upload'
    
    # 1. Try direct remote URL first (fastest)
    params = {
        'api_key': API_KEY,
        'file': url,
        'overwrite': 'true',
        'public_id': public_id,
        'timestamp': timestamp,
    }
    to_sign = f'overwrite=true&public_id={public_id}&timestamp={timestamp}{API_SECRET}'
    params['signature'] = hashlib.sha1(to_sign.encode()).hexdigest()
    data = urllib.parse.urlencode(params).encode()
    req = urllib.request.Request(api_url, data=data)
    
    try:
        with urllib.request.urlopen(req, timeout=15) as res:
            out = json.loads(res.read().decode())
            return out.get('secure_url')
    except urllib.error.HTTPError as e:
        err_body = e.read().decode('utf-8', errors='ignore')
        # If remote site blocked Cloudinary scraper (400/403), download locally and upload base64
        if '403' in err_body or '400' in err_body:
            pass
        else:
            raise Exception(f'Cloudinary HTTP {e.code}: {err_body}')
    except Exception:
        pass

    # 2. Fallback: Download with browser headers and upload base64
    dl_req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'})
    with urllib.request.urlopen(dl_req, timeout=15) as dl_res:
        img_bytes = dl_res.read()
        b64 = 'data:image/jpeg;base64,' + base64.b64encode(img_bytes).decode()
        
        timestamp = str(int(time.time()))
        params['timestamp'] = timestamp
        params['file'] = b64
        to_sign = f'overwrite=true&public_id={public_id}&timestamp={timestamp}{API_SECRET}'
        params['signature'] = hashlib.sha1(to_sign.encode()).hexdigest()
        data = urllib.parse.urlencode(params).encode()
        req2 = urllib.request.Request(api_url, data=data)
        with urllib.request.urlopen(req2, timeout=20) as res2:
            out2 = json.loads(res2.read().decode())
            return out2.get('secure_url')

def migrate_batch(limit=None):
    if not os.path.exists(DB_PATH):
        print(f"Error: {DB_PATH} not found.")
        return

    with open(DB_PATH, 'r') as f:
        db = json.load(f)

    movies = db.get('movies', [])
    to_process = []
    
    for idx, m in enumerate(movies):
        poster = m.get('posterUrl')
        if poster and not poster.startswith(f'https://res.cloudinary.com/{CLOUD_NAME}'):
            to_process.append((idx, m))
            if limit and len(to_process) >= limit:
                break

    total = len(to_process)
    print(f"Found {total} posters ready for migration to Cloudinary ({CLOUD_NAME})...")
    if total == 0:
        print("All posters are already migrated to Cloudinary!")
        return

    success_count = 0
    fail_count = 0
    start_time = time.time()

    def process_item(item):
        idx, movie = item
        slug = movie.get('slug') or f"movie-{movie.get('id')}"
        poster_url = movie.get('posterUrl')
        public_id = f"umbrella-movie/posters/{slug}"
        try:
            cloud_url = upload_image_to_cloudinary(poster_url, public_id)
            return idx, cloud_url, None
        except Exception as e:
            return idx, None, str(e)

    # Use 6 workers for optimal throughput without hitting Cloudinary concurrency limits
    with ThreadPoolExecutor(max_workers=6) as executor:
        futures = {executor.submit(process_item, item): item for item in to_process}
        for future in as_completed(futures):
            idx, cloud_url, err = future.result()
            if cloud_url:
                movies[idx]['posterUrl'] = cloud_url
                success_count += 1
            else:
                fail_count += 1

            processed = success_count + fail_count
            if processed % 20 == 0 or processed == total:
                elapsed = time.time() - start_time
                rate = processed / elapsed if elapsed > 0 else 0
                print(f"Progress: {processed}/{total} ({processed/total*100:.1f}%) | Success: {success_count} | Failed: {fail_count} | Rate: {rate:.1f} img/s")

            # Checkpoint save every 100 items
            if success_count > 0 and success_count % 100 == 0:
                with open(DB_PATH, 'w') as f:
                    json.dump(db, f, indent=2)

    # Final save
    print("Saving updated catalog...")
    with open(DB_PATH, 'w') as f:
        json.dump(db, f, indent=2)

    # Also update global-catalog-2025-2027.json if it exists
    if os.path.exists(CATALOG_PATH):
        try:
            with open(CATALOG_PATH, 'r') as f:
                cat_data = json.load(f)
            url_map = {m['id']: m.get('posterUrl') for m in movies if m.get('posterUrl')}
            items_list = cat_data if isinstance(cat_data, list) else cat_data.get('movies', [])
            for item in items_list:
                if item.get('id') in url_map:
                    item['posterUrl'] = url_map[item['id']]
            with open(CATALOG_PATH, 'w') as f:
                json.dump(cat_data, f, indent=2)
            print("Updated global-catalog-2025-2027.json as well.")
        except Exception as e:
            print(f"Warning: could not sync global-catalog: {e}")

    print(f"\nMigration completed! Total migrated: {success_count}, Failed: {fail_count} in {time.time()-start_time:.1f}s.")

if __name__ == '__main__':
    limit = int(sys.argv[1]) if len(sys.argv) > 1 else None
    migrate_batch(limit)
