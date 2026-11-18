import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type Hls from 'hls.js';
import {
  ArrowLeft,
  ArrowUpRight,
  Captions,
  Check,
  FastForward,
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  Settings,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAdvertising } from '../context/AdvertisingContext';
import { useAuth } from '../context/AuthContext';
import { triggerDirectAd } from '../lib/adNetwork';
import type {
  AdDecisionResponse,
  Episode,
  MediaAsset,
  MovieItem,
} from '../types/umbrella';
import { PopcornMascot } from './PopcornMascot';
import { SmartImage } from './SmartImage';

interface VideoPlayerModalProps {
  movie: MovieItem;
  episode?: Episode;
  initialPositionSec?: number;
  initialServerIndex?: number;
  nextMovie?: MovieItem;
  onClose: () => void;
  onSelectEpisode?: (episode: Episode) => void;
  onPlayNextMovie?: (movie: MovieItem) => void;
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function VideoPlayerModal({
  movie,
  episode,
  initialPositionSec = 0,
  initialServerIndex,
  nextMovie,
  onClose,
  onSelectEpisode,
  onPlayNextMovie,
}: VideoPlayerModalProps) {
  const { user, syncProgress, notify, updatePreferences } = useAuth();
  const {
    requestAdPlacement,
    trackImpression,
    trackClick,
    viewerCountry,
  } = useAdvertising();

  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const lastSavedSecRef = useRef<number>(0);
  const midrollTriggeredRef = useRef<boolean>(false);

  const mediaAssets: MediaAsset[] = useMemo(
    () => (episode ? episode.mediaAssets : movie.mediaAssets),
    [episode, movie]
  );
  const subtitles = useMemo(
    () => (episode ? episode.subtitles : movie.subtitles),
    [episode, movie]
  );

  const embedServers = useMemo(() => {
    if (episode && Array.isArray(episode.embedServers) && episode.embedServers.length > 0) {
      return episode.embedServers;
    }
    return movie.embedServers || [];
  }, [episode, movie]);
  const [activeServerIndex, setActiveServerIndex] = useState<number>(() => {
    if (
      typeof initialServerIndex === 'number' &&
      initialServerIndex >= 0 &&
      initialServerIndex < embedServers.length
    ) {
      return initialServerIndex;
    }
    return embedServers.length > 0 ? 0 : -1;
  });

  const [selectedAsset, setSelectedAsset] = useState<MediaAsset>(mediaAssets[0]);
  const [hlsLevels, setHlsLevels] = useState<{ index: number; label: string }[]>([]);
  const [selectedHlsLevel, setSelectedHlsLevel] = useState<number>(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(initialPositionSec);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.9);
  const [muted, setMuted] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(
    user?.preferences.playbackSpeed || 1
  );
  const [subtitleLang, setSubtitleLang] = useState(
    user?.preferences.defaultSubtitleLang || 'en'
  );
  const [audioTrackLabel, setAudioTrackLabel] = useState('Original Stereo (2.0)');
  const [settingsTab, setSettingsTab] = useState<
    'none' | 'quality' | 'subtitles' | 'speed'
  >('none');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [nextCountdown, setNextCountdown] = useState<number | null>(null);
  const [streamError, setStreamError] = useState('');

  const [autoPlayNext, setAutoPlayNext] = useState<boolean>(() => {
    return user?.preferences.autoplayNext ?? true;
  });

  const toggleAutoPlayNext = useCallback(() => {
    setAutoPlayNext((prev) => {
      const next = !prev;
      void updatePreferences({ autoplayNext: next });
      notify(`Auto-Next is now ${next ? 'Enabled' : 'Disabled'}`, 'info');
      return next;
    });
  }, [notify, updatePreferences]);

  // Video Pre-Roll & Mid-Roll Ad State
  const [activeVideoAd, setActiveVideoAd] = useState<{
    kind: 'preroll' | 'midroll';
    decision: AdDecisionResponse;
  } | null>(null);
  const [adSkipCountdown, setAdSkipCountdown] = useState<number>(5);
  const [adBlockedNoticeVisible, setAdBlockedNoticeVisible] = useState(false);
  const [upNextTriggered, setUpNextTriggered] = useState(false);
  const [dismissedUpNext, setDismissedUpNext] = useState(false);

  // Strictly sort all episodes by Season Number, then Episode Number
  const sortedEpisodes = useMemo(() => {
    if (!movie.episodes || !Array.isArray(movie.episodes)) return [];
    return [...movie.episodes].sort((a, b) => {
      const sDiff = (Number(a.seasonNumber) || 1) - (Number(b.seasonNumber) || 1);
      if (sDiff !== 0) return sDiff;
      return (Number(a.episodeNumber) || 1) - (Number(b.episodeNumber) || 1);
    });
  }, [movie.episodes]);

  // Find next episode: next episode in current season OR Episode 1 of next season
  const nextEpisode = useMemo(() => {
    if (!episode || sortedEpisodes.length === 0) return undefined;
    const idx = sortedEpisodes.findIndex(
      (e) =>
        (episode.id && e.id === episode.id) ||
        (Number(e.seasonNumber) === Number(episode.seasonNumber) &&
          Number(e.episodeNumber) === Number(episode.episodeNumber))
    );
    if (idx >= 0 && idx + 1 < sortedEpisodes.length) {
      return sortedEpisodes[idx + 1];
    }
    return undefined;
  }, [episode, sortedEpisodes]);

  const isNextSeasonPremiere = useMemo(() => {
    if (!episode || !nextEpisode) return false;
    return Number(nextEpisode.seasonNumber) > Number(episode.seasonNumber);
  }, [episode, nextEpisode]);

  // Reset source when movie or episode changes
  useEffect(() => {
    setSelectedAsset(mediaAssets[0]);
    setCurrentTime(initialPositionSec);
    setNextCountdown(null);
    setUpNextTriggered(false);
    setDismissedUpNext(false);
    setStreamError('');
    midrollTriggeredRef.current = false;
    setActiveServerIndex(embedServers.length > 0 ? 0 : -1);
  }, [mediaAssets, embedServers, initialPositionSec, movie.id, episode?.id]);

  // 5-second countdown timer for active pre-roll or mid-roll ad
  useEffect(() => {
    if (!activeVideoAd) return;
    if (videoRef.current && !videoRef.current.paused) {
      videoRef.current.pause();
    }
    if (adSkipCountdown <= 0) return;
    const timer = window.setTimeout(() => {
      setAdSkipCountdown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [activeVideoAd, adSkipCountdown]);

  const finishVideoAd = useCallback(() => {
    setActiveVideoAd(null);
    if (videoRef.current) {
      void videoRef.current.play().catch(() => { });
    }
  }, []);

  const triggerMidrollAd = useCallback(async () => {
    if (midrollTriggeredRef.current || activeVideoAd) return;
    midrollTriggeredRef.current = true;
    const res = await requestAdPlacement({
      placement: 'video_player',
      format: 'video_midroll',
    });
    if (res.unavailableReason || !res.decision?.campaign) {
      setAdBlockedNoticeVisible(true);
      return;
    }
    if (videoRef.current) {
      videoRef.current.pause();
    }
    setAdSkipCountdown(res.decision.campaign.skipAfterSeconds || 5);
    setActiveVideoAd({ kind: 'midroll', decision: res.decision });
    void trackImpression(res.decision.requestId);
  }, [activeVideoAd, requestAdPlacement, trackImpression]);

  // Attach HLS or native video stream
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !selectedAsset) return;

    setStreamError('');
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const resumeAt = Math.max(0, currentTime);

    const handleLoadedMetadata = () => {
      if (resumeAt > 2 && video.duration > resumeAt + 2) {
        video.currentTime = resumeAt;
      }
      video.playbackRate = playbackSpeed;
      video.volume = volume;
      video.muted = muted;
      if (!activeVideoAd) {
        void video.play().catch(() => { });
      }
    };

    const attachNativeStream = () => {
      setHlsLevels([]);
      video.src = selectedAsset.url;
      video.addEventListener('loadedmetadata', handleLoadedMetadata, {
        once: true,
      });
    };

    if (selectedAsset.format !== 'hls') {
      attachNativeStream();
      return () => video.removeEventListener('loadedmetadata', handleLoadedMetadata);
    }

    let cancelled = false;
    void import('hls.js').then(({ default: Hls }) => {
      if (cancelled) return;
      if (!Hls.isSupported()) {
        attachNativeStream();
        return;
      }

      const hls = new Hls({
        enableWorker: true,
        startPosition: resumeAt > 2 ? resumeAt : -1,
      });
      hlsRef.current = hls;
      hls.loadSource(selectedAsset.url);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, (_evt, data) => {
        const levels = data.levels.map((lvl, index) => ({
          index,
          label: lvl.height ? `${lvl.height}p` : `Tier ${index + 1}`,
        }));
        setHlsLevels(levels);
        setSelectedHlsLevel(-1);
        video.playbackRate = playbackSpeed;
        if (!activeVideoAd) void video.play().catch(() => { });
      });

      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (data.fatal) {
          const mp4Fallback = mediaAssets.find((asset) => asset.format === 'mp4');
          if (mp4Fallback) setSelectedAsset(mp4Fallback);
          else setStreamError('Unable to load adaptive stream. Try switching quality.');
        }
      });
    }).catch(() => {
      if (!cancelled) {
        setStreamError('Unable to load adaptive streaming support. Try switching quality.');
      }
    });

    return () => {
      cancelled = true;
      video.removeEventListener('loadedmetadata', handleLoadedMetadata);
      hlsRef.current?.destroy();
      hlsRef.current = null;
    };
    // Intentionally only re-init when selectedAsset changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedAsset]);

  // Keep subtitle track mode synced
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    for (let i = 0; i < video.textTracks.length; i += 1) {
      const track = video.textTracks[i];
      track.mode =
        subtitleLang !== 'off' && track.language === subtitleLang
          ? 'showing'
          : 'disabled';
    }
  }, [subtitleLang, selectedAsset]);

  // Sync progress on unmount or close
  const flushProgress = useCallback(() => {
    const video = videoRef.current;
    if (!video || !video.duration) return;
    void syncProgress({
      movieId: movie.id,
      episodeId: episode?.id,
      positionSeconds: video.currentTime,
      durationSeconds: video.duration,
    });
  }, [movie.id, episode?.id, syncProgress]);

  const handleClose = useCallback(() => {
    flushProgress();
    onClose();
  }, [flushProgress, onClose]);

  const togglePlay = useCallback(() => {
    if (activeVideoAd) return;
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      void video.play().catch(() => { });
    } else {
      video.pause();
      flushProgress();
    }
  }, [activeVideoAd, flushProgress]);

  const toggleFullscreen = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      void el.requestFullscreen().catch(() => { });
    } else {
      void document.exitFullscreen().catch(() => { });
    }
  }, []);

  const togglePip = useCallback(async () => {
    const video = videoRef.current;
    if (!video || !document.pictureInPictureEnabled) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await video.requestPictureInPicture();
      }
    } catch {
      // ignore PiP error if unsupported
    }
  }, []);

  // Fullscreen listener & Keyboard shortcuts
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      const video = videoRef.current;
      if (!video) return;

      if (e.key === ' ' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        togglePlay();
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        const nextMuted = !video.muted;
        video.muted = nextMuted;
        setMuted(nextMuted);
      } else if (e.key === 'ArrowRight' && !activeVideoAd) {
        e.preventDefault();
        video.currentTime = Math.min(
          video.duration || 0,
          video.currentTime + 10
        );
      } else if (e.key === 'ArrowLeft' && !activeVideoAd) {
        e.preventDefault();
        video.currentTime = Math.max(0, video.currentTime - 10);
      } else if (e.key === 'Escape' && !document.fullscreenElement) {
        handleClose();
      }
    };

    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [activeVideoAd, handleClose, toggleFullscreen, togglePlay]);

  // Next episode or movie countdown timer
  useEffect(() => {
    if (nextCountdown === null) return;
    if (nextCountdown <= 0) {
      setNextCountdown(null);
      if (nextEpisode && onSelectEpisode) {
        onSelectEpisode(nextEpisode);
        return;
      }
      if (nextMovie && onPlayNextMovie) {
        onPlayNextMovie(nextMovie);
        return;
      }
      return;
    }
    const timer = window.setTimeout(() => {
      setNextCountdown((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [nextCountdown, nextEpisode, nextMovie, onSelectEpisode, onPlayNextMovie]);

  return (
    <div
      ref={containerRef}
      onContextMenu={(e) => e.preventDefault()}
      className="fixed inset-0 z-50 bg-black flex flex-col justify-center select-none"
      onMouseMove={() => setControlsVisible(true)}
    >
      {/* Top Overlay Header */}
      <div
        className={`absolute top-0 inset-x-0 z-20 p-4 sm:p-6 bg-gradient-to-b from-black/90 via-black/75 to-transparent flex flex-wrap items-center justify-between gap-3 transition-opacity duration-200 ${
          controlsVisible || !isPlaying || activeVideoAd
            ? 'opacity-100'
            : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={handleClose}
            className="h-10 px-4 rounded-xl glass-btn text-white inline-flex items-center gap-2 text-sm font-medium cursor-pointer shadow-md shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Exit Player</span>
          </button>
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-bold text-white truncate max-w-[200px] sm:max-w-xs md:max-w-md">
              {movie.title}
            </h2>
            <p className="text-xs text-slate-300 truncate">
              {episode
                ? `S${episode.seasonNumber} E${episode.episodeNumber} · ${episode.title}`
                : `${movie.releaseYear} · ${movie.licenseLabel}`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap justify-end">
          {embedServers.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto max-w-xs sm:max-w-md py-1">
              {mediaAssets.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    triggerDirectAd({ source: 'player_direct_stream' });
                    setActiveServerIndex(-1);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-all ${
                    activeServerIndex === -1
                      ? 'bg-[#FFC400] text-[#080B18] shadow-[0_0_12px_rgba(255,196,0,0.35)]'
                      : 'glass-btn text-slate-300 hover:text-white'
                  }`}
                >
                  Direct Stream
                </button>
              )}
              {embedServers.map((server, idx) => (
                <button
                  key={`${server.name}-${idx}`}
                  type="button"
                  onClick={() => {
                    triggerDirectAd({ source: 'player_server_switch' });
                    setActiveServerIndex(idx);
                    setIsPlaying(false);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-all ${
                    activeServerIndex === idx
                      ? 'bg-[#FFC400] text-[#080B18] shadow-[0_0_12px_rgba(255,196,0,0.35)]'
                      : 'glass-btn text-slate-300 hover:text-white'
                  }`}
                >
                  {server.name}
                </button>
              ))}
            </div>
          )}

          {/* Auto-Next Preference Toggle Button */}
          <button
            type="button"
            onClick={toggleAutoPlayNext}
            className={`h-9 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-all whitespace-nowrap ${
              autoPlayNext
                ? 'border-[#FFC400]/60 bg-[#FFC400]/15 text-[#FFC400] shadow-[0_0_10px_rgba(255,196,0,0.2)]'
                : 'border-white/15 bg-white/5 text-slate-400 hover:text-slate-200'
            }`}
            title={
              autoPlayNext
                ? 'Auto-Next is active (will automatically queue/play next title)'
                : 'Click to enable Auto-Next'
            }
          >
            <span
              className={`w-2 h-2 rounded-full ${
                autoPlayNext ? 'bg-[#FFC400] animate-pulse' : 'bg-slate-500'
              }`}
            />
            <span className="hidden sm:inline">Auto-Next</span>
            <span>{autoPlayNext ? 'ON' : 'OFF'}</span>
          </button>

          {/* Top Bar Quick Action: Next Episode, Next Season, or Next Recommended Title */}
          {nextEpisode && onSelectEpisode ? (
            <button
              type="button"
              onClick={() => {
                triggerDirectAd({ source: 'player_server_switch' });
                onSelectEpisode(nextEpisode);
              }}
              className="h-9 px-3.5 rounded-xl bg-[#FFC400] hover:bg-[#FFD133] text-[#080B18] text-xs font-bold inline-flex items-center gap-1.5 shadow-md cursor-pointer whitespace-nowrap transition-transform active:scale-95"
              title={
                isNextSeasonPremiere
                  ? `Play Season ${nextEpisode.seasonNumber} Premiere · S${nextEpisode.seasonNumber} E1 · ${nextEpisode.title}`
                  : `Play Next Episode: S${nextEpisode.seasonNumber} E${nextEpisode.episodeNumber} · ${nextEpisode.title}`
              }
            >
              <SkipForward className="w-3.5 h-3.5 fill-current" />
              <span>
                {isNextSeasonPremiere
                  ? `Season ${nextEpisode.seasonNumber} Premiere`
                  : `Next Ep (S${nextEpisode.seasonNumber}:E${nextEpisode.episodeNumber})`}
              </span>
            </button>
          ) : nextMovie && onPlayNextMovie ? (
            <button
              type="button"
              onClick={() => {
                triggerDirectAd({ source: 'player_server_switch' });
                onPlayNextMovie(nextMovie);
              }}
              className="h-9 px-3.5 rounded-xl bg-[#FFC400] hover:bg-[#FFD133] text-[#080B18] text-xs font-bold inline-flex items-center gap-1.5 shadow-md cursor-pointer whitespace-nowrap transition-transform active:scale-95"
              title={
                movie.type === 'series'
                  ? `Play Next Recommended Series: ${nextMovie.title}`
                  : `Play Next Movie: ${nextMovie.title}`
              }
            >
              <SkipForward className="w-3.5 h-3.5 fill-current" />
              <span className="hidden sm:inline">
                {movie.type === 'series' ? 'Next Series:' : 'Next Movie:'}
              </span>
              <span className="sm:hidden">Next:</span>
              <span>{nextMovie.title.length > 15 ? nextMovie.title.slice(0, 13) + '…' : nextMovie.title}</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Video Surface */}
      <div 
        onContextMenu={(e) => e.preventDefault()}
        className="relative flex-1 flex items-center justify-center overflow-hidden bg-black"
      >
        {activeServerIndex >= 0 && embedServers[activeServerIndex] ? (
          <iframe
            key={embedServers[activeServerIndex].url}
            src={embedServers[activeServerIndex].url}
            title={`${movie.title} — Server #${activeServerIndex + 1}`}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            referrerPolicy="no-referrer"
            className="w-full h-full max-h-screen border-0 bg-black"
            allowFullScreen
          />
        ) : (
          <video
            ref={videoRef}
            poster={movie.backdropUrl}
            playsInline
            crossOrigin="anonymous"
            onClick={togglePlay}
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            onDurationChange={(e) => setDuration(e.currentTarget.duration || 0)}
            onTimeUpdate={(e) => {
              const t = e.currentTarget.currentTime;
              const d = e.currentTarget.duration || 0;
              setCurrentTime(t);

              if (Math.abs(t - lastSavedSecRef.current) >= 8 && d > 0) {
                lastSavedSecRef.current = t;
                void syncProgress({
                  movieId: movie.id,
                  episodeId: episode?.id,
                  positionSeconds: t,
                  durationSeconds: d,
                });
              }

              // Trigger Next Up prompt in the final stretch:
              // - Webseries: in the last 60 seconds (last minute)
              // - Movie: in the last 120 seconds (last 2 minutes)
              if (d > 45 && !upNextTriggered && !dismissedUpNext && !activeVideoAd) {
                const remainingSec = d - t;
                const isSeries = movie.type === 'series' || Boolean(episode);
                const thresholdSec = isSeries ? 60 : 120;

                if (remainingSec <= thresholdSec && remainingSec > 0) {
                  setUpNextTriggered(true);
                  if (autoPlayNext) {
                    setNextCountdown(15);
                  }
                }
              }
            }}
            onEnded={() => {
              flushProgress();
              if (!dismissedUpNext) {
                setUpNextTriggered(true);
                if (autoPlayNext) {
                  setNextCountdown(5);
                }
              }
            }}
            onError={() =>
              setStreamError('Playback interrupted. Try switching video quality.')
            }
            className="w-full h-full max-h-screen object-contain cursor-pointer"
          >
            {subtitles.map((sub) => (
              <track
                key={sub.id}
                kind="subtitles"
                src={sub.url}
                srcLang={sub.lang}
                label={sub.label}
                default={sub.lang === subtitleLang}
              />
            ))}
          </video>
        )}

        {/* Video Pre-Roll / Mid-Roll Advertisement Overlay (Skippable after 5s) */}
        {activeVideoAd && activeVideoAd.decision.campaign && (
          <div
            className="absolute inset-0 z-30 bg-black flex flex-col justify-between"
            aria-label={
              activeVideoAd.kind === 'preroll'
                ? 'Video Pre-Roll Advertisement'
                : 'Video Mid-Roll Advertisement'
            }
          >
            <video
              src={
                activeVideoAd.decision.campaign.videoUrl ||
                'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4'
              }
              poster={activeVideoAd.decision.campaign.mediaUrl}
              autoPlay
              playsInline
              muted={muted}
              onEnded={finishVideoAd}
              className="absolute inset-0 w-full h-full object-contain"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-black/70 pointer-events-none" />

            {/* Top Ad Status Bar */}
            <div className="relative z-10 pt-20 px-6 flex flex-wrap items-center justify-between gap-3">
              <div className="px-3.5 py-2 rounded-xl border border-[#FFC400]/40 bg-[#080B18]/90 text-xs text-slate-200 flex items-center gap-2">
                <span className="text-[#FFC400] font-semibold">
                  {activeVideoAd.kind === 'preroll'
                    ? 'Sponsored · Pre-Roll Ad'
                    : 'Sponsored · Mid-Roll Break'}
                </span>
                <span aria-hidden="true">·</span>
                <span>{activeVideoAd.decision.campaign.advertiser}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {viewerCountry} · eCPM $
                  {activeVideoAd.decision.effectiveCpmUsd.toFixed(2)}
                </span>
              </div>
            </div>

            {/* Bottom Advertiser Card & 5-Second Skip Countdown */}
            <div className="relative z-10 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="rounded-2xl border border-white/15 bg-[#111827]/95 p-5 max-w-xl space-y-2.5 shadow-2xl">
                <p className="text-xs font-semibold text-[#FFC400]">
                  {activeVideoAd.decision.campaign.title}
                </p>
                <h3 className="font-display text-lg sm:text-xl font-bold text-white">
                  {activeVideoAd.decision.campaign.headline}
                </h3>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  {activeVideoAd.decision.campaign.body}
                </p>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      void trackClick(activeVideoAd.decision.requestId);
                      const targetUrl = activeVideoAd.decision.campaign?.ctaUrl;
                      if (targetUrl) {
                        window.open(targetUrl, '_blank', 'noopener,noreferrer');
                      }
                      notify(
                        `Sponsor visited: ${activeVideoAd.decision.campaign?.advertiser}. Resuming stream...`,
                        'success'
                      );
                      finishVideoAd();
                    }}
                    className="h-9 px-4 rounded-lg bg-[#FFC400] hover:bg-[#FFD133] text-[#080B18] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <span>{activeVideoAd.decision.campaign.ctaLabel}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* 5-Second Countdown Skip Button */}
              <button
                type="button"
                disabled={adSkipCountdown > 0}
                onClick={finishVideoAd}
                className={`h-12 px-6 rounded-xl border font-semibold text-sm inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${adSkipCountdown > 0
                    ? 'border-white/25 bg-[#080B18]/90 text-slate-300 cursor-not-allowed font-mono tabular-nums'
                    : 'border-[#FFC400] bg-[#FFC400] hover:bg-[#FFD133] text-[#080B18] cursor-pointer shadow-2xl'
                  }`}
              >
                <FastForward className="w-4 h-4" />
                <span>
                  {adSkipCountdown > 0
                    ? `Skip Ad in ${adSkipCountdown}s`
                    : 'Skip Ad → Play Movie'}
                </span>
              </button>
            </div>
          </div>
        )}

        {/* Non-Blocking Popcorn Mascot Support Card When Video Ads Are Blocked */}
        {adBlockedNoticeVisible && !activeVideoAd && (
          <div className="absolute top-20 right-6 z-20 max-w-sm rounded-2xl border border-[#FFC400]/35 bg-[#111827]/95 backdrop-blur-md p-4 shadow-2xl flex items-start gap-3.5">
            <PopcornMascot size="sm" variant="ticket" />
            <div className="space-y-2 flex-1 min-w-0">
              <p className="text-xs font-semibold text-[#FFC400]">
                Video Ad Unavailable · Playback Unblocked
              </p>
              <p className="text-xs text-[#FFF8E7] leading-relaxed">
                Our advertisements help keep Umbrella Movie running. Please consider supporting our platform.
              </p>
              <button
                type="button"
                onClick={() => setAdBlockedNoticeVisible(false)}
                className="h-7 px-3 rounded-lg bg-[#FFC400] text-[#080B18] text-[11px] font-semibold cursor-pointer whitespace-nowrap"
              >
                Continue Browsing
              </button>
            </div>
          </div>
        )}

        {/* Floating Up Next Quick Pill for Embed Server Mode */}
        {activeServerIndex >= 0 && !activeVideoAd && (nextEpisode || nextMovie) && (
          <div className="absolute right-4 bottom-6 z-20 pointer-events-auto">
            <button
              type="button"
              onClick={() => {
                triggerDirectAd({ source: 'player_server_switch' });
                if (nextEpisode && onSelectEpisode) {
                  onSelectEpisode(nextEpisode);
                } else if (nextMovie && onPlayNextMovie) {
                  onPlayNextMovie(nextMovie);
                }
              }}
              className="group h-11 px-4 rounded-xl border border-[#FFC400]/50 bg-[#080B18]/90 hover:bg-[#FFC400] text-white hover:text-[#080B18] backdrop-blur-md shadow-2xl inline-flex items-center gap-2.5 transition-all cursor-pointer"
              title={
                nextEpisode
                  ? isNextSeasonPremiere
                    ? `Next Season Premiere: Season ${nextEpisode.seasonNumber} Episode 1 · ${nextEpisode.title}`
                    : `Next Episode: S${nextEpisode.seasonNumber} E${nextEpisode.episodeNumber} · ${nextEpisode.title}`
                  : movie.type === 'series'
                  ? `Next Series Recommendation: ${nextMovie?.title}`
                  : `Next Movie: ${nextMovie?.title}`
              }
            >
              <SkipForward className="w-4 h-4 text-[#FFC400] group-hover:text-[#080B18] transition-colors fill-current" />
              <div className="text-left text-xs">
                <p className="text-[10px] uppercase font-bold tracking-wider text-[#FFC400] group-hover:text-[#080B18]">
                  {nextEpisode
                    ? isNextSeasonPremiere
                      ? `Season ${nextEpisode.seasonNumber} Premiere`
                      : 'Next Episode'
                    : movie.type === 'series'
                    ? 'Recommended Series'
                    : 'Recommended Movie'}
                </p>
                <p className="font-semibold truncate max-w-[140px] sm:max-w-[200px]">
                  {nextEpisode
                    ? `S${nextEpisode.seasonNumber}:E${nextEpisode.episodeNumber} · ${nextEpisode.title}`
                    : nextMovie?.title}
                </p>
              </div>
            </button>
          </div>
        )}

        {/* Next Episode / Next Movie Auto-Countdown & End of Stream Prompt */}
        {(nextCountdown !== null || (upNextTriggered && !dismissedUpNext)) &&
          !activeVideoAd &&
          (nextEpisode || nextMovie) && (
            <div className="absolute right-4 sm:right-6 bottom-24 sm:bottom-28 z-40 rounded-2xl border border-[#FFC400]/40 bg-[#0c1021]/95 backdrop-blur-xl p-4 sm:p-5 max-w-sm w-full space-y-3.5 shadow-2xl animate-in fade-in slide-in-from-bottom-4 duration-300">
              <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#FFC400] animate-ping" />
                  <p className="text-xs font-bold text-[#FFC400] font-mono tabular-nums tracking-wide uppercase">
                    {nextEpisode
                      ? isNextSeasonPremiere
                        ? 'UP NEXT: SEASON PREMIERE'
                        : 'UP NEXT EPISODE'
                      : movie.type === 'series'
                      ? 'SERIES FINALE · NEXT SERIES'
                      : 'UP NEXT MOVIE · FOR YOU'}
                    {nextCountdown !== null && nextCountdown > 0 ? ` IN ${nextCountdown}s` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setDismissedUpNext(true);
                    setNextCountdown(null);
                  }}
                  className="text-xs text-slate-400 hover:text-white px-2 py-0.5 rounded cursor-pointer"
                >
                  Dismiss
                </button>
              </div>

              {nextEpisode ? (
                <div className="flex items-center gap-3">
                  <div className="w-16 h-12 rounded-lg bg-[#1a2238] overflow-hidden shrink-0 border border-white/10 relative">
                    <SmartImage
                      src={nextEpisode.thumbnailUrl || movie.backdropUrl || movie.posterUrl}
                      alt={nextEpisode.title}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                      <Play className="w-4 h-4 text-[#FFC400] fill-current ml-0.5" />
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-semibold text-[#FFC400]">
                      {isNextSeasonPremiere
                        ? `Season ${nextEpisode.seasonNumber} Premiere · Ep 1`
                        : `Season ${nextEpisode.seasonNumber} · Episode ${nextEpisode.episodeNumber}`}
                    </p>
                    <h4 className="font-display text-sm font-bold text-white truncate">
                      {nextEpisode.title}
                    </h4>
                    {nextEpisode.runtimeMinutes > 0 && (
                      <p className="text-[10px] text-slate-400">
                        {nextEpisode.runtimeMinutes} min
                      </p>
                    )}
                  </div>
                </div>
              ) : nextMovie ? (
                <div className="flex items-center gap-3">
                  <SmartImage
                    src={nextMovie.posterUrl}
                    alt={nextMovie.title}
                    className="w-12 h-16 rounded-lg object-cover shrink-0 border border-white/10 shadow-md"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[9px] font-bold px-1 py-0.5 rounded bg-[#E50914] text-white uppercase">
                        {nextMovie.type === 'series' ? 'Series' : 'Movie'}
                      </span>
                      <span className="text-[11px] font-semibold text-[#FFC400] truncate">
                        {nextMovie.language} · {nextMovie.genres.slice(0, 2).join(' / ')}
                      </span>
                    </div>
                    <h4 className="font-display text-sm font-bold text-white truncate mt-0.5">
                      {nextMovie.title}
                    </h4>
                    <p className="text-[11px] text-slate-400 flex items-center gap-1.5 mt-0.5">
                      <span className="text-amber-400">★ {nextMovie.imdbRating?.toFixed(1) || '8.5'}</span>
                      <span>•</span>
                      <span>{nextMovie.releaseYear}</span>
                      {nextMovie.type === 'series' && nextMovie.episodes?.length ? (
                        <>
                          <span>•</span>
                          <span>{nextMovie.episodes.length} Ep</span>
                        </>
                      ) : null}
                    </p>
                  </div>
                </div>
              ) : null}

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setNextCountdown(null);
                    setUpNextTriggered(false);
                    if (nextEpisode && onSelectEpisode) {
                      onSelectEpisode(nextEpisode);
                    } else if (nextMovie && onPlayNextMovie) {
                      onPlayNextMovie(nextMovie);
                    }
                  }}
                  className="flex-1 h-9 px-4 rounded-xl bg-[#FFC400] hover:bg-[#FFD133] text-[#080B18] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-lg transition-transform active:scale-95"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Play Now</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDismissedUpNext(true);
                    setNextCountdown(null);
                  }}
                  className="h-9 px-4 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
                >
                  Stay Here
                </button>
              </div>
            </div>
          )}

        {streamError && (
          <div className="absolute top-24 left-1/2 -translate-x-1/2 z-20 px-4 py-2.5 rounded-xl border border-[#E53935]/40 bg-[#111827]/95 text-xs text-rose-200">
            {streamError}
          </div>
        )}
      </div>

      {/* Bottom Controls Bar */}
      {!activeVideoAd && activeServerIndex === -1 && (
        <div
          className={`absolute bottom-0 inset-x-0 z-20 p-4 sm:p-6 bg-gradient-to-t from-black/95 via-black/75 to-transparent space-y-3 transition-opacity duration-200 ${controlsVisible || !isPlaying
              ? 'opacity-100'
              : 'opacity-0 pointer-events-none'
            }`}
        >
          {/* Scrub Bar */}
          <div className="flex items-center gap-3">
            <span className="text-xs font-mono tabular-nums text-slate-200 w-14">
              {formatTime(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={duration || 100}
              value={Math.min(currentTime, duration || 100)}
              onChange={(e) => {
                const target = Number(e.target.value);
                setCurrentTime(target);
                if (videoRef.current) videoRef.current.currentTime = target;
              }}
              aria-label="Seek timeline"
              className="flex-1 accent-[#FFC400] h-1.5 cursor-pointer"
            />
            <span className="text-xs font-mono tabular-nums text-slate-400 w-14 text-right">
              {formatTime(duration)}
            </span>
          </div>

          {/* Control Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={togglePlay}
                className="w-10 h-10 rounded-xl bg-[#FFC400] hover:bg-[#FFD133] text-[#080B18] flex items-center justify-center cursor-pointer"
                aria-label={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying ? (
                  <Pause className="w-5 h-5 fill-current" />
                ) : (
                  <Play className="w-5 h-5 fill-current ml-0.5" />
                )}
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!videoRef.current) return;
                    const next = !muted;
                    videoRef.current.muted = next;
                    setMuted(next);
                  }}
                  className="w-9 h-9 rounded-lg hover:bg-white/10 text-white flex items-center justify-center cursor-pointer"
                  aria-label={muted ? 'Unmute' : 'Mute'}
                >
                  {muted || volume === 0 ? (
                    <VolumeX className="w-5 h-5" />
                  ) : (
                    <Volume2 className="w-5 h-5" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={muted ? 0 : volume}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setVolume(val);
                    setMuted(val === 0);
                    if (videoRef.current) {
                      videoRef.current.volume = val;
                      videoRef.current.muted = val === 0;
                    }
                  }}
                  aria-label="Volume"
                  className="hidden sm:block w-20 accent-[#FFC400] cursor-pointer"
                />
              </div>

              {nextEpisode && onSelectEpisode ? (
                <button
                  type="button"
                  onClick={() => onSelectEpisode(nextEpisode)}
                  className="h-9 px-3 rounded-lg border border-[#FFC400]/40 bg-[#FFC400]/10 hover:bg-[#FFC400] hover:text-[#080B18] text-xs font-semibold text-[#FFC400] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <SkipForward className="w-3.5 h-3.5 fill-current" />
                  <span>Next Episode</span>
                </button>
              ) : nextMovie && onPlayNextMovie ? (
                <button
                  type="button"
                  onClick={() => onPlayNextMovie(nextMovie)}
                  className="h-9 px-3 rounded-lg border border-[#FFC400]/40 bg-[#FFC400]/10 hover:bg-[#FFC400] hover:text-[#080B18] text-xs font-semibold text-[#FFC400] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <SkipForward className="w-3.5 h-3.5 fill-current" />
                  <span>Next Movie</span>
                </button>
              ) : null}
            </div>

            <div className="relative flex items-center gap-2">
              {/* Subtitles Selector */}
              <button
                type="button"
                onClick={() =>
                  setSettingsTab((prev) =>
                    prev === 'subtitles' ? 'none' : 'subtitles'
                  )
                }
                className={`h-9 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${subtitleLang !== 'off'
                    ? 'border-[#FFC400]/60 bg-[#FFC400]/15 text-[#FFC400]'
                    : 'border-white/15 bg-white/5 text-slate-200'
                  }`}
              >
                <Captions className="w-4 h-4" />
                <span className="hidden sm:inline">
                  {subtitleLang === 'off'
                    ? 'CC Off'
                    : `CC: ${subtitleLang.toUpperCase()}`}
                </span>
              </button>

              {/* Speed Selector */}
              <button
                type="button"
                onClick={() =>
                  setSettingsTab((prev) => (prev === 'speed' ? 'none' : 'speed'))
                }
                className="h-9 px-3 rounded-lg border border-white/15 bg-white/5 hover:bg-white/15 text-xs font-mono tabular-nums text-slate-200 cursor-pointer"
              >
                {playbackSpeed}x
              </button>

              {/* Quality & Audio Selector */}
              <button
                type="button"
                onClick={() =>
                  setSettingsTab((prev) =>
                    prev === 'quality' ? 'none' : 'quality'
                  )
                }
                className="h-9 px-3 rounded-lg border border-white/15 bg-white/5 hover:bg-white/15 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5 text-[#FFC400]" />
                <span>
                  {selectedHlsLevel >= 0
                    ? hlsLevels[selectedHlsLevel]?.label
                    : selectedAsset.quality}
                </span>
              </button>

              {document.pictureInPictureEnabled && (
                <button
                  type="button"
                  onClick={() => void togglePip()}
                  className="w-9 h-9 rounded-lg border border-white/15 bg-white/5 hover:bg-white/15 text-white flex items-center justify-center cursor-pointer"
                  aria-label="Picture in Picture"
                >
                  <PictureInPicture2 className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                onClick={toggleFullscreen}
                className="w-9 h-9 rounded-lg border border-white/15 bg-white/5 hover:bg-white/15 text-white flex items-center justify-center cursor-pointer"
                aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              >
                {isFullscreen ? (
                  <Minimize className="w-4 h-4" />
                ) : (
                  <Maximize className="w-4 h-4" />
                )}
              </button>

              {/* Settings Popovers */}
              {settingsTab === 'subtitles' && (
                <div className="absolute right-0 bottom-12 w-48 rounded-xl border border-white/15 bg-[#111827] p-2 shadow-2xl space-y-1">
                  <p className="px-2.5 py-1 text-[11px] font-semibold text-slate-400">
                    Subtitles
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSubtitleLang('off');
                      setSettingsTab('none');
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs cursor-pointer ${subtitleLang === 'off'
                        ? 'bg-[#FFC400] text-[#080B18] font-semibold'
                        : 'text-slate-200 hover:bg-white/5'
                      }`}
                  >
                    Off
                  </button>
                  {subtitles.map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => {
                        setSubtitleLang(sub.lang);
                        setSettingsTab('none');
                      }}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs cursor-pointer ${subtitleLang === sub.lang
                          ? 'bg-[#FFC400] text-[#080B18] font-semibold'
                          : 'text-slate-200 hover:bg-white/5'
                        }`}
                    >
                      {sub.label}
                    </button>
                  ))}
                </div>
              )}

              {settingsTab === 'speed' && (
                <div className="absolute right-0 bottom-12 w-40 rounded-xl border border-white/15 bg-[#111827] p-2 shadow-2xl space-y-1">
                  <p className="px-2.5 py-1 text-[11px] font-semibold text-slate-400">
                    Playback Speed
                  </p>
                  {[0.5, 1, 1.25, 1.5, 2].map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => {
                        setPlaybackSpeed(spd);
                        if (videoRef.current) videoRef.current.playbackRate = spd;
                        setSettingsTab('none');
                      }}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-mono tabular-nums cursor-pointer ${playbackSpeed === spd
                          ? 'bg-[#FFC400] text-[#080B18] font-semibold'
                          : 'text-slate-200 hover:bg-white/5'
                        }`}
                    >
                      {spd}x
                    </button>
                  ))}
                </div>
              )}

              {settingsTab === 'quality' && (
                <div className="absolute right-0 bottom-12 w-56 rounded-xl border border-white/15 bg-[#111827] p-2 shadow-2xl space-y-2">
                  <div className="space-y-1">
                    <p className="px-2.5 py-1 text-[11px] font-semibold text-slate-400">
                      Video Quality
                    </p>
                    {hlsLevels.length > 0 ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            if (hlsRef.current) hlsRef.current.currentLevel = -1;
                            setSelectedHlsLevel(-1);
                            setSettingsTab('none');
                          }}
                          className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs cursor-pointer ${selectedHlsLevel === -1
                              ? 'bg-[#FFC400] text-[#080B18] font-semibold'
                              : 'text-slate-200 hover:bg-white/5'
                            }`}
                        >
                          Auto (Adaptive HLS)
                        </button>
                        {hlsLevels.map((lvl) => (
                          <button
                            key={lvl.index}
                            type="button"
                            onClick={() => {
                              if (hlsRef.current)
                                hlsRef.current.currentLevel = lvl.index;
                              setSelectedHlsLevel(lvl.index);
                              setSettingsTab('none');
                            }}
                            className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs cursor-pointer ${selectedHlsLevel === lvl.index
                                ? 'bg-[#FFC400] text-[#080B18] font-semibold'
                                : 'text-slate-200 hover:bg-white/5'
                              }`}
                          >
                            {lvl.label}
                          </button>
                        ))}
                      </>
                    ) : (
                      mediaAssets.map((asset) => (
                        <button
                          key={asset.id}
                          type="button"
                          onClick={() => {
                            setSelectedAsset(asset);
                            setSettingsTab('none');
                          }}
                          className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs cursor-pointer ${selectedAsset.id === asset.id
                              ? 'bg-[#FFC400] text-[#080B18] font-semibold'
                              : 'text-slate-200 hover:bg-white/5'
                            }`}
                        >
                          {asset.quality} ({asset.format.toUpperCase()})
                        </button>
                      ))
                    )}
                  </div>

                  <div className="border-t border-white/[0.08] pt-1.5 space-y-1">
                    <p className="px-2.5 py-1 text-[11px] font-semibold text-slate-400">
                      Audio Track
                    </p>
                    {['Original Stereo (2.0)', 'Cinema Surround (5.1)'].map(
                      (track) => (
                        <button
                          key={track}
                          type="button"
                          onClick={() => {
                            setAudioTrackLabel(track);
                            setSettingsTab('none');
                          }}
                          className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs cursor-pointer ${audioTrackLabel === track
                              ? 'bg-white/15 text-[#FFC400] font-semibold'
                              : 'text-slate-300 hover:bg-white/5'
                            }`}
                        >
                          {track}
                        </button>
                      )
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
