import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, EyeOff, Globe, ShieldAlert } from 'lucide-react';
import {
  SUPPORTED_AD_COUNTRIES,
  useAdvertising,
} from '../context/AdvertisingContext';
import type {
  AdDecisionResponse,
  AdFormat,
  AdPlacement,
  AdUnavailableReason,
} from '../types/umbrella';
import { PopcornMascot } from './PopcornMascot';
import { SmartImage } from './SmartImage';

interface AdSlotProps {
  placement: AdPlacement;
  format?: AdFormat;
  onSelectMovieSlug?: (slug: string) => void;
  onOpenAdDashboard?: () => void;
  compact?: boolean;
}

export function AdSlot({
  placement,
  format,
  onSelectMovieSlug,
  onOpenAdDashboard,
  compact = false,
}: AdSlotProps) {
  const {
    viewerCountry,
    viewerDevice,
    consentLevel,
    simulateAdBlock,
    setSimulateAdBlock,
    refreshKey,
    requestAdPlacement,
    trackImpression,
    trackClick,
    trackUnavailable,
  } = useAdvertising();

  const slotRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(true);
  const [decision, setDecision] = useState<AdDecisionResponse | null>(null);
  const [unavailableReason, setUnavailableReason] = useState<
    AdUnavailableReason | undefined
  >(undefined);
  const [dismissedSupportNotice, setDismissedSupportNotice] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setDismissedSupportNotice(false);

    requestAdPlacement({ placement, format })
      .then((res) => {
        if (!active) return;
        setDecision(res.decision);
        setUnavailableReason(res.unavailableReason);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [placement, format, refreshKey, requestAdPlacement]);

  // Method 4: Placement Visibility Validation before recording an impression
  useEffect(() => {
    if (
      loading ||
      unavailableReason ||
      !decision ||
      !decision.campaign ||
      !decision.requestId
    ) {
      return;
    }

    const el = slotRef.current;
    if (!el) return;

    const validateAndRecord = () => {
      const style = window.getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      const isHidden =
        style.display === 'none' ||
        style.visibility === 'hidden' ||
        style.opacity === '0' ||
        rect.width === 0 ||
        rect.height === 0;

      if (isHidden) {
        setUnavailableReason('placement_visibility_hidden');
        void trackUnavailable(
          decision.requestId,
          'placement_visibility_hidden'
        );
      } else {
        void trackImpression(decision.requestId);
      }
    };

    if (typeof IntersectionObserver !== 'undefined') {
      const observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              validateAndRecord();
              observer.disconnect();
              break;
            }
          }
        },
        { threshold: 0.25 }
      );
      observer.observe(el);
      return () => observer.disconnect();
    } else {
      validateAndRecord();
    }
  }, [
    decision,
    loading,
    trackImpression,
    trackUnavailable,
    unavailableReason,
  ]);

  if (dismissedSupportNotice) {
    return null;
  }

  if (loading) {
    return (
      <div
        className={`w-full rounded-2xl border border-white/[0.08] bg-[#111827]/60 animate-pulse ${
          compact ? 'h-32' : 'h-40 sm:h-44'
        }`}
        aria-label="Loading sponsored placement"
      />
    );
  }

  // Adblock User Experience: Friendly Popcorn Mascot Support Message
  // Respects Brave Shields & uBlock Origin — never forces disabling ad blocker.
  if (unavailableReason || !decision || !decision.campaign) {
    return (
      <section
        ref={slotRef}
        aria-label="Platform Support Notice"
        className="rounded-2xl border border-[#FFC400]/25 bg-[#111827]/90 p-5 sm:p-6 flex flex-col md:flex-row items-center justify-between gap-5"
      >
        <div className="flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left">
          <PopcornMascot size="sm" variant="ticket" badgeText="Ad-Supported" />
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 text-xs text-slate-400">
              <span className="text-[#FFC400] font-semibold">
                Advertising Placement Unavailable
              </span>
              <span aria-hidden="true">·</span>
              <span>Privacy & Ad-Blocker Respected</span>
              {unavailableReason && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-[11px] text-slate-400">
                    {unavailableReason.replace(/_/g, ' ')}
                  </span>
                </>
              )}
            </div>
            <p className="text-sm sm:text-base font-medium text-[#FFF8E7]">
              Our advertisements help keep Umbrella Movie running. Please consider supporting our platform.
            </p>
            <p className="text-xs text-slate-400">
              We never bypass Brave Shields or uBlock Origin, and you can continue streaming without restrictions.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5 shrink-0">
          {simulateAdBlock && (
            <button
              type="button"
              onClick={() => setSimulateAdBlock(false)}
              className="h-9 px-3.5 rounded-lg border border-[#FFC400]/40 bg-[#FFC400]/10 hover:bg-[#FFC400]/20 text-[#FFC400] text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Restore Ads (End Simulation)
            </button>
          )}
          <button
            type="button"
            onClick={() => setDismissedSupportNotice(true)}
            className="h-9 px-4 rounded-lg bg-[#FFC400] hover:bg-[#FFD133] text-[#080B18] text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            Continue Browsing
          </button>
        </div>
      </section>
    );
  }

  const { campaign } = decision;
  const countryLabel =
    SUPPORTED_AD_COUNTRIES.find((c) => c.code === viewerCountry)?.name ||
    viewerCountry;

  const handleCtaClick = () => {
    void trackClick(decision.requestId);
    if (campaign.ctaUrl) {
      window.open(campaign.ctaUrl, '_blank', 'noopener,noreferrer');
    } else if (campaign.ctaMovieSlug && onSelectMovieSlug) {
      onSelectMovieSlug(campaign.ctaMovieSlug);
    }
  };

  // Native Advertisement card style for catalog grids
  if (campaign.format === 'native_ad' && compact) {
    return (
      <article
        ref={slotRef}
        aria-label={`Sponsored: ${campaign.title}`}
        className="rounded-2xl border border-[#FFC400]/25 bg-[#111827] overflow-hidden flex flex-col justify-between p-4 gap-4"
      >
        <div className="flex items-start gap-3.5">
          <div className="w-20 aspect-[3/4] rounded-xl overflow-hidden border border-white/10 bg-[#080B18] shrink-0">
            <SmartImage
              src={campaign.mediaUrl}
              alt={campaign.title}
              fallbackTitle={campaign.advertiser}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="flex-1 min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
              <span className="text-[#FFC400] font-semibold">Sponsored</span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{campaign.advertiser}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{viewerCountry}</span>
            </div>
            <h3 className="font-display text-sm sm:text-base font-bold text-white leading-snug">
              {campaign.headline}
            </h3>
            <p className="text-xs text-slate-300 line-clamp-2 leading-relaxed">
              {campaign.body}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.08]">
          <span className="text-[11px] text-slate-400 font-mono tabular-nums">
            eCPM ${decision.effectiveCpmUsd.toFixed(2)} ·{' '}
            {consentLevel === 'personalized' ? 'Personalized' : 'Contextual'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSimulateAdBlock(true)}
              className="h-8 px-2.5 rounded-lg border border-white/10 text-[11px] text-slate-400 hover:text-white cursor-pointer whitespace-nowrap"
              title="Simulate Ad-Blocker on this placement"
            >
              Test AdBlock
            </button>
            <button
              type="button"
              onClick={handleCtaClick}
              className="h-8 px-3.5 rounded-lg bg-[#FFC400] hover:bg-[#FFD133] text-[#080B18] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>{campaign.ctaLabel}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </article>
    );
  }

  // Standard responsive Display Banner / Sponsored Placement
  return (
    <section
      ref={slotRef}
      aria-label={`Sponsored Advertisement: ${campaign.title}`}
      className="relative rounded-2xl border border-white/[0.08] bg-[#111827] overflow-hidden"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
        {/* Visual Preview Column */}
        <div className="lg:col-span-5 relative min-h-[180px] sm:min-h-[210px] bg-[#080B18]">
          <SmartImage
            src={campaign.mediaUrl}
            alt={campaign.title}
            fallbackTitle={campaign.advertiser}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t lg:bg-gradient-to-r from-[#111827] via-[#111827]/45 to-transparent" />
        </div>

        {/* Copy & Actions Column */}
        <div className="lg:col-span-7 p-5 sm:p-7 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            {/* Unboxed Metadata Line (Zero-Pill Discipline) */}
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span className="text-[#FFC400] font-semibold">
                {campaign.format === 'sponsored_placement'
                  ? 'Sponsored Placement'
                  : campaign.format === 'native_ad'
                    ? 'Native Advertisement'
                    : 'Display Advertisement'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-slate-200 font-medium">
                {campaign.advertiser}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <Globe className="w-3 h-3 text-[#FFC400]" />
                <span>{countryLabel}</span>
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {viewerDevice === 'mobile' ? 'Mobile' : 'Desktop'} · eCPM $
                {decision.effectiveCpmUsd.toFixed(2)}
              </span>
            </div>

            <h3
              className="font-display text-lg sm:text-2xl font-bold text-white"
              style={{ textWrap: 'balance' }}
            >
              {campaign.headline}
            </h3>

            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-2xl">
              {campaign.body}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/[0.08]">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCtaClick}
                className="h-10 px-5 rounded-xl bg-[#FFC400] hover:bg-[#FFD133] text-[#080B18] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <span>{campaign.ctaLabel}</span>
                <ArrowUpRight className="w-4 h-4" />
              </button>

              {onOpenAdDashboard && (
                <button
                  type="button"
                  onClick={onOpenAdDashboard}
                  className="h-10 px-3.5 rounded-xl border border-white/15 bg-[#080B18] hover:border-white/30 text-xs font-medium text-slate-200 cursor-pointer whitespace-nowrap"
                >
                  Ad Revenue Analytics
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setSimulateAdBlock(true)}
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-[#FFC400] transition-colors cursor-pointer whitespace-nowrap"
              title="Preview how Umbrella Movie handles ad blockers with the Popcorn mascot"
            >
              <EyeOff className="w-3.5 h-3.5" />
              <span>Preview Ad-Blocker Fallback</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
