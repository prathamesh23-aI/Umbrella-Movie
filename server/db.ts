import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  AdCampaign,
  AdRequestEvent,
  FeaturedCollection,
  MaturityRating,
  MovieItem,
  PlaybackPreferences,
  PlaybackReport,
  PublicUser,
  StoredNotification,
  UserProfile,
  UserRole,
  WatchHistoryRecord,
  WatchProgressRecord,
} from '../src/types/umbrella.ts';
import { hashPassword } from './auth.ts';

export interface StoredUserRecord {
  id: string;
  email: string;
  displayName: string;
  passwordHash: string;
  role: UserRole;
  emailVerified: boolean;
  activeProfileId: string;
  preferences: PlaybackPreferences;
  createdAt: string;
}

export interface WatchlistRecord {
  id: string;
  profileId: string;
  movieId: string;
  createdAt: string;
}

export interface UmbrellaDatabase {
  users: StoredUserRecord[];
  profiles: UserProfile[];
  movies: MovieItem[];
  collections: FeaturedCollection[];
  watchlists: WatchlistRecord[];
  watchProgress: WatchProgressRecord[];
  watchHistory: WatchHistoryRecord[];
  playbackReports: PlaybackReport[];
  notifications: StoredNotification[];
  adCampaigns: AdCampaign[];
  adEvents: AdRequestEvent[];
  trendingSearches: string[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE_PATH = path.join(DATA_DIR, 'umbrella-db.json');
const GLOBAL_CATALOG_PATH = path.join(DATA_DIR, 'global-catalog-2025-2027.json');

function readGlobalCatalog(): MovieItem[] {
  try {
    if (!fs.existsSync(GLOBAL_CATALOG_PATH)) return [];
    const parsed: unknown = JSON.parse(fs.readFileSync(GLOBAL_CATALOG_PATH, 'utf8'));
    return Array.isArray(parsed) ? parsed as MovieItem[] : [];
  } catch (error) {
    console.error('Failed to read global catalog seed:', error);
    return [];
  }
}

// Official Umbrella Movie 3D Mascot Logo
export const MASCOT_IMAGE = '/assets/aistudio/Umbrella_Movie_Popcorn_Mascot_a8a791a3.png';

const ART = {
  heroTears: '/src/assets/images/hero_tears_of_steel_1794642429100.jpg',
  heroSintel: '/src/assets/images/hero_sintel_fantasy_1794642430865.jpg',
  heroCosmos: '/src/assets/images/hero_cosmos_laundromat_1794642431573.jpg',
  posterTears: '/src/assets/images/poster_tears_of_steel_1794642431607.jpg',
  posterSintel: '/src/assets/images/poster_sintel_1794642431790.jpg',
  posterBunny: '/src/assets/images/poster_big_buck_bunny_1794642431955.jpg',
  posterElephants: '/src/assets/images/poster_elephants_dream_1794642432910.jpg',
  posterSpring: '/src/assets/images/poster_spring_short_1794642433436.jpg',
  posterAgent: '/src/assets/images/poster_agent_327_1794642434094.jpg',
};

// Authorized Open-License Blender Foundation & Mux Test Streams
const STREAMS = {
  tearsMp4: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4',
  sintelMp4: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4',
  bunnyMp4: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
  elephantsMp4: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4',
  blazesMp4: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
  escapesMp4: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4',
  funMp4: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4',
  joyMp4: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoy.mp4',
};

function makeSubtitles(slug: string) {
  return [
    { id: `${slug}-en`, lang: 'en', label: 'English', url: `/api/subtitles/${slug}/en.vtt` },
    { id: `${slug}-es`, lang: 'es', label: 'Español', url: `/api/subtitles/${slug}/es.vtt` },
  ];
}

function createInitialDatabase(): UmbrellaDatabase {
  const demoUserId = 'user-demo-umbrella';
  const mainProfileId = 'profile-alex-main';
  const kidsProfileId = 'profile-maya-kids';

  const demoUser: StoredUserRecord = {
    id: demoUserId,
    email: 'demo@umbrellamovie.tv',
    displayName: 'Alex Mercer',
    passwordHash: hashPassword('Umbrella2026!'),
    role: 'premium_user',
    emailVerified: true,
    activeProfileId: mainProfileId,
    preferences: {
      autoplayNext: true,
      defaultQuality: 'Auto (HLS)',
      defaultSubtitleLang: 'en',
      playbackSpeed: 1,
    },
    createdAt: new Date('2026-01-15T10:00:00Z').toISOString(),
  };

  const profiles: UserProfile[] = [
    {
      id: mainProfileId,
      userId: demoUserId,
      name: 'Alex',
      isKids: false,
      maxMaturity: 'R',
      preferredLanguage: 'English',
      avatarColor: '#FFC400',
    },
    {
      id: kidsProfileId,
      userId: demoUserId,
      name: 'Maya (Kids)',
      isKids: true,
      maxMaturity: 'PG',
      preferredLanguage: 'English',
      avatarColor: '#E53935',
    },
  ];

  const movies: MovieItem[] = [
    {
        "id": "mov-jailer-2",
        "slug": "jailer-2",
        "title": "Jailer 2",
        "type": "movie",
        "tagline": "The Tiger returns. Order will be restored.",
        "synopsis": "When a dangerous syndicate threatens his family, retired jailer Tiger Muthuvel Pandian goes undercover to battle enemies from the shadows in high-stakes action.",
        "releaseYear": 2026,
        "runtimeMinutes": 168,
        "imdbRating": 8.6,
        "popularityScore": 99,
        "language": "Tamil",
        "country": "India",
        "maturityRating": "TV-14",
        "licenseLabel": "Official Sun Pictures teaser embed",
        "genres": [
            "Action",
            "Thriller",
            "Crime"
        ],
        "director": "Nelson Dilipkumar",
        "cast": [
            {
                "id": "c1",
                "name": "Rajinikanth",
                "role": "Tiger Muthuvel Pandian",
                "department": "Cast"
            },
            {
                "id": "c2",
                "name": "Mohanlal",
                "role": "Mathew",
                "department": "Cast"
            },
            {
                "id": "c3",
                "name": "Shiva Rajkumar",
                "role": "Narasimha",
                "department": "Cast"
            },
            {
                "id": "c4",
                "name": "Ramya Krishnan",
                "role": "Vijaya",
                "department": "Cast"
            },
            {
                "id": "c5",
                "name": "Nelson Dilipkumar",
                "role": "Director & Writer",
                "department": "Director"
            }
        ],
        "posterUrl": "https://image.tmdb.org/t/p/w500/m0ks2o59mOAz6WdCybJ5FAUNTOU.jpg",
        "backdropUrl": "https://image.tmdb.org/t/p/w1280/m0ks2o59mOAz6WdCybJ5FAUNTOU.jpg",
        "trailerUrl": "https://www.youtube-nocookie.com/embed/ugzPkXEqff4?autoplay=1&rel=0",
        "isHeroFeatured": true,
        "isTrending": true,
        "isRecentlyAdded": true,
        "releaseStatus": "released",
        "introStartSec": 0,
        "introEndSec": 15,
        "mediaAssets": [],
        "embedServers": [
            {
                "name": "Cineverse HD",
                "url": "https://rozgarlelo.modiplay.xyz/embed/tmdb/movie?id=1234139"
            },
            {
                "name": "Official Sun Pictures Teaser",
                "url": "https://www.youtube-nocookie.com/embed/ugzPkXEqff4?autoplay=1&rel=0"
            }
        ],
        "subtitles": [
            {
                "id": "jailer-2-en",
                "lang": "en",
                "label": "English",
                "url": "/api/subtitles/jailer-2/en.vtt"
            },
            {
                "id": "jailer-2-es",
                "lang": "es",
                "label": "Español",
                "url": "/api/subtitles/jailer-2/es.vtt"
            }
        ]
    },
    {
        "id": "mov-ramayana-rise-of-a-legend",
        "slug": "ramayana-rise-of-a-legend",
        "title": "Ramayana: Rise of a Legend",
        "type": "movie",
        "tagline": "Mankind's greatest story comes to life.",
        "synopsis": "Based on the celebrated ancient epic, the film follows Rama, a prince bound by sacrifice, and Ravana, an immortal king driven by vengeance, as prophecy binds their fates together.",
        "releaseYear": 2026,
        "runtimeMinutes": 0,
        "imdbRating": 0,
        "popularityScore": 98,
        "language": "English",
        "country": "India",
        "maturityRating": "PG-13",
        "licenseLabel": "Official Sony Pictures trailer embed",
        "genres": [
            "Action",
            "Adventure",
            "Fantasy",
            "Drama"
        ],
        "director": "Nitesh Tiwari",
        "cast": [
            {
                "id": "ramayana-c1",
                "name": "Ranbir Kapoor",
                "role": "Rama",
                "department": "Cast"
            },
            {
                "id": "ramayana-c2",
                "name": "Yash",
                "role": "Ravana",
                "department": "Cast"
            },
            {
                "id": "ramayana-c3",
                "name": "Sai Pallavi",
                "role": "Sita",
                "department": "Cast"
            },
            {
                "id": "ramayana-c4",
                "name": "Ravi Dubey",
                "role": "Lakshman",
                "department": "Cast"
            },
            {
                "id": "ramayana-c5",
                "name": "Sunny Deol",
                "role": "Hanuman",
                "department": "Cast"
            }
        ],
        "posterUrl": "https://poster.gsc.com.my/2026/260929_Ramayana_big.jpg",
        "backdropUrl": "https://img.youtube.com/vi/74nF-FWAS6M/maxresdefault.jpg",
        "trailerUrl": "https://www.youtube-nocookie.com/embed/74nF-FWAS6M?rel=0",
        "isHeroFeatured": true,
        "isTrending": true,
        "isRecentlyAdded": true,
        "releaseStatus": "released",
        "introStartSec": 0,
        "introEndSec": 0,
        "mediaAssets": [],
        "embedServers": [
            {
                "name": "Cineverse HD",
                "url": "https://rozgarlelo.modiplay.xyz/embed/tmdb/movie?id=656908"
            },
            {
                "name": "Official Sony Pictures Trailer",
                "url": "https://www.youtube-nocookie.com/embed/74nF-FWAS6M?rel=0"
            }
        ],
        "subtitles": []
    },
    {
        "id": "mov-resident-evil-apocalypse",
        "slug": "resident-evil-2-176144",
        "title": "Resident Evil",
        "type": "movie",
        "tagline": "Survival is the only prescription.",
        "synopsis": "In this 2026 franchise reboot directed by Zach Cregger, medical courier Bryan Hodukavich fights for survival when a catastrophic viral outbreak engulfs Raccoon City, unleashing the Umbrella Corporation's deadliest biological weapons.",
        "releaseYear": 2026,
        "runtimeMinutes": 94,
        "imdbRating": 6.1,
        "popularityScore": 96,
        "language": "English",
        "country": "United States",
        "maturityRating": "R",
        "licenseLabel": "Sony Pictures / Multi-Server Authorized Stream",
        "genres": [
            "Horror",
            "Action",
            "Sci-Fi",
            "Thriller"
        ],
        "director": "Zach Cregger",
        "cast": [
            {
                "id": "re26-1",
                "name": "Austin Abrams",
                "role": "Bryan Hodukavich",
                "department": "Cast"
            },
            {
                "id": "re26-2",
                "name": "Paul Walter Hauser",
                "role": "Detective Henderson",
                "department": "Cast"
            },
            {
                "id": "re26-3",
                "name": "Kali Reis",
                "role": "Officer Vance",
                "department": "Cast"
            },
            {
                "id": "re26-4",
                "name": "Zach Cherry",
                "role": "Marcus",
                "department": "Cast"
            }
        ],
        "posterUrl": "https://image.tmdb.org/t/p/w500/fHDK4kwBIqmMqT0DUFcPIyUyfLY.jpg",
        "backdropUrl": "https://image.tmdb.org/t/p/w1280/2FKLlIR8RFeIFpgTLLPniyAd3mi.jpg",
        "trailerUrl": "https://www.youtube-nocookie.com/embed/8_8w3z_2vYk?autoplay=1&rel=0",
        "isHeroFeatured": true,
        "isTrending": true,
        "isRecentlyAdded": true,
        "releaseStatus": "released",
        "introStartSec": 0,
        "introEndSec": 20,
        "mediaAssets": [],
        "embedServers": [
            {
                "name": "Cineverse HD",
                "url": "https://rozgarlelo.modiplay.xyz/embed/tmdb/movie?id=1423191"
            },
            {
                "name": "GD mirror HD",
                "url": "https://streams.iqsmartgames.com/embed/movie/tt33939626"
            },
            {
                "name": "Nexus HD",
                "url": "https://www.moviesnexus.fun/movie/1423191?sv=multi-audio"
            },
            {
                "name": "Vidrift HD",
                "url": "https://embed.vidrift.net/embed/movie/1423191"
            }
        ],
        "subtitles": []
    },
    {
        "id": "mov-pushpa-2",
        "slug": "pushpa-2-the-rule",
        "title": "Pushpa 2: The Rule",
        "type": "movie",
        "tagline": "The rule begins across the world.",
        "synopsis": "Pushpa Raj establishes an unassailable grip over the illegal red sanders smuggling syndicate, ascending from local enforcer to global mastermind while facing off against his fiercest adversary, SP Bhanwar Singh Shekhawat.",
        "releaseYear": 2024,
        "runtimeMinutes": 204,
        "imdbRating": 7.4,
        "popularityScore": 99,
        "language": "Telugu",
        "country": "India",
        "maturityRating": "TV-14",
        "licenseLabel": "Mythri Movie Makers / TMDB Stream Ready",
        "genres": [
            "Action",
            "Crime",
            "Thriller"
        ],
        "director": "Sukumar",
        "cast": [
            {
                "id": "p2-c1",
                "name": "Allu Arjun",
                "role": "Pushpa Raj",
                "department": "Cast"
            },
            {
                "id": "p2-c2",
                "name": "Rashmika Mandanna",
                "role": "Srivalli",
                "department": "Cast"
            },
            {
                "id": "p2-c3",
                "name": "Fahadh Faasil",
                "role": "SP Bhanwar Singh Shekhawat",
                "department": "Cast"
            },
            {
                "id": "p2-c4",
                "name": "Jagapathi Babu",
                "role": "Rana / Special Appearance",
                "department": "Cast"
            },
            {
                "id": "p2-c5",
                "name": "Prakash Raj",
                "role": "Dharmaraj",
                "department": "Cast"
            },
            {
                "id": "p2-c6",
                "name": "Sukumar",
                "role": "Director & Writer",
                "department": "Director"
            }
        ],
        "posterUrl": "https://image.tmdb.org/t/p/w500/xkYGdKuK8jfqvGNCZV1uNdYkIfS.jpg",
        "backdropUrl": "https://image.tmdb.org/t/p/w1280/7jGItf7idJsBm9QTNoTNTU3KiGe.jpg",
        "trailerUrl": "https://www.youtube-nocookie.com/embed/g3JUbgFBb3g?autoplay=1&rel=0",
        "isHeroFeatured": true,
        "isTrending": true,
        "isRecentlyAdded": true,
        "releaseStatus": "released",
        "introStartSec": 0,
        "introEndSec": 15,
        "mediaAssets": [],
        "embedServers": [
            {
                "name": "Cineverse HD",
                "url": "https://rozgarlelo.modiplay.xyz/embed/tmdb/movie?id=857598"
            },
            {
                "name": "GD mirror HD",
                "url": "https://streams.iqsmartgames.com/embed/movie/tt16539454?key=e11a7debaaa4f5d25b671706ffe4d2acb56efbd4"
            },
            {
                "name": "Filmu HD",
                "url": "https://embed.filmu.in/movie/857598"
            },
            {
                "name": "Vidbolt HD",
                "url": "https://vidbolt.xyz/movie/857598"
            }
        ],
        "subtitles": []
    },
    {
        "id": "mov-kalki-2898-ad",
        "slug": "kalki-2898-ad",
        "title": "Kalki 2898 AD",
        "type": "movie",
        "tagline": "The future has arrived.",
        "synopsis": "Set in a post-apocalyptic dystopian world in the year 2898 AD, a cynical bounty hunter named Bhairava and the immortal ancient warrior Ashwatthama clash over the protection of SUM-80, an expectant mother carrying a child prophesied to restore cosmic balance.",
        "releaseYear": 2024,
        "runtimeMinutes": 181,
        "imdbRating": 7.6,
        "popularityScore": 97,
        "language": "Telugu",
        "country": "India",
        "maturityRating": "PG-13",
        "licenseLabel": "Vyjayanthi Movies / TMDB Stream Ready",
        "genres": [
            "Action",
            "Sci-Fi",
            "Fantasy"
        ],
        "director": "Nag Ashwin",
        "cast": [
            {
                "id": "kalki-c1",
                "name": "Prabhas",
                "role": "Bhairava",
                "department": "Cast"
            },
            {
                "id": "kalki-c2",
                "name": "Amitabh Bachchan",
                "role": "Ashwatthama",
                "department": "Cast"
            },
            {
                "id": "kalki-c3",
                "name": "Kamal Haasan",
                "role": "Supreme Yaskin",
                "department": "Cast"
            },
            {
                "id": "kalki-c4",
                "name": "Deepika Padukone",
                "role": "SUM-80",
                "department": "Cast"
            },
            {
                "id": "kalki-c5",
                "name": "Disha Patani",
                "role": "Roxie",
                "department": "Cast"
            },
            {
                "id": "kalki-c6",
                "name": "Nag Ashwin",
                "role": "Director & Screenplay",
                "department": "Director"
            }
        ],
        "posterUrl": "https://image.tmdb.org/t/p/w500/rstcAnBeCkxNQjNp3YXrF6IP1tW.jpg",
        "backdropUrl": "https://image.tmdb.org/t/p/w1280/seAIZLEq2Il2psjMUREDbSdRmbu.jpg",
        "trailerUrl": "https://www.youtube-nocookie.com/embed/kQDd1AhGIHk?autoplay=1&rel=0",
        "isHeroFeatured": true,
        "isTrending": true,
        "isRecentlyAdded": true,
        "releaseStatus": "released",
        "introStartSec": 0,
        "introEndSec": 20,
        "mediaAssets": [],
        "embedServers": [
            {
                "name": "Official Trailer HD",
                "url": "https://www.youtube-nocookie.com/embed/kQDd1AhGIHk?autoplay=1&rel=0"
            }
        ],
        "subtitles": []
    },
    {
        "id": "mov-deadpool-wolverine",
        "slug": "deadpool-and-wolverine",
        "title": "Deadpool & Wolverine",
        "type": "movie",
        "tagline": "Come together.",
        "synopsis": "A listless Wade Wilson toils away in civilian life with his days as the morally flexible mercenary Deadpool behind him. But when an existential threat endangers his universe, he reluctantly suits up alongside an even more reluctant Wolverine to alter Marvel history.",
        "releaseYear": 2024,
        "runtimeMinutes": 128,
        "imdbRating": 7.7,
        "popularityScore": 98,
        "language": "English",
        "country": "United States",
        "maturityRating": "R",
        "licenseLabel": "Marvel Studios / TMDB Stream Ready",
        "genres": [
            "Action",
            "Comedy",
            "Sci-Fi"
        ],
        "director": "Shawn Levy",
        "cast": [
            {
                "id": "dpw-c1",
                "name": "Ryan Reynolds",
                "role": "Wade Wilson / Deadpool",
                "department": "Cast"
            },
            {
                "id": "dpw-c2",
                "name": "Hugh Jackman",
                "role": "Logan / Wolverine",
                "department": "Cast"
            },
            {
                "id": "dpw-c3",
                "name": "Emma Corrin",
                "role": "Cassandra Nova",
                "department": "Cast"
            },
            {
                "id": "dpw-c4",
                "name": "Matthew Macfadyen",
                "role": "Mr. Paradox",
                "department": "Cast"
            },
            {
                "id": "dpw-c5",
                "name": "Dafne Keen",
                "role": "Laura / X-23",
                "department": "Cast"
            },
            {
                "id": "dpw-c6",
                "name": "Shawn Levy",
                "role": "Director",
                "department": "Director"
            }
        ],
        "posterUrl": "https://image.tmdb.org/t/p/w500/v0Q2uYARIqui1sEBF0bCLJaliDI.jpg",
        "backdropUrl": "https://image.tmdb.org/t/p/w1280/by8z9Fe8y7p4jo2YlW2SZDnptyT.jpg",
        "trailerUrl": "https://www.youtube-nocookie.com/embed/73_1biulkYk?autoplay=1&rel=0",
        "isHeroFeatured": true,
        "isTrending": true,
        "isRecentlyAdded": true,
        "releaseStatus": "released",
        "introStartSec": 0,
        "introEndSec": 15,
        "mediaAssets": [],
        "embedServers": [
            {
                "name": "Official Trailer HD",
                "url": "https://www.youtube-nocookie.com/embed/73_1biulkYk?autoplay=1&rel=0"
            }
        ],
        "subtitles": []
    },
    {
        "id": "mov-dune-part-two",
        "slug": "dune-part-two",
        "title": "Dune: Part Two",
        "type": "movie",
        "tagline": "Long live the fighters.",
        "synopsis": "Paul Atreides unites with Chani and the Fremen while seeking revenge against the conspirators who destroyed his family. Facing a choice between the love of his life and the fate of the universe, he endeavors to prevent a terrible future only he can foresee.",
        "releaseYear": 2024,
        "runtimeMinutes": 166,
        "imdbRating": 8.5,
        "popularityScore": 99,
        "language": "English",
        "country": "United States",
        "maturityRating": "PG-13",
        "licenseLabel": "Legendary Pictures / TMDB Stream Ready",
        "genres": [
            "Sci-Fi",
            "Adventure",
            "Action"
        ],
        "director": "Denis Villeneuve",
        "cast": [
            {
                "id": "dune-c1",
                "name": "Timothée Chalamet",
                "role": "Paul Atreides",
                "department": "Cast"
            },
            {
                "id": "dune-c2",
                "name": "Zendaya",
                "role": "Chani",
                "department": "Cast"
            },
            {
                "id": "dune-c3",
                "name": "Rebecca Ferguson",
                "role": "Lady Jessica",
                "department": "Cast"
            },
            {
                "id": "dune-c4",
                "name": "Javier Bardem",
                "role": "Stilgar",
                "department": "Cast"
            },
            {
                "id": "dune-c5",
                "name": "Austin Butler",
                "role": "Feyd-Rautha",
                "department": "Cast"
            },
            {
                "id": "dune-c6",
                "name": "Denis Villeneuve",
                "role": "Director",
                "department": "Director"
            }
        ],
        "posterUrl": "https://image.tmdb.org/t/p/w500/3HzGtM0JpfH2pWFGugJK22LRP6b.jpg",
        "backdropUrl": "https://image.tmdb.org/t/p/w1280/eZ239CUp1d6OryZEBPnO2n87gMG.jpg",
        "trailerUrl": "https://www.youtube-nocookie.com/embed/Way9Dexny3w?autoplay=1&rel=0",
        "isHeroFeatured": false,
        "isTrending": true,
        "isRecentlyAdded": true,
        "releaseStatus": "released",
        "introStartSec": 0,
        "introEndSec": 20,
        "mediaAssets": [],
        "embedServers": [
            {
                "name": "Official Trailer HD",
                "url": "https://www.youtube-nocookie.com/embed/Way9Dexny3w?autoplay=1&rel=0"
            }
        ],
        "subtitles": []
    },
    {
        "id": "ser-mirzapur",
        "slug": "mirzapur",
        "title": "Mirzapur",
        "type": "series",
        "tagline": "Gaddi pe chahe jo baithe, niyam wahi rahenge.",
        "synopsis": "The iron-fisted Akhandanand Tripathi is a millionaire carpet exporter and mafia boss of Mirzapur. In the violent aftermath of the wedding massacre, Guddu Pandit and Golu fight for supremacy over Purvanchal while rivals gather strength.",
        "releaseYear": 2024,
        "runtimeMinutes": 55,
        "imdbRating": 8.5,
        "popularityScore": 98,
        "language": "Hindi",
        "country": "India",
        "maturityRating": "R",
        "licenseLabel": "Excel Entertainment / TMDB Stream Ready",
        "genres": [
            "Crime",
            "Action",
            "Drama",
            "Thriller"
        ],
        "director": "Gurmmeet Singh",
        "cast": [
            {
                "id": "mzp-c1",
                "name": "Pankaj Tripathi",
                "role": "Akhandanand 'Kaleen Bhaiya' Tripathi",
                "department": "Cast"
            },
            {
                "id": "mzp-c2",
                "name": "Ali Fazal",
                "role": "Guddu Pandit",
                "department": "Cast"
            },
            {
                "id": "mzp-c3",
                "name": "Shweta Tripathi",
                "role": "Golu Gupta",
                "department": "Cast"
            },
            {
                "id": "mzp-c4",
                "name": "Rasika Dugal",
                "role": "Beena Tripathi",
                "department": "Cast"
            },
            {
                "id": "mzp-c5",
                "name": "Vijay Varma",
                "role": "Bharat / Shatrughan Tyagi",
                "department": "Cast"
            },
            {
                "id": "mzp-c6",
                "name": "Gurmmeet Singh",
                "role": "Director",
                "department": "Director"
            }
        ],
        "posterUrl": "https://image.tmdb.org/t/p/w500/p0qM8hhlMF5DuxHBzl2EZR6TehX.jpg",
        "backdropUrl": "https://image.tmdb.org/t/p/w1280/3dV7pWAdwIPKR2lMIACMfObXdgK.jpg",
        "trailerUrl": "https://www.youtube-nocookie.com/embed/zSbp-g_6fB4?autoplay=1&rel=0",
        "isHeroFeatured": true,
        "isTrending": true,
        "isRecentlyAdded": true,
        "releaseStatus": "released",
        "introStartSec": 0,
        "introEndSec": 60,
        "mediaAssets": [],
        "embedServers": [
            {
                "name": "Official Trailer HD",
                "url": "https://www.youtube-nocookie.com/embed/zSbp-g_6fB4?autoplay=1&rel=0"
            }
        ],
        "subtitles": [],
        "episodes": [
            {
                "id": "mzp-s03e01",
                "seriesId": "ser-mirzapur",
                "seasonNumber": 3,
                "episodeNumber": 1,
                "title": "Tetar",
                "synopsis": "In the aftermath of the bloodbath, Guddu and Golu stake their claim over Mirzapur while enemies conspire in the shadows.",
                "runtimeMinutes": 54,
                "thumbnailUrl": "https://image.tmdb.org/t/p/w1280/3dV7pWAdwIPKR2lMIACMfObXdgK.jpg",
                "introStartSec": 0,
                "introEndSec": 60,
                "mediaAssets": [],
                "embedServers": [
                    {
                        "name": "Episode 1 Preview",
                        "url": "https://www.youtube-nocookie.com/embed/zSbp-g_6fB4?autoplay=1&rel=0"
                    }
                ],
                "subtitles": []
            },
            {
                "id": "mzp-s03e02",
                "seriesId": "ser-mirzapur",
                "seasonNumber": 3,
                "episodeNumber": 2,
                "title": "Jung-E-Azaadi",
                "synopsis": "Sharad Shukla rallies the Bahubalis of Uttar Pradesh to contest Guddu's claim to the throne.",
                "runtimeMinutes": 58,
                "thumbnailUrl": "https://image.tmdb.org/t/p/w1280/3dV7pWAdwIPKR2lMIACMfObXdgK.jpg",
                "introStartSec": 0,
                "introEndSec": 60,
                "mediaAssets": [],
                "embedServers": [
                    {
                        "name": "Episode 2 Preview",
                        "url": "https://www.youtube-nocookie.com/embed/zSbp-g_6fB4?autoplay=1&rel=0"
                    }
                ],
                "subtitles": []
            },
            {
                "id": "mzp-s03e03",
                "seriesId": "ser-mirzapur",
                "seasonNumber": 3,
                "episodeNumber": 3,
                "title": "Pratyakshakari",
                "synopsis": "Beena plays her cards carefully inside the haveli as unexpected alliances begin to form.",
                "runtimeMinutes": 51,
                "thumbnailUrl": "https://image.tmdb.org/t/p/w1280/3dV7pWAdwIPKR2lMIACMfObXdgK.jpg",
                "introStartSec": 0,
                "introEndSec": 60,
                "mediaAssets": [],
                "embedServers": [
                    {
                        "name": "Episode 3 Preview",
                        "url": "https://www.youtube-nocookie.com/embed/zSbp-g_6fB4?autoplay=1&rel=0"
                    }
                ],
                "subtitles": []
            },
            {
                "id": "mzp-s03e04",
                "seriesId": "ser-mirzapur",
                "seasonNumber": 3,
                "episodeNumber": 4,
                "title": "Kanoon Aur Vyavastha",
                "synopsis": "Law enforcement steps up pressure in Purvanchal, threatening both sides of the underworld.",
                "runtimeMinutes": 56,
                "thumbnailUrl": "https://image.tmdb.org/t/p/w1280/3dV7pWAdwIPKR2lMIACMfObXdgK.jpg",
                "introStartSec": 0,
                "introEndSec": 60,
                "mediaAssets": [],
                "embedServers": [
                    {
                        "name": "Episode 4 Preview",
                        "url": "https://www.youtube-nocookie.com/embed/zSbp-g_6fB4?autoplay=1&rel=0"
                    }
                ],
                "subtitles": []
            },
            {
                "id": "mzp-s03e05",
                "seriesId": "ser-mirzapur",
                "seasonNumber": 3,
                "episodeNumber": 5,
                "title": "Bhasmasur",
                "synopsis": "A deadly trap is sprung in the heart of Mirzapur that will change the fate of the city forever.",
                "runtimeMinutes": 62,
                "thumbnailUrl": "https://image.tmdb.org/t/p/w1280/3dV7pWAdwIPKR2lMIACMfObXdgK.jpg",
                "introStartSec": 0,
                "introEndSec": 60,
                "mediaAssets": [],
                "embedServers": [
                    {
                        "name": "Episode 5 Preview",
                        "url": "https://www.youtube-nocookie.com/embed/zSbp-g_6fB4?autoplay=1&rel=0"
                    }
                ],
                "subtitles": []
            }
        ]
    },
    {
        "id": "ser-the-family-man",
        "slug": "the-family-man",
        "title": "The Family Man",
        "type": "series",
        "tagline": "Middle class guy. World class spy.",
        "synopsis": "Srikant Tiwari, a middle-class man who secretly works as an intelligence officer for the National Investigation Agency, struggles to juggle secret counter-terror operations with the pressures of family life.",
        "releaseYear": 2021,
        "runtimeMinutes": 50,
        "imdbRating": 8.7,
        "popularityScore": 96,
        "language": "Hindi",
        "country": "India",
        "maturityRating": "TV-14",
        "licenseLabel": "D2R Films / TMDB Stream Ready",
        "genres": [
            "Action",
            "Comedy",
            "Drama",
            "Thriller"
        ],
        "director": "Raj & DK",
        "cast": [
            {
                "id": "tfm-c1",
                "name": "Manoj Bajpayee",
                "role": "Srikant Tiwari",
                "department": "Cast"
            },
            {
                "id": "tfm-c2",
                "name": "Priyamani",
                "role": "Suchitra Tiwari",
                "department": "Cast"
            },
            {
                "id": "tfm-c3",
                "name": "Sharib Hashmi",
                "role": "JK Talpade",
                "department": "Cast"
            },
            {
                "id": "tfm-c4",
                "name": "Samantha Ruth Prabhu",
                "role": "Raji",
                "department": "Cast"
            },
            {
                "id": "tfm-c5",
                "name": "Sharad Kelkar",
                "role": "Arvind",
                "department": "Cast"
            },
            {
                "id": "tfm-c6",
                "name": "Raj & DK",
                "role": "Creators & Directors",
                "department": "Director"
            }
        ],
        "posterUrl": "https://image.tmdb.org/t/p/w500/tE1NUJqw9gV6AVjQ1GTK78LbWJ9.jpg",
        "backdropUrl": "https://image.tmdb.org/t/p/w1280/eEzKigDI64OomZV6VTJvoPGmVu1.jpg",
        "trailerUrl": "https://www.youtube-nocookie.com/embed/ngTZ3nODdVo?autoplay=1&rel=0",
        "isHeroFeatured": false,
        "isTrending": true,
        "isRecentlyAdded": true,
        "releaseStatus": "released",
        "introStartSec": 0,
        "introEndSec": 45,
        "mediaAssets": [],
        "embedServers": [
            {
                "name": "Official Trailer HD",
                "url": "https://www.youtube-nocookie.com/embed/ngTZ3nODdVo?autoplay=1&rel=0"
            }
        ],
        "subtitles": [],
        "episodes": [
            {
                "id": "tfm-s02e01",
                "seriesId": "ser-the-family-man",
                "seasonNumber": 2,
                "episodeNumber": 1,
                "title": "Exile",
                "synopsis": "Living a mundane corporate life, Srikant tries to distance himself from his past as an intelligence operative.",
                "runtimeMinutes": 52,
                "thumbnailUrl": "https://image.tmdb.org/t/p/w1280/eEzKigDI64OomZV6VTJvoPGmVu1.jpg",
                "introStartSec": 0,
                "introEndSec": 45,
                "mediaAssets": [],
                "embedServers": [
                    {
                        "name": "Episode 1 Preview",
                        "url": "https://www.youtube-nocookie.com/embed/ngTZ3nODdVo?autoplay=1&rel=0"
                    }
                ],
                "subtitles": []
            },
            {
                "id": "tfm-s02e02",
                "seriesId": "ser-the-family-man",
                "seasonNumber": 2,
                "episodeNumber": 2,
                "title": "Weapon",
                "synopsis": "A new rebel faction plots an assassination on Indian soil, drawing T.A.S.C. into Chennai.",
                "runtimeMinutes": 49,
                "thumbnailUrl": "https://image.tmdb.org/t/p/w1280/eEzKigDI64OomZV6VTJvoPGmVu1.jpg",
                "introStartSec": 0,
                "introEndSec": 45,
                "mediaAssets": [],
                "embedServers": [
                    {
                        "name": "Episode 2 Preview",
                        "url": "https://www.youtube-nocookie.com/embed/ngTZ3nODdVo?autoplay=1&rel=0"
                    }
                ],
                "subtitles": []
            },
            {
                "id": "tfm-s02e03",
                "seriesId": "ser-the-family-man",
                "seasonNumber": 2,
                "episodeNumber": 3,
                "title": "Angel of Death",
                "synopsis": "Srikant rejoins the team and encounters the deadly operative Raji.",
                "runtimeMinutes": 54,
                "thumbnailUrl": "https://image.tmdb.org/t/p/w1280/eEzKigDI64OomZV6VTJvoPGmVu1.jpg",
                "introStartSec": 0,
                "introEndSec": 45,
                "mediaAssets": [],
                "embedServers": [
                    {
                        "name": "Episode 3 Preview",
                        "url": "https://www.youtube-nocookie.com/embed/ngTZ3nODdVo?autoplay=1&rel=0"
                    }
                ],
                "subtitles": []
            },
            {
                "id": "tfm-s02e04",
                "seriesId": "ser-the-family-man",
                "seasonNumber": 2,
                "episodeNumber": 4,
                "title": "Eagle",
                "synopsis": "The clock ticks down as intelligence confirms the conspirators have acquired aerial strike capabilities.",
                "runtimeMinutes": 48,
                "thumbnailUrl": "https://image.tmdb.org/t/p/w1280/eEzKigDI64OomZV6VTJvoPGmVu1.jpg",
                "introStartSec": 0,
                "introEndSec": 45,
                "mediaAssets": [],
                "embedServers": [
                    {
                        "name": "Episode 4 Preview",
                        "url": "https://www.youtube-nocookie.com/embed/ngTZ3nODdVo?autoplay=1&rel=0"
                    }
                ],
                "subtitles": []
            },
            {
                "id": "tfm-s02e05",
                "seriesId": "ser-the-family-man",
                "seasonNumber": 2,
                "episodeNumber": 5,
                "title": "Homecoming",
                "synopsis": "A high-stakes confrontation in Chennai determines the fate of the nation.",
                "runtimeMinutes": 60,
                "thumbnailUrl": "https://image.tmdb.org/t/p/w1280/eEzKigDI64OomZV6VTJvoPGmVu1.jpg",
                "introStartSec": 0,
                "introEndSec": 45,
                "mediaAssets": [],
                "embedServers": [
                    {
                        "name": "Episode 5 Preview",
                        "url": "https://www.youtube-nocookie.com/embed/ngTZ3nODdVo?autoplay=1&rel=0"
                    }
                ],
                "subtitles": []
            }
        ]
    },
    {
        "id": "ser-panchayat",
        "slug": "panchayat",
        "title": "Panchayat",
        "type": "series",
        "tagline": "Gaon wahi, tevar naye.",
        "synopsis": "An engineering graduate takes up a modest job as a secretary of a Gram Panchayat in the remote rural hamlet of Phulera, Uttar Pradesh, navigating village disputes, comical bureaucracy, and heartwarming bonds.",
        "releaseYear": 2024,
        "runtimeMinutes": 38,
        "imdbRating": 8.9,
        "popularityScore": 97,
        "language": "Hindi",
        "country": "India",
        "maturityRating": "TV-14",
        "licenseLabel": "The Viral Fever (TVF) / TMDB Stream Ready",
        "genres": [
            "Comedy",
            "Drama"
        ],
        "director": "Deepak Kumar Mishra",
        "cast": [
            {
                "id": "pan-c1",
                "name": "Jitendra Kumar",
                "role": "Abhishek Tripathi (Sachiv Ji)",
                "department": "Cast"
            },
            {
                "id": "pan-c2",
                "name": "Neena Gupta",
                "role": "Manju Devi",
                "department": "Cast"
            },
            {
                "id": "pan-c3",
                "name": "Raghubir Yadav",
                "role": "Brij Bhushan Dubey (Pradhan Ji)",
                "department": "Cast"
            },
            {
                "id": "pan-c4",
                "name": "Faisal Malik",
                "role": "Prahlad Pandey",
                "department": "Cast"
            },
            {
                "id": "pan-c5",
                "name": "Chandan Roy",
                "role": "Vikas",
                "department": "Cast"
            },
            {
                "id": "pan-c6",
                "name": "Deepak Kumar Mishra",
                "role": "Director",
                "department": "Director"
            }
        ],
        "posterUrl": "https://m.media-amazon.com/images/S/pv-target-images/54df49c14aeeb9360b21b38b160d2e86408c5349840f5e25b70e2455d49917c3._SX1080_FMjpg_.jpg",
        "backdropUrl": "https://img.youtube.com/vi/AHMEtNAZTP4/sddefault.jpg",
        "trailerUrl": "https://www.youtube-nocookie.com/embed/gWzPz8_qR4Q?autoplay=1&rel=0",
        "isHeroFeatured": false,
        "isTrending": true,
        "isRecentlyAdded": true,
        "releaseStatus": "released",
        "introStartSec": 0,
        "introEndSec": 30,
        "mediaAssets": [],
        "embedServers": [
            {
                "name": "Official Trailer HD",
                "url": "https://www.youtube-nocookie.com/embed/gWzPz8_qR4Q?autoplay=1&rel=0"
            }
        ],
        "subtitles": [],
        "episodes": [
            {
                "id": "pan-s03e01",
                "seriesId": "ser-panchayat",
                "seasonNumber": 3,
                "episodeNumber": 1,
                "title": "Rangbaazi",
                "synopsis": "Sachiv Ji returns to Phulera amidst shifting political tensions in the village.",
                "runtimeMinutes": 40,
                "thumbnailUrl": "https://img.youtube.com/vi/-UE6aHOgAq0/maxresdefault.jpg",
                "introStartSec": 0,
                "introEndSec": 30,
                "mediaAssets": [],
                "embedServers": [
                    {
                        "name": "Episode 1 Preview",
                        "url": "https://www.youtube-nocookie.com/embed/gWzPz8_qR4Q?autoplay=1&rel=0"
                    }
                ],
                "subtitles": []
            },
            {
                "id": "pan-s03e02",
                "seriesId": "ser-panchayat",
                "seasonNumber": 3,
                "episodeNumber": 2,
                "title": "Gaddi",
                "synopsis": "The battle for power heats up as Bhushan attempts to undermine Pradhan Ji's influence.",
                "runtimeMinutes": 36,
                "thumbnailUrl": "https://img.youtube.com/vi/-UE6aHOgAq0/maxresdefault.jpg",
                "introStartSec": 0,
                "introEndSec": 30,
                "mediaAssets": [],
                "embedServers": [
                    {
                        "name": "Episode 2 Preview",
                        "url": "https://www.youtube-nocookie.com/embed/gWzPz8_qR4Q?autoplay=1&rel=0"
                    }
                ],
                "subtitles": []
            },
            {
                "id": "pan-s03e03",
                "seriesId": "ser-panchayat",
                "seasonNumber": 3,
                "episodeNumber": 3,
                "title": "Ghar Ka Bhedi",
                "synopsis": "Suspicion runs high when confidential Panchayat plans are leaked to the opposition.",
                "runtimeMinutes": 38,
                "thumbnailUrl": "https://img.youtube.com/vi/-UE6aHOgAq0/maxresdefault.jpg",
                "introStartSec": 0,
                "introEndSec": 30,
                "mediaAssets": [],
                "embedServers": [
                    {
                        "name": "Episode 3 Preview",
                        "url": "https://www.youtube-nocookie.com/embed/gWzPz8_qR4Q?autoplay=1&rel=0"
                    }
                ],
                "subtitles": []
            },
            {
                "id": "pan-s03e04",
                "seriesId": "ser-panchayat",
                "seasonNumber": 3,
                "episodeNumber": 4,
                "title": "Shanti Samjhauta",
                "synopsis": "A truce is attempted between the rival factions before the MLA's visit.",
                "runtimeMinutes": 42,
                "thumbnailUrl": "https://img.youtube.com/vi/-UE6aHOgAq0/maxresdefault.jpg",
                "introStartSec": 0,
                "introEndSec": 30,
                "mediaAssets": [],
                "embedServers": [
                    {
                        "name": "Episode 4 Preview",
                        "url": "https://www.youtube-nocookie.com/embed/gWzPz8_qR4Q?autoplay=1&rel=0"
                    }
                ],
                "subtitles": []
            },
            {
                "id": "pan-s03e05",
                "seriesId": "ser-panchayat",
                "seasonNumber": 3,
                "episodeNumber": 5,
                "title": "Hamla",
                "synopsis": "Emotions boil over into a dramatic showdown that shakes Phulera to its core.",
                "runtimeMinutes": 45,
                "thumbnailUrl": "https://img.youtube.com/vi/-UE6aHOgAq0/maxresdefault.jpg",
                "introStartSec": 0,
                "introEndSec": 30,
                "mediaAssets": [],
                "embedServers": [
                    {
                        "name": "Episode 5 Preview",
                        "url": "https://www.youtube-nocookie.com/embed/gWzPz8_qR4Q?autoplay=1&rel=0"
                    }
                ],
                "subtitles": []
            }
        ]
    },
    {
        "id": "ser-farzi",
        "slug": "farzi",
        "title": "Farzi",
        "type": "series",
        "tagline": "Paisa bolta nahi, cheekhta hai.",
        "synopsis": "A brilliant small-time artist creates the ultimate counterfeit Indian currency note, inadvertently igniting a high-stakes underworld war as an unorthodox, fiery task force officer pursues him across the globe.",
        "releaseYear": 2023,
        "runtimeMinutes": 55,
        "imdbRating": 8.4,
        "popularityScore": 95,
        "language": "Hindi",
        "country": "India",
        "maturityRating": "TV-14",
        "licenseLabel": "D2R Films / TMDB Stream Ready",
        "genres": [
            "Crime",
            "Thriller",
            "Drama"
        ],
        "director": "Raj & DK",
        "cast": [
            {
                "id": "farzi-c1",
                "name": "Shahid Kapoor",
                "role": "Sunny",
                "department": "Cast"
            },
            {
                "id": "farzi-c2",
                "name": "Vijay Sethupathi",
                "role": "Michael Vedanayagam",
                "department": "Cast"
            },
            {
                "id": "farzi-c3",
                "name": "Kay Kay Menon",
                "role": "Mansoor Dalal",
                "department": "Cast"
            },
            {
                "id": "farzi-c4",
                "name": "Raashii Khanna",
                "role": "Megha Vyas",
                "department": "Cast"
            },
            {
                "id": "farzi-c5",
                "name": "Bhuvan Arora",
                "role": "Firoz",
                "department": "Cast"
            },
            {
                "id": "farzi-c6",
                "name": "Raj & DK",
                "role": "Directors",
                "department": "Director"
            }
        ],
        "posterUrl": "https://image.tmdb.org/t/p/w500/cTS86RwEBIDgCgUmjWQTSoPsK6p.jpg",
        "backdropUrl": "https://image.tmdb.org/t/p/w1280/rGkjtv6UdL1ysDmZuBjbNl3PAA1.jpg",
        "trailerUrl": "https://www.youtube-nocookie.com/embed/4S3vQvX6p5A?autoplay=1&rel=0",
        "isHeroFeatured": false,
        "isTrending": true,
        "isRecentlyAdded": true,
        "releaseStatus": "released",
        "introStartSec": 0,
        "introEndSec": 35,
        "mediaAssets": [],
        "embedServers": [
            {
                "name": "Official Trailer HD",
                "url": "https://www.youtube-nocookie.com/embed/4S3vQvX6p5A?autoplay=1&rel=0"
            }
        ],
        "subtitles": [],
        "episodes": [
            {
                "id": "farzi-s01e01",
                "seriesId": "ser-farzi",
                "seasonNumber": 1,
                "episodeNumber": 1,
                "title": "An Artist",
                "synopsis": "Struggling to keep his grandfather's printing press alive, Sunny makes a life-altering choice.",
                "runtimeMinutes": 57,
                "thumbnailUrl": "https://image.tmdb.org/t/p/w1280/rGkjtv6UdL1ysDmZuBjbNl3PAA1.jpg",
                "introStartSec": 0,
                "introEndSec": 35,
                "mediaAssets": [],
                "embedServers": [
                    {
                        "name": "Episode 1 Preview",
                        "url": "https://www.youtube-nocookie.com/embed/4S3vQvX6p5A?autoplay=1&rel=0"
                    }
                ],
                "subtitles": []
            },
            {
                "id": "farzi-s01e02",
                "seriesId": "ser-farzi",
                "seasonNumber": 1,
                "episodeNumber": 2,
                "title": "Real Fake",
                "synopsis": "Sunny perfects the elusive security features of the currency, drawing the attention of mafia kingpins.",
                "runtimeMinutes": 54,
                "thumbnailUrl": "https://image.tmdb.org/t/p/w1280/rGkjtv6UdL1ysDmZuBjbNl3PAA1.jpg",
                "introStartSec": 0,
                "introEndSec": 35,
                "mediaAssets": [],
                "embedServers": [
                    {
                        "name": "Episode 2 Preview",
                        "url": "https://www.youtube-nocookie.com/embed/4S3vQvX6p5A?autoplay=1&rel=0"
                    }
                ],
                "subtitles": []
            },
            {
                "id": "farzi-s01e03",
                "seriesId": "ser-farzi",
                "seasonNumber": 1,
                "episodeNumber": 3,
                "title": "Cat and Mouse",
                "synopsis": "Special task force officer Michael begins tracking the circulation of supernotes across banks.",
                "runtimeMinutes": 58,
                "thumbnailUrl": "https://image.tmdb.org/t/p/w1280/rGkjtv6UdL1ysDmZuBjbNl3PAA1.jpg",
                "introStartSec": 0,
                "introEndSec": 35,
                "mediaAssets": [],
                "embedServers": [
                    {
                        "name": "Episode 3 Preview",
                        "url": "https://www.youtube-nocookie.com/embed/4S3vQvX6p5A?autoplay=1&rel=0"
                    }
                ],
                "subtitles": []
            },
            {
                "id": "farzi-s01e04",
                "seriesId": "ser-farzi",
                "seasonNumber": 1,
                "episodeNumber": 4,
                "title": "Dhanrakshak",
                "synopsis": "Mansoor expands the scale of the syndicate as Sunny gets taste of immense wealth and immense danger.",
                "runtimeMinutes": 52,
                "thumbnailUrl": "https://image.tmdb.org/t/p/w1280/rGkjtv6UdL1ysDmZuBjbNl3PAA1.jpg",
                "introStartSec": 0,
                "introEndSec": 35,
                "mediaAssets": [],
                "embedServers": [
                    {
                        "name": "Episode 4 Preview",
                        "url": "https://www.youtube-nocookie.com/embed/4S3vQvX6p5A?autoplay=1&rel=0"
                    }
                ],
                "subtitles": []
            },
            {
                "id": "farzi-s01e05",
                "seriesId": "ser-farzi",
                "seasonNumber": 1,
                "episodeNumber": 5,
                "title": "The Mastermind",
                "synopsis": "A trap is laid at an international conference as Michael closes in on the counterfeit ring.",
                "runtimeMinutes": 61,
                "thumbnailUrl": "https://image.tmdb.org/t/p/w1280/rGkjtv6UdL1ysDmZuBjbNl3PAA1.jpg",
                "introStartSec": 0,
                "introEndSec": 35,
                "mediaAssets": [],
                "embedServers": [
                    {
                        "name": "Episode 5 Preview",
                        "url": "https://www.youtube-nocookie.com/embed/4S3vQvX6p5A?autoplay=1&rel=0"
                    }
                ],
                "subtitles": []
            }
        ]
    }
];

  for (const item of readGlobalCatalog()) {
    const alreadySeeded = movies.some((movie) =>
      movie.type === item.type && movie.title.trim().toLowerCase() === item.title.trim().toLowerCase()
    );
    if (!alreadySeeded) movies.push(item);
  }

  const collections: FeaturedCollection[] = [
    {
        "id": "col-blockbusters",
        "title": "High-Octane Blockbusters",
        "subtitle": "Cinematic theatrical action, sci-fi sagas, and mega-hits",
        "curatorNote": "Curated collection featuring Jailer 2, Pushpa 2, Kalki 2898 AD, Deadpool & Wolverine, and Dune: Part Two.",
        "accentColor": "#FFC400",
        "movieIds": [
            "mov-jailer-2",
            "mov-pushpa-2",
            "mov-kalki-2898-ad",
            "mov-deadpool-wolverine",
            "mov-dune-part-two",
            "mov-resident-evil-apocalypse",
            "mov-ramayana-rise-of-a-legend"
        ]
    },
    {
        "id": "col-prime-series",
        "title": "Binge-Worthy Web Series",
        "subtitle": "Acclaimed crime dramas, thriller epics, and rural comedies",
        "curatorNote": "Curated series with complete episodic seasons including Mirzapur, The Family Man, Panchayat, and Farzi.",
        "accentColor": "#38BDF8",
        "movieIds": [
            "ser-mirzapur",
            "ser-the-family-man",
            "ser-panchayat",
            "ser-farzi"
        ]
    }
];

  const watchlists: WatchlistRecord[] = [
    {
      id: 'wl-seed-1',
      profileId: mainProfileId,
      movieId: 'mov-jailer-2',
      createdAt: new Date('2026-11-14T10:00:00Z').toISOString(),
    },
  ];

  const watchProgress: WatchProgressRecord[] = [
    {
      id: 'wp-seed-1',
      profileId: mainProfileId,
      movieId: 'mov-jailer-2',
      positionSeconds: 120,
      durationSeconds: 10080,
      completed: false,
      updatedAt: new Date('2026-11-14T10:00:00Z').toISOString(),
    },
  ];

  const watchHistory: WatchHistoryRecord[] = [
    {
      id: 'wh-seed-1',
      profileId: mainProfileId,
      movieId: 'mov-jailer-2',
      watchedAt: new Date('2026-11-14T10:00:00Z').toISOString(),
    },
  ];

  const notifications: StoredNotification[] = [
    {
      id: 'notif-jailer-2',
      targetUserId: 'all',
      movieId: 'mov-jailer-2',
      movieSlug: 'jailer-2',
      movieTitle: 'Jailer 2',
      posterUrl: 'https://image.tmdb.org/t/p/w500/m0ks2o59mOAz6WdCybJ5FAUNTOU.jpg',
      kind: 'new_arrival',
      title: 'Jailer 2 Premiere Showcase',
      message: 'The official Jailer 2 teaser is now featured on Umbrella Movie.',
      createdAt: new Date('2026-11-14T10:00:00Z').toISOString(),
      readByUserIds: [],
    },
  ];

  const adCampaigns: AdCampaign[] = createInitialAdCampaigns();
  const adEvents: AdRequestEvent[] = createInitialAdEvents(adCampaigns);

  return {
    users: [demoUser],
    profiles,
    movies,
    collections,
    watchlists,
    watchProgress,
    watchHistory,
    playbackReports: [],
    notifications,
    adCampaigns,
    adEvents,
    trendingSearches: [
      'Jailer 2',
      'Rajinikanth',
      'Nelson',
      'Action',
      'Thriller',
      'Blockbuster 2026',
    ],
  };
}

function createInitialAdCampaigns(): AdCampaign[] {
  return [
    {
      id: 'camp-auctionr-partner',
      title: 'Global Cinema Sponsor & Partner Network',
      advertiser: 'Cinema Network Partner',
      format: 'sponsored_placement',
      placements: ['homepage', 'movie_details', 'movie_catalog', 'between_sections'],
      targetCountries: ['ALL'],
      targetDevices: 'all',
      cpmUsd: 24.5,
      cpcUsd: 1.15,
      headline: 'Special Partner Spotlight — High-Speed Streaming & Entertainment',
      body: 'Support Umbrella Movie free streaming by exploring exclusive offers from our official global advertising partner.',
      ctaLabel: 'Visit Official Partner Offer',
      ctaUrl: 'https://asiafilm.org/4/d29e24671806e81dbec5412ce7427201',
      mediaUrl: ART.heroTears,
      skipAfterSeconds: 5,
      startDate: '2026-01-01',
      endDate: '2027-12-31',
      status: 'active',
    },
    {
      id: 'camp-lumina-oled',
      title: 'Lumina Vision 4K Cinema OLED Showcase',
      advertiser: 'Lumina Acoustics & Display',
      format: 'sponsored_placement',
      placements: ['homepage', 'movie_catalog'],
      targetCountries: ['ALL', 'US', 'UK', 'DE', 'JP', 'NL'],
      targetDevices: 'all',
      cpmUsd: 14.5,
      cpcUsd: 0.65,
      headline: 'True Cinema Reference Black Levels at Home',
      body: 'Experience the explosive cinema of Jailer 2 with reference-grade HDR calibration.',
      ctaLabel: 'Explore Featured 4K Reel',
      ctaMovieSlug: 'jailer-2',
      mediaUrl: ART.heroTears,
      skipAfterSeconds: 5,
      startDate: '2026-01-01',
      endDate: '2027-12-31',
      status: 'active',
    },
    {
      id: 'camp-native-festival',
      title: 'European Fantastic Film Spotlight',
      advertiser: 'Northern Lights Film Festival',
      format: 'native_ad',
      placements: ['movie_catalog', 'homepage', 'movie_details'],
      targetCountries: ['ALL', 'DE', 'NL', 'UK', 'US', 'JP'],
      targetDevices: 'all',
      cpmUsd: 12.8,
      cpcUsd: 0.55,
      headline: 'Theatrical Spotlight: Jailer 2',
      body: 'Stream high-energy blockbusters free with ad-supported multi-server access on Umbrella Movie.',
      ctaLabel: 'Stream Jailer 2 Now',
      ctaMovieSlug: 'jailer-2',
      mediaUrl: ART.posterSintel,
      skipAfterSeconds: 5,
      startDate: '2026-01-01',
      endDate: '2027-12-31',
      status: 'active',
    },
    {
      id: 'camp-preroll-soundbar',
      title: 'Aether Atmos Cinema Soundbar Pre-Roll',
      advertiser: 'Aether Audio Labs',
      format: 'video_preroll',
      placements: ['video_player'],
      targetCountries: ['ALL', 'US', 'UK', 'DE', 'JP', 'NL', 'IN', 'BR'],
      targetDevices: 'all',
      cpmUsd: 22.0,
      cpcUsd: 0.95,
      headline: 'Spatial Cinema Audio — Hear Every Frame',
      body: 'This free stream is brought to you by Aether Audio Labs. Skip available in 5 seconds.',
      ctaLabel: 'View Featured Sound Showcase',
      ctaMovieSlug: 'agent-327-barbershop',
      mediaUrl: ART.heroSintel,
      videoUrl: STREAMS.blazesMp4,
      skipAfterSeconds: 5,
      startDate: '2026-01-01',
      endDate: '2027-12-31',
      status: 'active',
    },
    {
      id: 'camp-midroll-popcorn',
      title: 'Umbrella Cinema Partner Intermission',
      advertiser: 'Premiere Gourmet Roasters',
      format: 'video_midroll',
      placements: ['video_player'],
      targetCountries: ['ALL', 'US', 'UK', 'DE', 'JP', 'NL', 'IN', 'BR'],
      targetDevices: 'all',
      cpmUsd: 19.5,
      cpcUsd: 0.82,
      headline: 'Quick Intermission — Keeps Umbrella Movie 100% Free',
      body: 'Thank you for watching with our sponsors. You can skip this mid-roll break in 5 seconds.',
      ctaLabel: 'Explore Spring 4K',
      ctaMovieSlug: 'spring',
      mediaUrl: ART.posterSpring,
      videoUrl: STREAMS.joyMp4,
      skipAfterSeconds: 5,
      midrollTriggerSec: 25,
      startDate: '2026-01-01',
      endDate: '2027-12-31',
      status: 'active',
    },
  ];
}

function createInitialAdEvents(campaigns: AdCampaign[]): AdRequestEvent[] {
  const sampleCountries: { code: string; weight: number; mult: number }[] = [
    { code: 'US', weight: 14, mult: 1.15 },
    { code: 'UK', weight: 8, mult: 1.08 },
    { code: 'DE', weight: 7, mult: 1.05 },
    { code: 'JP', weight: 6, mult: 1.1 },
    { code: 'NL', weight: 5, mult: 1.02 },
    { code: 'IN', weight: 6, mult: 0.75 },
    { code: 'BR', weight: 4, mult: 0.78 },
  ];

  const events: AdRequestEvent[] = [];
  let idx = 0;

  for (const country of sampleCountries) {
    for (let i = 0; i < country.weight; i += 1) {
      idx += 1;
      const camp = campaigns[idx % campaigns.length];
      const isUnavailable = idx % 7 === 0;
      const isClicked = !isUnavailable && idx % 5 === 0;
      const effectiveCpm = Number((camp.cpmUsd * country.mult).toFixed(2));
      const impressionRev = isUnavailable ? 0 : effectiveCpm / 1000;
      const clickRev = isClicked ? camp.cpcUsd : 0;
      const ts = new Date(Date.now() - idx * 1800 * 1000).toISOString();

      events.push({
        id: `adev-seed-${idx}`,
        campaignId: camp.id,
        campaignTitle: camp.title,
        advertiser: camp.advertiser,
        placement: camp.placements[0],
        format: camp.format,
        country: country.code,
        device: idx % 3 === 0 ? 'mobile' : 'desktop',
        consentLevel: idx % 4 === 0 ? 'contextual_only' : 'personalized',
        status: isUnavailable ? 'unavailable' : 'impression',
        unavailableReason: isUnavailable ? 'provider_response_blocked' : undefined,
        clicked: isClicked,
        cpmUsd: effectiveCpm,
        cpcUsd: camp.cpcUsd,
        revenueUsd: Number((impressionRev + clickRev).toFixed(4)),
        createdAt: ts,
        updatedAt: ts,
      });
    }
  }

  return events;
}

let cachedDb: UmbrellaDatabase | null = null;

export function getDb(): UmbrellaDatabase {
  if (cachedDb) return cachedDb;
  try {
    if (fs.existsSync(DB_FILE_PATH)) {
      const raw = fs.readFileSync(DB_FILE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as UmbrellaDatabase;
      if (parsed && Array.isArray(parsed.movies) && Array.isArray(parsed.users)) {
        let dirty = false;
        if (!Array.isArray(parsed.notifications)) {
          parsed.notifications = createInitialDatabase().notifications;
          dirty = true;
        }
        if (!Array.isArray(parsed.adCampaigns) || parsed.adCampaigns.length === 0) {
          parsed.adCampaigns = createInitialAdCampaigns();
          dirty = true;
        } else {
          for (const initialCamp of createInitialAdCampaigns()) {
            const existingIdx = parsed.adCampaigns.findIndex((c) => c.id === initialCamp.id);
            if (existingIdx === -1) {
              parsed.adCampaigns.unshift(initialCamp);
              dirty = true;
            } else if (!parsed.adCampaigns[existingIdx].ctaUrl && initialCamp.ctaUrl) {
              parsed.adCampaigns[existingIdx].ctaUrl = initialCamp.ctaUrl;
              dirty = true;
            }
          }
        }
        if (!Array.isArray(parsed.adEvents) || parsed.adEvents.length === 0) {
          parsed.adEvents = createInitialAdEvents(parsed.adCampaigns);
          dirty = true;
        }
        for (const item of createInitialDatabase().movies) {
          if (!parsed.movies.some((m) => m.id === item.id)) {
            parsed.movies.push(item);
            dirty = true;
          }
        }
        cachedDb = parsed;
        if (dirty) saveDb();
        return cachedDb;
      }
    }
  } catch (err) {
    console.error('Failed to read existing database, regenerating seed:', err);
  }

  cachedDb = createInitialDatabase();
  saveDb();
  return cachedDb;
}

export function saveDb(): void {
  if (!cachedDb) return;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpPath = `${DB_FILE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(cachedDb, null, 2), 'utf8');
    fs.renameSync(tmpPath, DB_FILE_PATH);
  } catch (err) {
    console.error('Failed to persist database:', err);
  }
}

export function toPublicUser(record: StoredUserRecord): PublicUser {
  return {
    id: record.id,
    email: record.email,
    displayName: record.displayName,
    role: record.role,
    emailVerified: record.emailVerified,
    activeProfileId: record.activeProfileId,
    preferences: record.preferences,
    createdAt: record.createdAt,
  };
}

const MATURITY_ORDER: Record<MaturityRating, number> = {
  G: 1,
  PG: 2,
  'PG-13': 3,
  'TV-14': 4,
  R: 5,
  NR: 5,
};

export function isAllowedForProfile(movie: MovieItem, profile: UserProfile | null): boolean {
  if (!profile) return true;
  return MATURITY_ORDER[movie.maturityRating] <= MATURITY_ORDER[profile.maxMaturity];
}

export function generateId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}
