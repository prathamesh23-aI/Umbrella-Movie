import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { api } from '../lib/api';
import type {
  AdConsentLevel,
  AdDecisionResponse,
  AdFormat,
  AdPlacement,
  AdUnavailableReason,
} from '../types/umbrella';
import { useAuth } from './AuthContext';

export interface AdDetectionDiagnostics {
  containerAvailable: boolean;
  providerStatusOk: boolean;
  requestTimedOut: boolean;
  placementVisible: boolean;
  lastCheckedAt: string;
}

interface AdvertisingContextValue {
  consentLevel: AdConsentLevel;
  hasChosenConsent: boolean;
  consentModalOpen: boolean;
  setConsentModalOpen: (open: boolean) => void;
  setConsentPreference: (level: AdConsentLevel) => void;
  viewerCountry: string;
  setViewerCountry: (country: string) => void;
  viewerDevice: 'desktop' | 'mobile';
  setViewerDevice: (device: 'desktop' | 'mobile') => void;
  simulateAdBlock: boolean;
  setSimulateAdBlock: (enabled: boolean) => void;
  browserAdBlockDetected: boolean;
  isAdBlocked: boolean;
  diagnostics: AdDetectionDiagnostics;
  refreshKey: number;
  requestAdPlacement: (params: {
    placement: AdPlacement;
    format?: AdFormat;
  }) => Promise<{
    decision: AdDecisionResponse | null;
    unavailableReason?: AdUnavailableReason;
  }>;
  trackImpression: (requestId: string) => Promise<void>;
  trackClick: (requestId: string) => Promise<void>;
  trackUnavailable: (
    requestId: string,
    reason: AdUnavailableReason
  ) => Promise<void>;
}

const AdvertisingContext = createContext<AdvertisingContextValue | null>(null);

const CONSENT_STORAGE_KEY = 'umbrella_ad_consent_level';
const COUNTRY_STORAGE_KEY = 'umbrella_ad_country';
const SIM_ADBLOCK_STORAGE_KEY = 'umbrella_simulate_adblock';

export const SUPPORTED_AD_COUNTRIES: { code: string; name: string }[] = [
  { code: 'US', name: 'United States' },
  { code: 'UK', name: 'United Kingdom' },
  { code: 'DE', name: 'Germany' },
  { code: 'JP', name: 'Japan' },
  { code: 'NL', name: 'Netherlands' },
  { code: 'IN', name: 'India' },
  { code: 'BR', name: 'Brazil' },
];

export function AdvertisingProvider({ children }: { children: ReactNode }) {
  const { notify } = useAuth();

  const [consentLevel, setConsentLevelState] = useState<AdConsentLevel>(() => {
    try {
      const saved = window.localStorage.getItem(CONSENT_STORAGE_KEY);
      return saved === 'contextual_only' ? 'contextual_only' : 'personalized';
    } catch {
      return 'personalized';
    }
  });

  const [hasChosenConsent, setHasChosenConsent] = useState<boolean>(() => {
    try {
      return Boolean(window.localStorage.getItem(CONSENT_STORAGE_KEY));
    } catch {
      return false;
    }
  });

  const [consentModalOpen, setConsentModalOpen] = useState(false);

  const [viewerCountry, setViewerCountryState] = useState<string>(() => {
    try {
      return window.localStorage.getItem(COUNTRY_STORAGE_KEY) || 'US';
    } catch {
      return 'US';
    }
  });

  const [viewerDevice, setViewerDevice] = useState<'desktop' | 'mobile'>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768
      ? 'mobile'
      : 'desktop'
  );

  const [simulateAdBlock, setSimulateAdBlockState] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(SIM_ADBLOCK_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  const [browserAdBlockDetected, setBrowserAdBlockDetected] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const [diagnostics, setDiagnostics] = useState<AdDetectionDiagnostics>({
    containerAvailable: true,
    providerStatusOk: true,
    requestTimedOut: false,
    placementVisible: true,
    lastCheckedAt: new Date().toISOString(),
  });

  const reportedImpressionsRef = useRef<Set<string>>(new Set());
  const reportedClicksRef = useRef<Set<string>>(new Set());
  const reportedUnavailableRef = useRef<Set<string>>(new Set());

  // Method 1: Ethical, read-only Ad Container Availability Check
  // Never bypasses Brave Shields or uBlock Origin; simply observes if standard ad slot geometry is collapsed.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const probe = document.createElement('div');
    probe.className = 'ad-banner adsbox doubleclick-placement';
    probe.setAttribute('aria-hidden', 'true');
    probe.style.position = 'absolute';
    probe.style.left = '-9999px';
    probe.style.width = '300px';
    probe.style.height = '250px';
    document.body.appendChild(probe);

    const timer = window.setTimeout(() => {
      const style = window.getComputedStyle(probe);
      const hiddenByExtension =
        probe.offsetHeight === 0 ||
        probe.offsetParent === null ||
        style.display === 'none' ||
        style.visibility === 'hidden';

      setBrowserAdBlockDetected(hiddenByExtension);
      setDiagnostics((prev) => ({
        ...prev,
        containerAvailable: !hiddenByExtension && !simulateAdBlock,
        placementVisible: !hiddenByExtension && !simulateAdBlock,
        lastCheckedAt: new Date().toISOString(),
      }));

      if (probe.parentNode) {
        probe.parentNode.removeChild(probe);
      }
    }, 180);

    return () => {
      window.clearTimeout(timer);
      if (probe.parentNode) {
        probe.parentNode.removeChild(probe);
      }
    };
  }, [simulateAdBlock]);

  // Privacy consent banner timer removed as requested
  // Previously auto-opened consentModalOpen after 10.5 seconds

  const setConsentPreference = useCallback(
    (level: AdConsentLevel) => {
      setConsentLevelState(level);
      setHasChosenConsent(true);
      setConsentModalOpen(false);
      setRefreshKey((k) => k + 1);
      try {
        window.localStorage.setItem(CONSENT_STORAGE_KEY, level);
      } catch {
        // ignore storage error
      }
      notify(
        level === 'personalized'
          ? 'Ad consent updated: Personalized & Country-Targeted Ads enabled.'
          : 'Ad consent updated: Contextual-only Ads enabled (privacy mode).',
        'info'
      );
    },
    [notify]
  );

  const setViewerCountry = useCallback(
    (country: string) => {
      setViewerCountryState(country);
      setRefreshKey((k) => k + 1);
      try {
        window.localStorage.setItem(COUNTRY_STORAGE_KEY, country);
      } catch {
        // ignore
      }
    },
    []
  );

  const setSimulateAdBlock = useCallback(
    (enabled: boolean) => {
      setSimulateAdBlockState(enabled);
      setRefreshKey((k) => k + 1);
      setDiagnostics((prev) => ({
        ...prev,
        containerAvailable: !enabled && !browserAdBlockDetected,
        providerStatusOk: !enabled,
        placementVisible: !enabled && !browserAdBlockDetected,
        lastCheckedAt: new Date().toISOString(),
      }));
      try {
        window.localStorage.setItem(SIM_ADBLOCK_STORAGE_KEY, enabled ? '1' : '0');
      } catch {
        // ignore
      }
    },
    [browserAdBlockDetected]
  );

  const isAdBlocked = simulateAdBlock || browserAdBlockDetected;

  const trackUnavailable = useCallback(
    async (requestId: string, reason: AdUnavailableReason) => {
      if (!requestId || reportedUnavailableRef.current.has(requestId)) return;
      reportedUnavailableRef.current.add(requestId);
      try {
        await api.recordAdEvent({
          requestId,
          eventType: 'unavailable',
          reason,
        });
      } catch {
        // ignore network error
      }
    },
    []
  );

  // Method 2 & 3: Advertising Provider Response Status + 2500ms Ad Request Timeout
  const requestAdPlacement = useCallback(
    async (params: { placement: AdPlacement; format?: AdFormat }) => {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 2500);

      try {
        const decision = await api.decideAd(
          {
            placement: params.placement,
            format: params.format,
            country: viewerCountry,
            device: viewerDevice,
            consent: consentLevel,
            simulateAdBlock: isAdBlocked,
          },
          controller.signal
        );
        window.clearTimeout(timeoutId);

        if (isAdBlocked || decision.providerStatus === 'blocked') {
          const reason: AdUnavailableReason = browserAdBlockDetected
            ? 'ad_container_unavailable'
            : 'provider_response_blocked';
          if (decision.requestId) {
            await trackUnavailable(decision.requestId, reason);
          }
          setDiagnostics((prev) => ({
            ...prev,
            providerStatusOk: false,
            requestTimedOut: false,
            lastCheckedAt: new Date().toISOString(),
          }));
          return { decision, unavailableReason: reason };
        }

        if (decision.providerStatus !== 'ok' || !decision.campaign) {
          if (decision.requestId) {
            await trackUnavailable(
              decision.requestId,
              'provider_response_blocked'
            );
          }
          return {
            decision,
            unavailableReason: 'provider_response_blocked' as const,
          };
        }

        setDiagnostics((prev) => ({
          ...prev,
          providerStatusOk: true,
          requestTimedOut: false,
          lastCheckedAt: new Date().toISOString(),
        }));
        return { decision };
      } catch (err) {
        window.clearTimeout(timeoutId);
        const isTimeout =
          err instanceof DOMException && err.name === 'AbortError';
        setDiagnostics((prev) => ({
          ...prev,
          providerStatusOk: false,
          requestTimedOut: isTimeout,
          lastCheckedAt: new Date().toISOString(),
        }));
        return {
          decision: null,
          unavailableReason: isTimeout
            ? ('ad_request_timeout' as const)
            : ('provider_response_blocked' as const),
        };
      }
    },
    [
      browserAdBlockDetected,
      consentLevel,
      isAdBlocked,
      trackUnavailable,
      viewerCountry,
      viewerDevice,
    ]
  );

  const trackImpression = useCallback(async (requestId: string) => {
    if (!requestId || reportedImpressionsRef.current.has(requestId)) return;
    reportedImpressionsRef.current.add(requestId);
    try {
      await api.recordAdEvent({
        requestId,
        eventType: 'impression',
      });
    } catch {
      // ignore transient error
    }
  }, []);

  const trackClick = useCallback(async (requestId: string) => {
    if (!requestId || reportedClicksRef.current.has(requestId)) return;
    reportedClicksRef.current.add(requestId);
    try {
      await api.recordAdEvent({
        requestId,
        eventType: 'click',
      });
    } catch {
      // ignore transient error
    }
  }, []);

  return (
    <AdvertisingContext.Provider
      value={{
        consentLevel,
        hasChosenConsent,
        consentModalOpen,
        setConsentModalOpen,
        setConsentPreference,
        viewerCountry,
        setViewerCountry,
        viewerDevice,
        setViewerDevice,
        simulateAdBlock,
        setSimulateAdBlock,
        browserAdBlockDetected,
        isAdBlocked,
        diagnostics,
        refreshKey,
        requestAdPlacement,
        trackImpression,
        trackClick,
        trackUnavailable,
      }}
    >
      {children}
    </AdvertisingContext.Provider>
  );
}

export function useAdvertising(): AdvertisingContextValue {
  const ctx = useContext(AdvertisingContext);
  if (!ctx) {
    throw new Error('useAdvertising must be used inside AdvertisingProvider');
  }
  return ctx;
}
