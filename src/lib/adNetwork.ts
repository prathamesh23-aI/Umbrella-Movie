/**
 * Umbrella Movie - High Performance Ad Network & Direct Monetization Relay
 * Integration for Adsterra Direct SmartLink & OnClick Monetization
 */

import { api } from './api';

export const ADSTERRA_DIRECT_AD_URL = 'https://asiafilm.org/4/d29e24671806e81dbec5412ce7427201';
export const HILLTOP_DIRECT_AD_URL = 'https://idolizedoffice.com/qNkYzg';
export const DIRECT_AD_URL = ADSTERRA_DIRECT_AD_URL;
export const ASIAFILM_AD_URL = ADSTERRA_DIRECT_AD_URL;
export const AUCTIONR_AD_URL = HILLTOP_DIRECT_AD_URL;

/**
 * Returns dynamic ad link rotating between Adsterra and HilltopAds for maximum revenue & fill rate
 */
export function getNextDirectAdUrl(): string {
  const count = getAdRedirectCount();
  return count % 2 === 0 ? ADSTERRA_DIRECT_AD_URL : HILLTOP_DIRECT_AD_URL;
}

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
 * STRICT ENFORCEMENT: Only allowed on movie server play buttons, never on the first page,
 * and NEVER redirects or opens more than ONE time per session!
 */
export function triggerDirectAd(options: { force?: boolean; source?: string; network?: 'adsterra' | 'hilltop' | 'rotate' } = {}): boolean {
  if (typeof window === 'undefined') return false;

  // Rule: Do not redirect more than one time to another page
  if (!options.force && getAdRedirectCount() >= 1) {
    return false;
  }

  const { enabled } = getDirectAdSettings();
  if (!enabled && !options.force) return false;

  const targetUrl = options.network === 'hilltop'
    ? HILLTOP_DIRECT_AD_URL
    : options.network === 'adsterra'
      ? ADSTERRA_DIRECT_AD_URL
      : getNextDirectAdUrl();

  try {
    // Grant authorization for the movie server play redirect
    (window as unknown as { __umbrellaAllowServerAdRedirect?: boolean }).__umbrellaAllowServerAdRedirect = true;
    (window as unknown as { __umbrellaAllowExplicitClick?: boolean }).__umbrellaAllowExplicitClick = true;
    const pop = window.open(targetUrl, '_blank', 'noopener,noreferrer');
    (window as unknown as { __umbrellaAllowServerAdRedirect?: boolean }).__umbrellaAllowServerAdRedirect = false;
    (window as unknown as { __umbrellaAllowExplicitClick?: boolean }).__umbrellaAllowExplicitClick = false;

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
    if (typeof window !== 'undefined') {
      (window as unknown as { __umbrellaAllowServerAdRedirect?: boolean }).__umbrellaAllowServerAdRedirect = false;
      (window as unknown as { __umbrellaAllowExplicitClick?: boolean }).__umbrellaAllowExplicitClick = false;
    }
  }

  return false;
}

/**
 * Opens Adsterra direct link explicitly when user clicks on an Adsterra player direct stream / sponsor link.
 */
export function openAdsterraDirectLink(source: string = 'player_direct_link'): void {
  triggerDirectAd({ force: true, source, network: 'adsterra' });
}

/**
 * Opens HilltopAds direct link explicitly when user clicks on a Hilltop player direct stream / sponsor link.
 */
export function openHilltopDirectLink(source: string = 'player_direct_link'): void {
  triggerDirectAd({ force: true, source, network: 'hilltop' });
}

/**
 * Disarmed on the first page: Ad redirection must only happen on movie server play buttons.
 */
export function initDirectAdListener(): () => void {
  return () => {};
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
