import { useEffect, useRef, useState, useCallback } from 'react';
import { RefreshCw, Sparkles } from 'lucide-react';

interface NativeAdBannerProps {
  className?: string;
  showCardWrapper?: boolean;
}

const CONTAINER_ID = 'container-d92b0ae86835e4ea1ac43e5eb10b8b85';
const BANNER_SCRIPT_SRC = 'https://bancadeltempoidea.org/21/d92b0ae86835e4ea1ac43e5eb10b8b85';
const REFRESH_INTERVAL_SECONDS = 300; // 5 minutes

export function NativeAdBanner({ className = '', showCardWrapper = true }: NativeAdBannerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [secondsRemaining, setSecondsRemaining] = useState(REFRESH_INTERVAL_SECONDS);
  const [refreshCount, setRefreshCount] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Trigger ad refresh on the native container
  const triggerRefresh = useCallback(() => {
    setIsRefreshing(true);
    const container = document.getElementById(CONTAINER_ID);

    try {
      // Check if the ad script attached its native .reload() method
      if (container && typeof (container as unknown as { reload?: () => void }).reload === 'function') {
        (container as unknown as { reload: () => void }).reload();
      } else {
        // Fallback: Re-inject the script tag with cache-buster
        const existingScript = document.querySelector(`script[src*="${BANNER_SCRIPT_SRC}"]`);
        if (existingScript && existingScript.parentNode) {
          existingScript.parentNode.removeChild(existingScript);
        }

        const script = document.createElement('script');
        script.type = 'text/javascript';
        script.async = true;
        script.setAttribute('data-cfasync', 'false');
        script.src = `${BANNER_SCRIPT_SRC}?_t=${Date.now()}`;
        document.body.appendChild(script);
      }
    } catch (err) {
      console.warn('[NativeAdBanner] Refresh error:', err);
    }

    setRefreshCount((prev) => prev + 1);
    setSecondsRemaining(REFRESH_INTERVAL_SECONDS);

    setTimeout(() => {
      setIsRefreshing(false);
    }, 800);
  }, []);

  // Initial script injection if not already in document
  useEffect(() => {
    const existing = document.querySelector(`script[src*="${BANNER_SCRIPT_SRC}"]`);
    if (!existing) {
      const script = document.createElement('script');
      script.type = 'text/javascript';
      script.async = true;
      script.setAttribute('data-cfasync', 'false');
      script.src = BANNER_SCRIPT_SRC;
      document.body.appendChild(script);
    }
  }, []);

  // 5-Minute Auto-Refresh Timer + 1-second Countdown
  useEffect(() => {
    const interval = setInterval(() => {
      setSecondsRemaining((prev) => {
        if (prev <= 1) {
          triggerRefresh();
          return REFRESH_INTERVAL_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [triggerRefresh]);

  const minutes = Math.floor(secondsRemaining / 60);
  const seconds = secondsRemaining % 60;
  const timeFormatted = `${minutes}:${seconds.toString().padStart(2, '0')}`;

  const content = (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/[0.06] text-xs text-slate-400">
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-[#FFC400]/15 text-[#FFC400] border border-[#FFC400]/30 inline-flex items-center gap-1">
            <Sparkles className="w-3 h-3" />
            <span>Sponsored Showcase</span>
          </span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className="text-[11px] text-slate-400">Low-Glare Cinematic Display (Opacity: 0.90)</span>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 font-mono text-[11px] text-slate-400">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Impression Refresh in {timeFormatted}</span>
            {refreshCount > 0 && (
              <span className="text-[#FFC400] text-[10px]">({refreshCount} {refreshCount === 1 ? 'refresh' : 'refreshes'})</span>
            )}
          </div>

          <button
            type="button"
            onClick={triggerRefresh}
            disabled={isRefreshing}
            title="Force refresh ad to test new impression"
            className="h-6 px-2 rounded-md border border-white/10 hover:border-white/20 bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white text-[11px] inline-flex items-center gap-1 cursor-pointer transition-colors"
          >
            <RefreshCw className={`w-3 h-3 ${isRefreshing ? 'animate-spin text-[#FFC400]' : ''}`} />
            <span>Refresh Now</span>
          </button>
        </div>
      </div>

      {/* Target Ad Container Required by bancadeltempoidea.org */}
      <div
        id={CONTAINER_ID}
        ref={containerRef}
        className="w-full min-h-[90px] flex items-center justify-center rounded-xl bg-black/20 text-xs text-slate-400 transition-opacity duration-300 overflow-hidden"
        style={{ opacity: 0.90 }}
      >
        <span className="animate-pulse text-[11px] text-slate-400 py-4">
          Loading sponsored showcase…
        </span>
      </div>
    </div>
  );

  if (!showCardWrapper) {
    return <div className={className}>{content}</div>;
  }

  return (
    <aside
      aria-label="Sponsored Ad Banner"
      className={`w-full max-w-5xl mx-auto rounded-2xl border border-white/[0.08] bg-gradient-to-b from-[#111827]/90 to-[#0b0f1c]/90 backdrop-blur-md p-4 sm:p-5 shadow-2xl transition-all duration-300 ${className}`}
    >
      {content}
    </aside>
  );
}
