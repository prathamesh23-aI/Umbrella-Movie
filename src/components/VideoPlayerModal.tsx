import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type Hls from 'hls.js';
import {
  ArrowLeft,
  ArrowUpRight,
  Captions,
  Check,
  Copy,
  ExternalLink,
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
import type {
  AdDecisionResponse,
  Episode,
  MediaAsset,
  MovieItem,
} from '../types/umbrella';
import { PopcornMascot } from './PopcornMascot';

interface VideoPlayerModalProps {
  movie: MovieItem;
  episode?: Episode;
  initialPositionSec?: number;
  initialServerIndex?: number;
  onClose: () => void;
  onSelectEpisode?: (episode: Episode) => void;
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
  onClose,
  onSelectEpisode,
}: VideoPlayerModalProps) {
  const { user, syncProgress, notify } = useAuth();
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

  const introStart = episode ? episode.introStartSec : movie.introStartSec;
  const introEnd = episode ? episode.introEndSec : movie.introEndSec;

  const embedServers = useMemo(
    () => (episode ? episode.embedServers : movie.embedServers) || [],
    [episode, movie]
  );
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
  const [copiedServerUrl, setCopiedServerUrl] = useState(false);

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

  // Video Pre-Roll & Mid-Roll Ad State
  const [activeVideoAd, setActiveVideoAd] = useState<{
    kind: 'preroll' | 'midroll';
    decision: AdDecisionResponse;
  } | null>(null);
  const [adSkipCountdown, setAdSkipCountdown] = useState<number>(5);
  const [adBlockedNoticeVisible, setAdBlockedNoticeVisible] = useState(false);

  const nextEpisode = useMemo(() => {
    if (!episode || !movie.episodes) return undefined;
    const idx = movie.episodes.findIndex((e) => e.id === episode.id);
    return idx >= 0 && idx + 1 < movie.episodes.length
      ? movie.episodes[idx + 1]
      : undefined;
  }, [episode, movie.episodes]);

  // Reset source when movie or episode changes
  useEffect(() => {
    setSelectedAsset(mediaAssets[0]);
    setCurrentTime(initialPositionSec);
    setNextCountdown(null);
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

  // Next episode countdown timer
  useEffect(() => {
    if (nextCountdown === null) return;
    if (nextCountdown <= 0 && nextEpisode && onSelectEpisode) {
      onSelectEpisode(nextEpisode);
      return;
    }
    const timer = window.setTimeout(() => {
      setNextCountdown((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [nextCountdown, nextEpisode, onSelectEpisode]);

  const showSkipIntro =
    !activeVideoAd &&
    introEnd > introStart &&
    currentTime >= introStart &&
    currentTime <= introEnd;

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-50 bg-black flex flex-col justify-center select-none"
      onMouseMove={() => setControlsVisible(true)}
    >
      {/* Top Overlay Header */}
      <div
        className={`absolute top-0 inset-x-0 z-20 p-4 sm:p-6 bg-gradient-to-b from-black/85 to-transparent flex items-center justify-between transition-opacity duration-200 ${controlsVisible || !isPlaying || activeVideoAd
            ? 'opacity-100'
            : 'opacity-0 pointer-events-none'
          }`}
      >
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleClose}
            className="h-10 px-3.5 rounded-xl border border-white/15 bg-black/60 hover:bg-black/85 text-white inline-flex items-center gap-2 text-sm font-medium cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Exit Player</span>
          </button>
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold text-white">
              {movie.title}
            </h2>
            <p className="text-xs text-slate-300">
              {episode
                ? `S${episode.seasonNumber} E${episode.episodeNumber} · ${episode.title}`
                : `${movie.releaseYear} · ${movie.licenseLabel}`}
            </p>
          </div>
        </div>

        {embedServers.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto max-w-sm sm:max-w-xl py-1">
            <div className="flex items-center gap-1.5">
              {mediaAssets.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveServerIndex(-1)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${activeServerIndex === -1
                      ? 'bg-[#FFC400] text-[#080B18]'
                      : 'bg-black/50 text-slate-300 hover:text-white border border-white/10'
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
                    setActiveServerIndex(idx);
                    setIsPlaying(false);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${activeServerIndex === idx
                      ? 'bg-[#FFC400] text-[#080B18]'
                      : 'bg-black/50 text-slate-300 hover:text-white border border-white/10'
                    }`}
                >
                  {server.name}
                </button>
              ))}
            </div>

            {activeServerIndex >= 0 && embedServers[activeServerIndex] && (
              <div className="flex items-center gap-1 shrink-0 pl-1 border-l border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(embedServers[activeServerIndex].url);
                    setCopiedServerUrl(true);
                    setTimeout(() => setCopiedServerUrl(false), 2000);
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-white/10 hover:bg-[#FFC400]/20 text-slate-200 hover:text-[#FFDA63] transition-colors border border-white/10 cursor-pointer"
                  title="Copy direct server streaming link to clipboard"
                >
                  {copiedServerUrl ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span className="hidden sm:inline">{copiedServerUrl ? 'Copied' : 'Copy Server Link'}</span>
                </button>
                <a
                  href={embedServers[activeServerIndex].url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center p-1 rounded-lg text-slate-300 hover:text-white bg-white/10 hover:bg-white/20 transition-colors border border-white/10"
                  title="Open active server link in new browser tab"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}
          </div>
        )}

        <div className="hidden sm:flex items-center gap-4 text-xs text-slate-300">
          <span>Space: Play/Pause</span>
          <span>F: Fullscreen</span>
          <span>M: Mute</span>
        </div>
      </div>

      {/* Video Surface */}
      <div className="relative flex-1 flex items-center justify-center overflow-hidden bg-black">
        {activeServerIndex >= 0 && embedServers[activeServerIndex] ? (
          <iframe
            key={embedServers[activeServerIndex].url}
            src={embedServers[activeServerIndex].url}
            title={`${movie.title} — ${embedServers[activeServerIndex].name}`}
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
            }}
            onEnded={() => {
              flushProgress();
              if (
                nextEpisode &&
                onSelectEpisode &&
                (user?.preferences.autoplayNext ?? true)
              ) {
                setNextCountdown(5);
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

        {/* Skip Intro Button */}
        {showSkipIntro && (
          <button
            type="button"
            onClick={() => {
              if (videoRef.current) {
                videoRef.current.currentTime = introEnd + 0.5;
              }
            }}
            className="absolute right-6 bottom-28 z-20 h-11 px-5 rounded-xl border border-white/25 bg-black/80 hover:bg-[#FFC400] hover:text-[#080B18] text-white font-semibold text-sm inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <FastForward className="w-4 h-4" />
            <span>Skip Intro</span>
          </button>
        )}

        {/* Next Episode Prompt */}
        {nextCountdown !== null && nextEpisode && onSelectEpisode && !activeVideoAd && (
          <div className="absolute right-6 bottom-28 z-20 rounded-2xl border border-white/15 bg-[#111827]/95 p-5 max-w-xs space-y-3 shadow-2xl">
            <p className="text-xs font-semibold text-[#FFC400] font-mono tabular-nums">
              Next Episode in {nextCountdown}s
            </p>
            <h4 className="font-display text-base font-bold text-white">
              {nextEpisode.title}
            </h4>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onSelectEpisode(nextEpisode)}
                className="h-9 px-4 rounded-lg bg-[#FFC400] text-[#080B18] text-xs font-semibold cursor-pointer"
              >
                Play Now
              </button>
              <button
                type="button"
                onClick={() => setNextCountdown(null)}
                className="h-9 px-3 rounded-lg border border-white/15 text-xs text-slate-300 cursor-pointer"
              >
                Cancel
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

              {nextEpisode && onSelectEpisode && (
                <button
                  type="button"
                  onClick={() => onSelectEpisode(nextEpisode)}
                  className="h-9 px-3 rounded-lg border border-white/15 bg-white/5 hover:bg-white/15 text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <SkipForward className="w-3.5 h-3.5 text-[#FFC400]" />
                  <span>Next Episode</span>
                </button>
              )}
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
