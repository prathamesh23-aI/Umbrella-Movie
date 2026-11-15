#!/usr/bin/env python3
"""Import the user-provided 2025–2027 title list with one local poster per entry."""

import hashlib
import html
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DB_PATH = ROOT / 'data/umbrella-db.json'
CATALOG_PATH = ROOT / 'data/global-catalog-2025-2027.json'
POSTER_DIR = ROOT / 'public/catalog-posters'

SECTIONS = [
    (2025, 'movie', 'International', 'Various', '''
Ne Zha 2
Zootopia 2
Lilo & Stitch
A Minecraft Movie
Jurassic World Rebirth
Demon Slayer: Infinity Castle
F1: The Movie
Superman
Sinners
Weapons
Frankenstein
Mission: Impossible – The Final Reckoning
Thunderbolts*
One Battle After Another
Happy Gilmore 2
'''),
    (2025, 'movie', 'India', 'Regional / multilingual', '''
Chhaava
Saiyaara
Dhurandhar
Kantara: Chapter 1
Coolie
Mahavatar Narsimha
Lokah Chapter 1: Chandra
Su From So
Tourist Family
Dragon
Good Bad Ugly
Thudarum
Empuraan
Retro
Housefull 5
War 2
Sikandar
Game Changer
They Call Him OG
Court: State vs A Nobody
'''),
    (2026, 'movie', 'International', 'Various', '''
Spider-Man: Brand New Day
The Odyssey
Toy Story 5
Michael
The Super Mario Galaxy Movie
The Devil Wears Prada 2
Project Hail Mary
Pegasus 3
Minions & Monsters
Obsession
Resident Evil
Backrooms
Hoppers
Star Wars: The Mandalorian and Grogu
Moana
Disclosure Day
Wuthering Heights
Godzilla Minus Zero
Ramayana: Rise of a Legend
The Hunger Games: Sunrise on the Reaping
'''),
    (2026, 'series', 'International', 'Various', '''
The Lord of the Rings: The Rings of Power - Season 3
Black Doves - Season 2
Percy Jackson and the Olympians - Season 3
Yellowjackets - Season 4
The Gilded Age - Season 4
The Empress - Season 3
The Hunting Wives - Season 2
Rivals - Season 2
All's Fair - Season 2
The Chosen - Season 6
Blade Runner 2099
The Institute - Season 2
The Good Daughter
The Altruists
The Body
The Greatest
VisionQuest
St. Denis Medical - Season 3
The Night Manager - Season 2
House of the Dragon - Season 3
The Boys - Season 5
Euphoria - Season 3
The Last of Us - Season 3
Reacher - Season 4
The Bear - Season 5
The White Lotus - Season 4
Bridgerton - Season 4
The Night Agent - Season 3
One Piece - Season 2
Wednesday - Season 2
Stranger Things - Season 5
Daredevil: Born Again - Season 2
Fallout - Season 2
Invincible - Season 4
The Witcher - Season 5
The Lincoln Lawyer - Season 4
The Diplomat - Season 3
The Terminal List - Season 2
Tulsa King - Season 4
Lupin - Season 4
Stick - Season 2
'''),
    (2026, 'series', 'India', 'Hindi / regional', '''
Panchayat - Season 4
Paatal Lok - Season 2
The Family Man - Season 3
Mirzapur - Season 4
Delhi Crime - Season 3
Special Ops - Season 2
Asur - Season 3
Maharani - Season 4
Criminal Justice - Season 4
Gullak - Season 5
Kota Factory - Season 4
Dupahiya - Season 2
Akka
How to Ruin Diwali
Rudravanam PS
Dhindora
The Legend of Hanuman - Season 4
Kappi Squad
The Traitors India
MTV Roadies Rebirth
Koffee with Karan - Season 9
Pati Patni Aur Panga - Season 2
The Great Indian Kapil Show
'''),
    (2026, 'series', 'South Korea', 'Korean', '''
Can This Love Be Translated?
No Tail to Tell
Undercover Miss Hong
The Art of Sarah
Boyfriend on Demand
Shining
Bloodhounds - Season 2
We Are All Trying Here
Sold Out on You
If Wishes Could Kill
My Royal Nemesis
The WonderFools
Teach You a Lesson
Husbands in Action
Agent Kim Reactivated
Notes from the Last Row
Crash 2
Good Partner - Season 2
The Blue Road
Nine to Six
Gift
Sacred Jewel
The Second Signal
Tantara
Your Ground
'''),
    (2026, 'series', 'Japan', 'Japanese / dubbed', '''
Jujutsu Kaisen - Season 3
Frieren: Beyond Journey's End - Season 2
Hell's Paradise - Season 2
Oshi no Ko - Season 3
Fire Force - Season 3
Bleach: Thousand-Year Blood War - Final Part
Mushoku Tensei - Season 3
Dr. Stone - Science Future
Dorohedoro - Season 2
Beastars - Final Season
The Apothecary Diaries - Season 3
Re:Zero - Season 4
That Time I Got Reincarnated as a Slime - Season 4
Blue Lock - Season 3 (TBA)
Chainsaw Man (TV continuation TBA)
'''),
    (2027, 'movie', 'International', 'Various', '''
Narnia: The Magician's Nephew
The Beekeeper 2
Children of Blood and Bone
The Thomas Crown Affair
Gremlins 3
Frozen III
Avengers: Secret Wars
The Lord of the Rings: The Hunt for Gollum
A Quiet Place Part III
The Mummy 4
The New Simpsons Movie
Teenage Mutant Ninja Turtles: Mutant Mayhem 2
The Bluey Movie
The Great Beyond
The Conjuring: First Communion
The Haunting of Hotel Transylvania
Charlie vs. the Chocolate Factory
Extraction 3
Grown Ups 3
Ink
The Liberation
The Housemaid's Secret
The Third Parent
Animal Friends
Pendulum
The Comebacker
Shiver
The Great Beyond
The Great Beyond
The Great Beyond
'''),
    (2027, 'series', 'International', 'Various', '''
Wednesday - Season 3
One Piece - Season 3
Avatar: The Last Airbender - Season 3
Bridgerton - Season 5
A Good Girl's Guide to Murder - Final Season
Assassin's Creed - Season 1
Scooby-Doo: Origins
Extraction 3
Supacell - Season 2
The Night Agent - Season 4
Virgin River - Season 8
The Lincoln Lawyer - Season 5
My Life with the Walter Boys - Season 4
Beauty in Black - Season 3
Dept. Q - Season 2
Running Point - Season 3
The Four Seasons - Season 3
Untamed - Season 2
Forever - Season 2
A Man on the Inside - Season 3
Bet - Season 2
Big Mistakes - Season 2
Finding Her Edge - Season 2
Ahsoka - Season 2
Silo - Season 4
Blue Eye Samurai - Season 2
The One Piece
The Twin
Baywatch
The Land
Waterloo Road - New Season
'''),
    (2027, 'series', 'South Korea', 'Korean', '''
All of Us Are Dead - Season 2
Human X Gumiho
Love Virus
Kin and Sin
Born Guilty
Gold Digger
Love Bait
First Doctor
Fall In Love
No Crushing Allowed
Seorabeol Knife
The Judge from Hell - Season 2
The Trauma Code - Season 2
The Men of the Harem
The Koreans
Knock Off
The Shooter
The Obedient Killer
Great Bang Ok-Suk
The Miracles of the Namiya General Store
'''),
    (2027, 'series', 'Japan', 'Japanese / dubbed', '''
Blue Eye Samurai - Season 2
The One Piece
Frieren: Beyond Journey's End - Season 3
Delicious in Dungeon - Season 2
Mashle - Season 3
Kagurabachi
Spy x Family - Season 4
Dandadan - Season 3
Kaiju No. 8 - Upcoming continuation
Iruma-kun: IruMafia Edition
'''),
]

SEASON_SUFFIX = re.compile(
    r"\s*(?:[-–:]\s*(?P<dash>season\s+\d+(?:\s*\([^)]*\))?|final season|final part|new season|upcoming continuation|science future)|\s*\((?P<paren>tv continuation tba)\))\s*$",
    re.IGNORECASE,
)


def slugify(value: str) -> str:
    value = value.lower().replace('&', ' and ')
    return re.sub(r'-+', '-', re.sub(r'[^a-z0-9]+', '-', value).strip('-'))


def parse_title(raw: str):
    title = raw.strip()
    match = SEASON_SUFFIX.search(title)
    if not match:
        return title, ''
    label = (match.group('dash') or match.group('paren') or '').strip()
    base = title[:match.start()].strip()
    return base, label


def canonical(title: str) -> str:
    key = re.sub(r'[^a-z0-9]+', ' ', title.casefold()).strip()
    if key == 'the rings of power':
        return 'the lord of the rings the rings of power'
    return key


def wrap_title(title: str, max_chars: int = 18):
    lines, line = [], ''
    for word in title.split():
        candidate = f'{line} {word}'.strip()
        if len(candidate) > max_chars and line:
            lines.append(line)
            line = word
        else:
            line = candidate
    if line:
        lines.append(line)
    if len(lines) > 5:
        lines = lines[:4] + [' '.join(lines[4:])]
    return lines


def poster_svg(title: str, year: int, kind: str, region: str) -> str:
    digest = hashlib.sha256(f'{kind}:{year}:{title}'.encode()).digest()
    palettes = [
        ('#111A35', '#315B8A', '#E5AA63'),
        ('#21112F', '#7D315F', '#EBCB83'),
        ('#0D2C31', '#2F7775', '#D8B66B'),
        ('#281811', '#A84D35', '#F0C36B'),
        ('#171B28', '#4E426F', '#D5B9FF'),
        ('#1D2630', '#60765F', '#E0C88A'),
    ]
    bg, mid, accent = palettes[digest[0] % len(palettes)]
    cx = 120 + digest[1] % 660
    cy = 180 + digest[2] % 400
    radius = 180 + digest[3] % 170
    lines = wrap_title(title)
    font_size = 70 if len(title) < 18 else 60 if len(title) < 30 else 48 if len(title) < 44 else 38
    text_y = 720 - max(0, len(lines) - 2) * 42
    title_lines = ''.join(
        f'<text x="72" y="{text_y + idx * int(font_size * 1.18)}" font-size="{font_size}">{html.escape(line)}</text>'
        for idx, line in enumerate(lines)
    )
    label = 'FEATURE FILM' if kind == 'movie' else 'SERIES'
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200" viewBox="0 0 900 1200" role="img" aria-label="{html.escape(title)} {label.lower()} catalog poster">
<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="{bg}"/><stop offset=".56" stop-color="{mid}"/><stop offset="1" stop-color="#080B18"/></linearGradient><radialGradient id="glow"><stop stop-color="{accent}" stop-opacity=".85"/><stop offset="1" stop-color="{accent}" stop-opacity="0"/></radialGradient><pattern id="grain" width="38" height="38" patternUnits="userSpaceOnUse"><path d="M0 38 38 0M-10 10 10-10M28 48 48 28" stroke="white" stroke-opacity=".055" stroke-width="1"/></pattern></defs>
<rect width="900" height="1200" fill="url(#bg)"/><circle cx="{cx}" cy="{cy}" r="{radius * 2}" fill="url(#glow)" opacity=".7"/><circle cx="{cx}" cy="{cy}" r="{radius}" fill="none" stroke="{accent}" stroke-opacity=".42" stroke-width="2"/><circle cx="{900-cx//2}" cy="{880-cy//3}" r="{radius//2}" fill="none" stroke="white" stroke-opacity=".18" stroke-width="1.5"/><path d="M0 820 Q230 680 460 830T900 800V1200H0Z" fill="{bg}" fill-opacity=".62"/><path d="M0 930 Q260 790 510 930T900 880" fill="none" stroke="{accent}" stroke-opacity=".32" stroke-width="3"/><rect width="900" height="1200" fill="url(#grain)"/>
<text x="72" y="92" fill="{accent}" font-family="Arial,sans-serif" font-size="19" font-weight="700" letter-spacing="5">UMBRELLA  /  CATALOG</text><text x="828" y="92" text-anchor="end" fill="white" fill-opacity=".78" font-family="Arial,sans-serif" font-size="20" letter-spacing="3">{year}</text>
<g fill="white" font-family="Arial,Helvetica,sans-serif" font-weight="800" letter-spacing="-.7">{title_lines}</g>
<text x="74" y="1055" fill="{accent}" font-family="Arial,sans-serif" font-size="18" font-weight="700" letter-spacing="4">{label}</text><text x="74" y="1094" fill="white" fill-opacity=".7" font-family="Arial,sans-serif" font-size="15" letter-spacing="3">{html.escape(region.upper())}</text><path d="M72 1124H828" stroke="white" stroke-opacity=".24"/><text x="72" y="1160" fill="white" fill-opacity=".45" font-family="Arial,sans-serif" font-size="12" letter-spacing="2">TITLE INFORMATION / POSTER ART TO BE PROVIDED</text></svg>'''


def main():
    db = json.loads(DB_PATH.read_text())
    gathered = {}
    for year, kind, region, language, block in SECTIONS:
        for raw in block.strip().splitlines():
            raw = raw.strip()
            if not raw:
                continue
            # Extraction 3 is a film franchise entry; the supplied web-series section repeats it.
            if raw.casefold() == 'extraction 3' and kind == 'series':
                continue
            title, season_label = parse_title(raw)
            canonical_title = canonical(title)
            key = (kind, canonical_title)
            season_match = re.search(r'season\s+(\d+)', season_label, re.I)
            season_number = int(season_match.group(1)) if season_match else (99 if 'final' in season_label.lower() else 0)
            candidate = {
                'title': title,
                'type': kind,
                'year': year,
                'region': region,
                'language': language,
                'seasonLabel': season_label,
                'seasonNumber': season_number,
                'upcoming': year >= 2027,
                'tba': 'tba' in raw.lower(),
            }
            prior = gathered.get(key)
            if not prior or (candidate['year'], candidate['seasonNumber']) > (prior['year'], prior['seasonNumber']):
                gathered[key] = candidate

    POSTER_DIR.mkdir(parents=True, exist_ok=True)
    global_items = []
    current_movies = db.get('movies', [])
    added, matched = [], []
    for item in sorted(gathered.values(), key=lambda x: (x['year'], x['type'], x['title'].casefold())):
        slug = slugify(item['title'])
        existing = next((
            movie for movie in current_movies
            if movie.get('type') == item['type'] and canonical(movie.get('title', '')) == canonical(item['title'])
        ), None)
        if existing:
            existing['isRecentlyAdded'] = True
            poster_url = existing.get('posterUrl', '')
            backdrop_url = existing.get('backdropUrl', poster_url)
            record = dict(existing)
            matched.append(existing['title'])
        else:
            poster_name = f"{item['type']}-{slug}.svg"
            poster_url = f'/catalog-posters/{poster_name}'
            backdrop_url = poster_url
            (POSTER_DIR / poster_name).write_text(
                poster_svg(item['title'], item['year'], item['type'], item['region']),
                encoding='utf-8',
            )
            record = {
                'id': f"global-{('ser' if item['type'] == 'series' else 'mov')}-{slug}",
                'slug': slug,
                'title': item['title'],
                'type': item['type'],
                'tagline': (f"{item['seasonLabel']} · {item['year']} catalog entry" if item['seasonLabel'] else f"{item['year']} catalog entry"),
                'synopsis': 'Catalog listing. A verified synopsis will be added when available.',
                'releaseYear': item['year'],
                'runtimeMinutes': 0,
                'imdbRating': 0,
                'popularityScore': 70,
                'language': item['language'],
                'country': item['region'],
                'maturityRating': 'NR',
                'licenseLabel': 'Catalog listing · playback not configured',
                'genres': [],
                'director': 'Not listed',
                'cast': [],
                'posterUrl': poster_url,
                'backdropUrl': backdrop_url,
                'trailerUrl': '',
                'isHeroFeatured': False,
                'isTrending': False,
                'isRecentlyAdded': True,
                'introStartSec': 0,
                'introEndSec': 0,
                'mediaAssets': [],
                'embedServers': [],
                'subtitles': [],
            }
            if item['year'] <= 2025:
                record['releaseStatus'] = 'released'
            elif item['upcoming']:
                record['releaseStatus'] = 'upcoming'
            if item['type'] == 'series':
                record['episodes'] = []
            current_movies.append(record)
            added.append(record['title'])
        global_items.append(record)

    CATALOG_PATH.write_text(json.dumps(global_items, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    db['movies'] = current_movies
    db['trendingSearches'] = list(dict.fromkeys(
        [item['title'] for item in global_items[:8]] + db.get('trendingSearches', [])
    ))[:10]
    DB_PATH.write_text(json.dumps(db, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'Unique list entries: {len(gathered)}')
    print(f'New catalog records: {len(added)}')
    print(f'Matched existing titles: {len(matched)}')
    print(f'Total catalog records: {len(db["movies"])}')
    print(f'One local poster per new record: {len(added)}')


if __name__ == '__main__':
    main()
