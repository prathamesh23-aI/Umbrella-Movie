/**
 * Umbrella Movie - High Performance Ad Network & Direct Monetization Relay
 * Integration for Asiafilm / NRE Systems Direct SmartLink & OnClick Popunder
 */

import { api } from './api';

export const ASIAFILM_AD_URL = 'https://asiafilm.org/4/d29e24671806e81dbec5412ce7427201';
export const DIRECT_AD_URL = ASIAFILM_AD_URL;
export const AUCTIONR_AD_URL = ASIAFILM_AD_URL; // legacy alias for backward compatibility

const STORAGE_KEY_ENABLED = 'umbrella_direct_ad_enabled';
const STORAGE_KEY_REDIRECT_COUNT = 'umbrella_ad_redirect_count';

export function getAdRedirectCount(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const sessionVal = sessionStorage.getItem(STORAGE_KEY_REDIRECT_COUNT);
    return sessionVal ? parseInt(sessionVal, 10) : 0;
  } catch {
    return 0;
  }
}

export function incrementAdRedirectCount(): void {
  if (typeof window === 'undefined') return;
  try {
    const current = getAdRedirectCount();
    sessionStorage.setItem(STORAGE_KEY_REDIRECT_COUNT, String(current + 1));
  } catch {
    // ignore
  }
}

export function getDirectAdSettings() {
  try {
    const enabled = window.localStorage.getItem(STORAGE_KEY_ENABLED) !== '0';
    return { enabled, redirectCount: getAdRedirectCount() };
  } catch {
    return { enabled: true, redirectCount: 0 };
  }
}

export function setDirectAdSettings(settings: { enabled?: boolean }) {
  try {
    if (settings.enabled !== undefined) {
      window.localStorage.setItem(STORAGE_KEY_ENABLED, settings.enabled ? '1' : '0');
    }
  } catch {
    // ignore
  }
}

/**
 * Triggers the Direct Link / Popunder ad in a safe, new tab.
 * STRICT ENFORCEMENT: Never redirects or opens more than ONE time per session!
 */
export function triggerDirectAd(options: { force?: boolean; source?: string } = {}): boolean {
  if (typeof window === 'undefined') return false;

  // Rule: Do not redirect more than one time to another page
  if (!options.force && getAdRedirectCount() >= 1) {
    return false;
  }

  const { enabled } = getDirectAdSettings();
  if (!enabled && !options.force) return false;

  try {
    const pop = window.open(AUCTIONR_AD_URL, '_blank', 'noopener,noreferrer');
    if (pop) {
      incrementAdRedirectCount();
      // Try to track ad impression event silently
      void api.recordAdEvent({
        requestId: `popunder-${Date.now()}`,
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
 * triggers the popunder AT MOST ONCE per session, then immediately self-destructs.
 */
export function initDirectAdListener(): () => void {
  if (typeof window === 'undefined' || listenerAttached) {
    return () => {};
  }

  // If already redirected once this session, never attach
  if (getAdRedirectCount() >= 1) {
    return () => {};
  }

  const handleClick = (e: MouseEvent) => {
    if (getAdRedirectCount() >= 1) {
      window.removeEventListener('click', handleClick);
      listenerAttached = false;
      return;
    }

    // Ignore clicks on ad controls or administrative buttons
    const target = e.target as HTMLElement | null;
    if (target && target.closest('[data-no-popunder="true"]')) {
      return;
    }

    const opened = triggerDirectAd({ source: 'user_click' });
    if (opened) {
      // Disarm immediately! Never trigger again this session.
      window.removeEventListener('click', handleClick);
      listenerAttached = false;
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
  asiafilmDirect: 'https://asiafilm.org/4/d29e24671806e81dbec5412ce7427201',
  aaremsPopunder: 'https://aarems.org/1/e28a5d113e623b13437bdab96eb72ec8',
  bancadeltempoBanner: 'https://bancadeltempoidea.org/21/0525f273094a2f306129531712855b43',
  bancadeltempoContainerId: 'container-0525f273094a2f306129531712855b43',
  bancadeltempoSocialBar: 'https://bancadeltempoidea.org/14/71a4fcab81f21cf0f95be6ce78ce8630',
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
