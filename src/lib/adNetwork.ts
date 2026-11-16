/**
 * Umbrella Movie - High Performance Ad Network & Direct Monetization Relay
 * Integration for Auctionr / NRE Systems Direct SmartLink & OnClick Popunder
 */

import { api } from './api';

export const AUCTIONR_AD_URL = 'https://auctionr.org/4/c93af23d8b3ff6427095ad73936be11d';

const STORAGE_KEY_LAST_TRIGGER = 'umbrella_direct_ad_last';
const STORAGE_KEY_ENABLED = 'umbrella_direct_ad_enabled';
const STORAGE_KEY_INTERVAL_MIN = 'umbrella_direct_ad_interval_min';

// Default frequency cap: 1 popunder per 10 minutes to maintain premium UX
const DEFAULT_INTERVAL_MINUTES = 10;

export function getDirectAdSettings() {
  try {
    const enabled = window.localStorage.getItem(STORAGE_KEY_ENABLED) !== '0';
    const intervalRaw = window.localStorage.getItem(STORAGE_KEY_INTERVAL_MIN);
    const intervalMinutes = intervalRaw ? Math.max(1, parseInt(intervalRaw, 10)) : DEFAULT_INTERVAL_MINUTES;
    const lastTriggeredRaw = window.localStorage.getItem(STORAGE_KEY_LAST_TRIGGER);
    const lastTriggered = lastTriggeredRaw ? parseInt(lastTriggeredRaw, 10) : 0;
    return { enabled, intervalMinutes, lastTriggered };
  } catch {
    return { enabled: true, intervalMinutes: DEFAULT_INTERVAL_MINUTES, lastTriggered: 0 };
  }
}

export function setDirectAdSettings(settings: { enabled?: boolean; intervalMinutes?: number }) {
  try {
    if (settings.enabled !== undefined) {
      window.localStorage.setItem(STORAGE_KEY_ENABLED, settings.enabled ? '1' : '0');
    }
    if (settings.intervalMinutes !== undefined) {
      window.localStorage.setItem(STORAGE_KEY_INTERVAL_MIN, String(settings.intervalMinutes));
    }
  } catch {
    // ignore
  }
}

/**
 * Triggers the Direct Link / Popunder ad in a safe, new tab.
 * Respects frequency capping so users are not spammed.
 * Returns true if the ad was opened, false if throttled.
 */
export function triggerDirectAd(options: { force?: boolean; source?: string } = {}): boolean {
  if (typeof window === 'undefined') return false;

  const { enabled, intervalMinutes, lastTriggered } = getDirectAdSettings();
  if (!enabled && !options.force) return false;

  const now = Date.now();
  const cooldownMs = intervalMinutes * 60 * 1000;

  if (!options.force && now - lastTriggered < cooldownMs) {
    return false;
  }

  try {
    const pop = window.open(AUCTIONR_AD_URL, '_blank', 'noopener,noreferrer');
    if (pop) {
      window.localStorage.setItem(STORAGE_KEY_LAST_TRIGGER, String(now));
      // Try to track ad impression event silently
      void api.recordAdEvent({
        requestId: `popunder-${now}`,
        eventType: 'impression',
      }).catch(() => {});
      return true;
    }
  } catch (err) {
    console.warn('[AdNetwork] Popup was blocked or restricted:', err);
  }

  return false;
}

let listenerAttached = false;

/**
 * Attaches a delegated one-time click trigger so the first natural user interaction
 * triggers the frequency-capped popunder smoothly.
 */
export function initDirectAdListener(): () => void {
  if (typeof window === 'undefined' || listenerAttached) {
    return () => {};
  }

  const handleClick = (e: MouseEvent) => {
    // Ignore clicks on ad controls or administrative buttons
    const target = e.target as HTMLElement | null;
    if (target && target.closest('[data-no-popunder="true"]')) {
      return;
    }

    const opened = triggerDirectAd({ source: 'user_click' });
    if (opened) {
      // Keep listener attached so after cooldown it can trigger again seamlessly
    }
  };

  window.addEventListener('click', handleClick, { passive: true });
  listenerAttached = true;

  return () => {
    window.removeEventListener('click', handleClick);
    listenerAttached = false;
  };
}

export const AD_NETWORK_TAGS = {
  aaremsPopunder: 'https://aarems.org/1/4a6186d863911235fb15875b535c2b43',
  bancadeltempoBanner: 'https://bancadeltempoidea.org/21/d92b0ae86835e4ea1ac43e5eb10b8b85',
  bancadeltempoContainerId: 'container-d92b0ae86835e4ea1ac43e5eb10b8b85',
  bancadeltempoSocialBar: 'https://bancadeltempoidea.org/14/c5eab7d34608e467447a6966172747b2',
};

export const AUTO_REFRESH_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes

export function refreshAllAdPlacements() {
  if (typeof window === 'undefined') return;

  // 1. Refresh Native Banner Container
  const container = document.getElementById(AD_NETWORK_TAGS.bancadeltempoContainerId);
  if (container && typeof (container as unknown as { reload?: () => void }).reload === 'function') {
    try {
      (container as unknown as { reload: () => void }).reload();
    } catch {
      // ignore
    }
  }

  // 2. Dispatch event for listening components
  window.dispatchEvent(
    new CustomEvent('umbrella:refresh-ads', { detail: { timestamp: Date.now() } })
  );

  // 3. Update localStorage timestamp
  try {
    window.localStorage.setItem('umbrella_last_5min_ad_refresh', String(Date.now()));
  } catch {
    // ignore
  }
}

/**
 * Initializes a standing 5-minute recurring refresh cycle to maximize impressions
 */
export function start5MinuteAdRefreshLoop(): () => void {
  if (typeof window === 'undefined') return () => {};

  const intervalId = window.setInterval(() => {
    refreshAllAdPlacements();
  }, AUTO_REFRESH_INTERVAL_MS);

  return () => {
    window.clearInterval(intervalId);
  };
}

