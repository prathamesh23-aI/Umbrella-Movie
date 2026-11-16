import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  ExternalLink,
  Globe,
  Pause,
  Play,
  Plus,
  RefreshCw,
  ShieldAlert,
  SlidersHorizontal,
} from 'lucide-react';
import {
  SUPPORTED_AD_COUNTRIES,
  useAdvertising,
} from '../context/AdvertisingContext';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import {
  AUCTIONR_AD_URL,
  getDirectAdSettings,
  refreshAllAdPlacements,
  setDirectAdSettings,
  triggerDirectAd,
} from '../lib/adNetwork';
import type {
  AdAnalyticsResponse,
  AdDeviceTarget,
  AdFormat,
  AdPlacement,
} from '../types/umbrella';
import { PopcornMascot } from './PopcornMascot';

const FORMAT_OPTIONS: { id: AdFormat; label: string }[] = [
  { id: 'display_banner', label: 'Display Banner' },
  { id: 'native_ad', label: 'Native Advertisement' },
  { id: 'video_preroll', label: 'Video Pre-Roll' },
  { id: 'video_midroll', label: 'Video Mid-Roll' },
  { id: 'sponsored_placement', label: 'Sponsored Placement' },
];

const PLACEMENT_OPTIONS: { id: AdPlacement; label: string }[] = [
  { id: 'homepage', label: 'Homepage' },
  { id: 'movie_details', label: 'Movie Details' },
  { id: 'movie_catalog', label: 'Movie Catalog' },
  { id: 'video_player', label: 'Video Player' },
  { id: 'between_sections', label: 'Between Content Sections' },
];

export function AdRevenueDashboard() {
  const { notify } = useAuth();
  const {
    consentLevel,
    setConsentPreference,
    viewerCountry,
    setViewerCountry,
    viewerDevice,
    setViewerDevice,
    simulateAdBlock,
    setSimulateAdBlock,
    browserAdBlockDetected,
    diagnostics,
  } = useAdvertising();

  const [analytics, setAnalytics] = useState<AdAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  // Campaign creation form state
  const [title, setTitle] = useState('');
  const [advertiser, setAdvertiser] = useState('');
  const [format, setFormat] = useState<AdFormat>('display_banner');
  const [placement, setPlacement] = useState<AdPlacement>('homepage');
  const [targetCountry, setTargetCountry] = useState('ALL');
  const [targetDevices, setTargetDevices] = useState<AdDeviceTarget>('all');
  const [cpmUsd, setCpmUsd] = useState('15.50');
  const [cpcUsd, setCpcUsd] = useState('0.65');
  const [headline, setHeadline] = useState('');
  const [ctaLabel, setCtaLabel] = useState('Explore Featured Title');

  // Direct Link / Popunder Ad Settings
  const [directAdSettings, setDirectAdSettingsState] = useState(() => getDirectAdSettings());

  const handleToggleDirectAd = (enabled: boolean) => {
    setDirectAdSettings({ enabled });
    setDirectAdSettingsState((prev) => ({ ...prev, enabled }));
    notify(enabled ? 'Auctionr Popunder / Direct Monetization activated.' : 'Auctionr Popunder paused.', 'info');
  };

  const handleUpdateInterval = (minutes: number) => {
    setDirectAdSettings({ intervalMinutes: minutes });
    setDirectAdSettingsState((prev) => ({ ...prev, intervalMinutes: minutes }));
    notify(`Frequency cap set to 1 ad per ${minutes} minutes.`, 'success');
  };

  const handleTestPopunder = () => {
    const opened = triggerDirectAd({ force: true, source: 'dashboard_test' });
    if (opened) {
      notify('Auctionr ad tab opened successfully!', 'success');
    } else {
      notify('Pop-up was blocked by browser. Please allow popups to test.', 'error');
    }
  };

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getAdAnalytics();
      setAnalytics(data);
    } catch (err) {
      notify(
        err instanceof Error
          ? err.message
          : 'Failed to load advertising analytics.',
        'error'
      );
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics, simulateAdBlock, viewerCountry, viewerDevice, consentLevel]);

  const handleToggleCampaign = async (id: string) => {
    try {
      await api.toggleAdCampaignStatus(id);
      await loadAnalytics();
      notify('Campaign schedule status updated.', 'success');
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Could not update campaign.',
        'error'
      );
    }
  };

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !advertiser.trim() || !headline.trim()) return;
    setCreating(true);
    try {
      await api.createAdCampaign({
        title: title.trim(),
        advertiser: advertiser.trim(),
        format,
        placements: [placement],
        targetCountries: targetCountry === 'ALL' ? ['ALL'] : [targetCountry],
        targetDevices,
        cpmUsd: Number(cpmUsd) || 14.0,
        cpcUsd: Number(cpcUsd) || 0.6,
        headline: headline.trim(),
        ctaLabel: ctaLabel.trim() || 'Explore Featured Stream',
      });
      setTitle('');
      setAdvertiser('');
      setHeadline('');
      await loadAnalytics();
      notify('New advertising campaign scheduled and active.', 'success');
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Failed to create campaign.',
        'error'
      );
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-10">
      {/* Interactive Ad-Block, Country & Privacy Preview Toolbar */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#111827] p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span className="text-[#FFC400] font-semibold">
                Primary Monetization Engine
              </span>
              <span aria-hidden="true">·</span>
              <span>Advertising Revenue Management</span>
              <span aria-hidden="true">·</span>
              <span>Premium Membership: Disabled</span>
              <span aria-hidden="true">·</span>
              <span>Donations: Disabled</span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
              Live Privacy, Ad-Blocker & Geo-Targeting Simulator
            </h2>
          </div>

          <button
            type="button"
            onClick={() => void loadAnalytics()}
            className="h-9 px-3.5 rounded-lg border border-white/15 bg-[#080B18] hover:border-[#FFC400] text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer self-start lg:self-auto whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#FFC400] ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Telemetry</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Ad-Blocker State Toggle */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-400">
              Ad-Block Detection Preview
            </label>
            <div className="flex items-center gap-1 p-1 rounded-xl border border-white/10 bg-[#080B18]">
              <button
                type="button"
                onClick={() => setSimulateAdBlock(false)}
                className={`flex-1 h-8 px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  !simulateAdBlock
                    ? 'bg-[#FFC400] text-[#080B18]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Ads Active
              </button>
              <button
                type="button"
                onClick={() => setSimulateAdBlock(true)}
                className={`flex-1 h-8 px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  simulateAdBlock
                    ? 'bg-[#E53935] text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Ad-Blocker On
              </button>
            </div>
          </div>

          {/* Country Targeting Selector */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-400">
              Simulated Viewer Country
            </label>
            <select
              value={viewerCountry}
              onChange={(e) => setViewerCountry(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-white/10 bg-[#080B18] text-xs sm:text-sm text-white"
            >
              {SUPPORTED_AD_COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name} ({c.code})
                </option>
              ))}
            </select>
          </div>

          {/* Device Placement Selector */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-400">
              Simulated Device Profile
            </label>
            <div className="flex items-center gap-1 p-1 rounded-xl border border-white/10 bg-[#080B18]">
              {(['desktop', 'mobile'] as const).map((dev) => (
                <button
                  key={dev}
                  type="button"
                  onClick={() => setViewerDevice(dev)}
                  className={`flex-1 h-8 px-3 rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer whitespace-nowrap ${
                    viewerDevice === dev
                      ? 'bg-[#FFC400] text-[#080B18]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {dev}
                </button>
              ))}
            </div>
          </div>

          {/* Privacy Consent Mode */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-400">
              Viewer Consent Level
            </label>
            <div className="flex items-center gap-1 p-1 rounded-xl border border-white/10 bg-[#080B18]">
              <button
                type="button"
                onClick={() => setConsentPreference('personalized')}
                className={`flex-1 h-8 px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  consentLevel === 'personalized'
                    ? 'bg-[#FFC400] text-[#080B18]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Personalized
              </button>
              <button
                type="button"
                onClick={() => setConsentPreference('contextual_only')}
                className={`flex-1 h-8 px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  consentLevel === 'contextual_only'
                    ? 'bg-[#FFC400] text-[#080B18]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Contextual
              </button>
            </div>
          </div>
        </div>

        {/* 4-Method Ethical Detection Status Strip */}
        <div className="pt-3 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3 text-xs text-slate-300">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <span className="font-semibold text-white inline-flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#FFC400]" />
              <span>Detection Checks:</span>
            </span>
            <span>
              1. Ad Container:{' '}
              <strong
                className={
                  diagnostics.containerAvailable
                    ? 'text-emerald-400 font-medium'
                    : 'text-amber-400 font-medium'
                }
              >
                {diagnostics.containerAvailable ? 'Available' : 'Unavailable'}
              </strong>
            </span>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <span>
              2. Provider Response:{' '}
              <strong
                className={
                  diagnostics.providerStatusOk
                    ? 'text-emerald-400 font-medium'
                    : 'text-amber-400 font-medium'
                }
              >
                {diagnostics.providerStatusOk ? '200 OK' : 'Blocked / Unfilled'}
              </strong>
            </span>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <span>
              3. Request Timeout:{' '}
              <strong className="text-emerald-400 font-medium">
                {diagnostics.requestTimedOut ? 'Timed Out (>2.5s)' : 'Nominal (<2.5s)'}
              </strong>
            </span>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <span>
              4. Visibility Validation:{' '}
              <strong
                className={
                  diagnostics.placementVisible
                    ? 'text-emerald-400 font-medium'
                    : 'text-amber-400 font-medium'
                }
              >
                {diagnostics.placementVisible ? 'Verified' : 'Hidden'}
              </strong>
            </span>
          </div>

          <span className="text-[11px] text-slate-400">
            Brave Shields & uBlock Origin respected · Zero script circumvention
          </span>
        </div>

        {/* Live Preview of Unavailable Ad Placement Mascot Message when Ad-Blocker is active */}
        {(simulateAdBlock || browserAdBlockDetected) && (
          <div className="rounded-xl border border-[#FFC400]/30 bg-[#080B18] p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <PopcornMascot size="sm" variant="ticket" badgeText="Fallback Active" />
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-[#FFC400]">
                  Active Ad-Blocker Fallback Preview
                </p>
                <p className="text-sm font-medium text-[#FFF8E7]">
                  “Our advertisements help keep Umbrella Movie running. Please consider supporting our platform.”
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSimulateAdBlock(false)}
              className="h-8 px-3.5 rounded-lg bg-[#FFC400] text-[#080B18] text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              Resume Standard Ads
            </button>
          </div>
        )}
      </section>

      {/* Ad Network Relay & Active Tags Configuration */}
      <section className="rounded-2xl border border-[#FFC400]/30 bg-gradient-to-r from-[#111827] via-[#111827]/95 to-[#1c2438] p-5 sm:p-6 space-y-5 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#FFC400]/20 text-[#FFC400] border border-[#FFC400]/40">
                Active Ad Network Tags & Relay
              </span>
              <span className="text-xs text-slate-400">Low Opacity (0.90) · 5-Min Auto-Refresh</span>
            </div>
            <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <span>Configured Monetization Units & Auto-Refresh Loop</span>
            </h3>
            <p className="text-xs text-slate-300 max-w-2xl">
              All ad scripts and banner containers are tuned with low-glare opacity and refresh every 5 minutes to continuously maximize impressions.
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                refreshAllAdPlacements();
                notify('Manual 5-minute ad refresh triggered across all active placements!', 'success');
              }}
              className="h-9 px-4 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#FFC400]" />
              <span>Refresh Ads Now</span>
            </button>
            <button
              type="button"
              onClick={handleTestPopunder}
              className="h-9 px-4 rounded-xl border border-[#FFC400]/40 bg-[#FFC400]/10 hover:bg-[#FFC400]/20 text-[#FFC400] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Test Direct Ad</span>
            </button>
          </div>
        </div>

        {/* 4 Active Placements Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl border border-white/10 bg-black/30 p-3 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-white font-semibold">Native Banner Widget</span>
              <span className="px-1.5 py-0.5 rounded text-[10px] bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">Active</span>
            </div>
            <p className="text-[11px] text-slate-400 font-mono truncate">#container-d92b0ae86835...</p>
            <p className="text-[11px] text-[#FFC400]">Auto-refreshes every 5 mins · Opacity 0.90</p>
          </div>

          <div className="rounded-xl border border-white/10 bg-black/30 p-3 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-white font-semibold">Social Bar Push Ad</span>
              <span className="px-1.5 py-0.5 rounded text-[10px] bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">Active</span>
            </div>
            <p className="text-[11px] text-slate-400 font-mono truncate">bancadeltempoidea.org/14/...</p>
            <p className="text-[11px] text-[#FFC400]">In-Page Alerts · Opacity 0.90</p>
          </div>

          <div className="rounded-xl border border-white/10 bg-black/30 p-3 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-white font-semibold">Popunder / OnClick Ad</span>
              <span className="px-1.5 py-0.5 rounded text-[10px] bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">Active</span>
            </div>
            <p className="text-[11px] text-slate-400 font-mono truncate">aarems.org/1/4a6186d8...</p>
            <p className="text-[11px] text-[#FFC400]">Cloudflare Async Bypassed</p>
          </div>

          <div className="rounded-xl border border-white/10 bg-black/30 p-3 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-white font-semibold">Auctionr SmartLink</span>
              <span className="px-1.5 py-0.5 rounded text-[10px] bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">Active</span>
            </div>
            <p className="text-[11px] text-slate-400 font-mono truncate">auctionr.org/4/c93af23d...</p>
            <p className="text-[11px] text-[#FFC400]">Frequency Cap: {directAdSettings.intervalMinutes}m</p>
          </div>
        </div>

        <div className="pt-3 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3 text-xs text-slate-300">
          <div className="flex items-center gap-3">
            <span className="text-slate-400">Direct Ad Frequency Capping:</span>
            <div className="flex items-center gap-1 p-0.5 rounded-lg border border-white/10 bg-[#080B18]">
              {[5, 10, 15, 30].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => handleUpdateInterval(mins)}
                  className={`h-7 px-2.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                    directAdSettings.intervalMinutes === mins
                      ? 'bg-[#FFC400] text-[#080B18]'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {mins}m
                </button>
              ))}
            </div>
          </div>

          <div className="text-[11px] text-slate-400 flex items-center gap-2">
            <span className="text-emerald-400 font-medium">Auto-Refresh: Every 5 Mins Active</span>
            <span aria-hidden="true">·</span>
            <span>All Impressions Tracked</span>
          </div>
        </div>
      </section>

      {/* Executive Revenue KPI Grid */}
      {analytics && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-[#FFC400]" />
              <span>Real-Time Advertising Performance</span>
            </h3>
            <span className="text-xs text-slate-400">
              Server-validated requests · No artificial impressions or clicks
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3.5">
            <div className="rounded-xl border border-white/[0.08] bg-[#111827] p-4 space-y-1">
              <p className="text-xs text-slate-400">Ad Requests</p>
              <p className="font-mono tabular-nums text-2xl font-bold text-white">
                {analytics.totals.adRequests.toLocaleString()}
              </p>
              <p className="text-[11px] text-slate-500">Total auctions</p>
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-[#111827] p-4 space-y-1">
              <p className="text-xs text-slate-400">Impressions</p>
              <p className="font-mono tabular-nums text-2xl font-bold text-emerald-400">
                {analytics.totals.successfulImpressions.toLocaleString()}
              </p>
              <p className="text-[11px] text-slate-500">Verified visible</p>
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-[#111827] p-4 space-y-1">
              <p className="text-xs text-slate-400">Unavailable Ads</p>
              <p className="font-mono tabular-nums text-2xl font-bold text-amber-400">
                {analytics.totals.unavailablePlacements.toLocaleString()}
              </p>
              <p className="text-[11px] text-slate-500">AdBlock / Unfilled</p>
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-[#111827] p-4 space-y-1">
              <p className="text-xs text-slate-400">Fill Rate</p>
              <p className="font-mono tabular-nums text-2xl font-bold text-white">
                {analytics.totals.fillRatePercent.toFixed(1)}%
              </p>
              <p className="text-[11px] text-slate-500">Served ratio</p>
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-[#111827] p-4 space-y-1">
              <p className="text-xs text-slate-400">Click-Through Rate</p>
              <p className="font-mono tabular-nums text-2xl font-bold text-white">
                {analytics.totals.ctrPercent.toFixed(2)}%
              </p>
              <p className="text-[11px] text-slate-500">
                {analytics.totals.clicks} verified clicks
              </p>
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-[#111827] p-4 space-y-1">
              <p className="text-xs text-slate-400">Effective CPM</p>
              <p className="font-mono tabular-nums text-2xl font-bold text-[#FFC400]">
                ${analytics.totals.effectiveCpmUsd.toFixed(2)}
              </p>
              <p className="text-[11px] text-slate-500">Per 1,000 views</p>
            </div>

            <div className="rounded-xl border border-[#FFC400]/30 bg-[#111827] p-4 space-y-1">
              <p className="text-xs text-[#FFC400] font-semibold">Est. Revenue</p>
              <p className="font-mono tabular-nums text-2xl font-bold text-white">
                ${analytics.totals.estimatedRevenueUsd.toFixed(2)}
              </p>
              <p className="text-[11px] text-slate-400">Primary revenue</p>
            </div>
          </div>
        </section>
      )}

      {/* Country-Wise Revenue & Format Breakdown Grids */}
      {analytics && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Country-Wise Revenue Breakdown */}
          <section className="lg:col-span-7 rounded-2xl border border-white/[0.08] bg-[#111827] overflow-hidden">
            <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-[#FFC400]" />
                <h3 className="font-display text-base font-bold text-white">
                  Country-Wise Revenue & Fill Performance
                </h3>
              </div>
              <span className="text-xs text-slate-400">Geo-targeted CPM tiers</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.08] text-[11px] text-slate-400">
                    <th className="py-2.5 px-4 font-medium">Country</th>
                    <th className="py-2.5 px-3 font-medium text-right">Requests</th>
                    <th className="py-2.5 px-3 font-medium text-right">Impressions</th>
                    <th className="py-2.5 px-3 font-medium text-right">Unavailable</th>
                    <th className="py-2.5 px-3 font-medium text-right">Fill Rate</th>
                    <th className="py-2.5 px-3 font-medium text-right">eCPM</th>
                    <th className="py-2.5 px-4 font-medium text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] text-xs">
                  {analytics.countryBreakdown.map((row) => (
                    <tr
                      key={row.countryCode}
                      className={`hover:bg-white/[0.03] ${
                        row.countryCode === viewerCountry ? 'bg-[#FFC400]/[0.05]' : ''
                      }`}
                    >
                      <td className="py-2.5 px-4 font-medium text-white">
                        {row.countryName}{' '}
                        <span className="font-mono text-slate-400">
                          ({row.countryCode})
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-300">
                        {row.adRequests}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-400">
                        {row.impressions}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-400">
                        {row.unavailablePlacements}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-200">
                        {row.fillRatePercent.toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-200">
                        ${row.effectiveCpmUsd.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#FFC400]">
                        ${row.estimatedRevenueUsd.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Supported Format Performance */}
          <section className="lg:col-span-5 rounded-2xl border border-white/[0.08] bg-[#111827] overflow-hidden">
            <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">
                Performance by Ad Format
              </h3>
              <span className="text-xs text-slate-400">5 supported formats</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.08] text-[11px] text-slate-400">
                    <th className="py-2.5 px-4 font-medium">Format</th>
                    <th className="py-2.5 px-3 font-medium text-right">Impr.</th>
                    <th className="py-2.5 px-3 font-medium text-right">CTR</th>
                    <th className="py-2.5 px-4 font-medium text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] text-xs">
                  {analytics.formatBreakdown.map((item) => (
                    <tr key={item.format} className="hover:bg-white/[0.03]">
                      <td className="py-2.5 px-4 font-medium text-white">
                        {item.label}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-300">
                        {item.impressions}/{item.adRequests}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-300">
                        {item.ctrPercent.toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#FFC400]">
                        ${item.estimatedRevenueUsd.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* Campaign Scheduler & Active Inventory */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Active Campaigns List */}
        <section className="lg:col-span-7 rounded-2xl border border-white/[0.08] bg-[#111827] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-lg font-bold text-white">
                Scheduled Advertising Campaigns
              </h3>
              <p className="text-xs text-slate-400">
                Manage active placements across Homepage, Catalog, Detail Pages, and Video Player
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {analytics?.campaigns.map((camp) => (
              <div
                key={camp.id}
                className="rounded-xl border border-white/[0.08] bg-[#080B18] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span
                      className={
                        camp.status === 'active'
                          ? 'text-emerald-400 font-semibold inline-flex items-center gap-1'
                          : 'text-amber-400 font-semibold inline-flex items-center gap-1'
                      }
                    >
                      {camp.status === 'active' ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <ShieldAlert className="w-3.5 h-3.5" />
                      )}
                      <span>{camp.status === 'active' ? 'Active' : 'Paused'}</span>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#FFC400] font-medium">
                      {camp.format.replace(/_/g, ' ')}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{camp.advertiser}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      CPM ${camp.cpmUsd.toFixed(2)}
                    </span>
                  </div>
                  <h4 className="font-display text-sm font-bold text-white truncate">
                    {camp.title}
                  </h4>
                  <p className="text-xs text-slate-400 truncate">
                    Placements: {camp.placements.join(', ')} · Countries:{' '}
                    {camp.targetCountries.join(', ')} · Device: {camp.targetDevices}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void handleToggleCampaign(camp.id)}
                  className={`h-9 px-3.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap ${
                    camp.status === 'active'
                      ? 'border-white/15 bg-[#111827] text-slate-200 hover:text-white'
                      : 'border-[#FFC400]/50 bg-[#FFC400]/15 text-[#FFC400]'
                  }`}
                >
                  {camp.status === 'active' ? (
                    <>
                      <Pause className="w-3.5 h-3.5" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Activate</span>
                    </>
                  )}
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Create New Campaign Form */}
        <section className="lg:col-span-5 rounded-2xl border border-white/[0.08] bg-[#111827] p-6 space-y-4">
          <div>
            <h3 className="font-display text-lg font-bold text-white">
              Schedule New Ad Campaign
            </h3>
            <p className="text-xs text-slate-400">
              Configure format, placement zone, country targeting, and base CPM
            </p>
          </div>

          <form onSubmit={handleCreateCampaign} className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-300">
                Campaign Name
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Winter 4K Laser Projector Spotlight"
                className="w-full h-10 px-3 rounded-lg border border-white/15 bg-[#080B18] text-sm text-white placeholder:text-slate-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-300">
                Advertiser Brand
              </label>
              <input
                type="text"
                required
                value={advertiser}
                onChange={(e) => setAdvertiser(e.target.value)}
                placeholder="e.g. Helios Cinema Optics"
                className="w-full h-10 px-3 rounded-lg border border-white/15 bg-[#080B18] text-sm text-white placeholder:text-slate-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Format</label>
                <select
                  value={format}
                  onChange={(e) => {
                    const nextFmt = e.target.value as AdFormat;
                    setFormat(nextFmt);
                    if (nextFmt === 'video_preroll' || nextFmt === 'video_midroll') {
                      setPlacement('video_player');
                    }
                  }}
                  className="w-full h-10 px-2.5 rounded-lg border border-white/15 bg-[#080B18] text-xs text-white"
                >
                  {FORMAT_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">
                  Primary Placement
                </label>
                <select
                  value={placement}
                  onChange={(e) => setPlacement(e.target.value as AdPlacement)}
                  className="w-full h-10 px-2.5 rounded-lg border border-white/15 bg-[#080B18] text-xs text-white"
                >
                  {PLACEMENT_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Country</label>
                <select
                  value={targetCountry}
                  onChange={(e) => setTargetCountry(e.target.value)}
                  className="w-full h-10 px-2.5 rounded-lg border border-white/15 bg-[#080B18] text-xs text-white"
                >
                  <option value="ALL">Global (ALL)</option>
                  {SUPPORTED_AD_COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Device</label>
                <select
                  value={targetDevices}
                  onChange={(e) => setTargetDevices(e.target.value as AdDeviceTarget)}
                  className="w-full h-10 px-2.5 rounded-lg border border-white/15 bg-[#080B18] text-xs text-white"
                >
                  <option value="all">All Devices</option>
                  <option value="desktop">Desktop</option>
                  <option value="mobile">Mobile</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">
                  Base CPM ($)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="1"
                  value={cpmUsd}
                  onChange={(e) => setCpmUsd(e.target.value)}
                  className="w-full h-10 px-2.5 rounded-lg border border-white/15 bg-[#080B18] text-xs font-mono tabular-nums text-white"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-300">
                Creative Headline
              </label>
              <input
                type="text"
                required
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="e.g. Bring IMAX-Scale Laser Projection to Your Living Room"
                className="w-full h-10 px-3 rounded-lg border border-white/15 bg-[#080B18] text-sm text-white placeholder:text-slate-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">
                  CTA Button Label
                </label>
                <input
                  type="text"
                  value={ctaLabel}
                  onChange={(e) => setCtaLabel(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-white/15 bg-[#080B18] text-xs text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">
                  Click CPC ($)
                </label>
                <input
                  type="number"
                  step="0.05"
                  min="0.1"
                  value={cpcUsd}
                  onChange={(e) => setCpcUsd(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-white/15 bg-[#080B18] text-xs font-mono tabular-nums text-white"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={creating}
              className="w-full h-10 rounded-xl bg-[#FFC400] hover:bg-[#FFD133] text-[#080B18] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              <span>{creating ? 'Scheduling...' : 'Launch Ad Campaign'}</span>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
