import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useAdvertising } from '../context/AdvertisingContext';
import { BrandLogo } from './BrandLogo';
import { PopcornMascot } from './PopcornMascot';

export type FooterTopic =
  | 'brand'
  | 'help'
  | 'contact'
  | 'privacy'
  | 'terms'
  | 'copyright'
  | 'disclaimer'
  | 'dmca'
  | null;

const LEGAL_COPY: Record<
  Exclude<FooterTopic, null | 'brand'>,
  { title: string; body: string[] }
> = {
  help: {
    title: 'Help Center',
    body: [
      'Keyboard Shortcuts: Press Space or K to play/pause, F for fullscreen, M to mute, and Left/Right arrows to seek 10 seconds.',
      'Adaptive Quality: Use the Quality selector in the player control bar to choose Auto (HLS) or a fixed resolution tier.',
      'Playback Issues: Open any movie detail page and select Report Issue to send diagnostics directly to our team.',
    ],
  },
  contact: {
    title: 'Contact Support',
    body: [
      'General & Licensing Inquiries: hello@umbrellamovie.tv',
      'Viewer Support Desk: support@umbrellamovie.tv — Average response time within 24 hours.',
      'Distribution Partnerships: Submit authorized open-license or studio distribution catalogs via our partner desk.',
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    body: [
      'Umbrella Movie collects only the account profile, watchlist, and playback progress data required to synchronize your viewing experience.',
      'Passwords are salted and hashed with scrypt on the server and session cookies are HTTP-only.',
      'We never sell viewer watching history to third-party data brokers.',
    ],
  },
  terms: {
    title: 'Terms of Service',
    body: [
      'All films, series, and clips hosted on Umbrella Movie are public-domain, Creative Commons licensed, or explicitly authorized for streaming.',
      'Accounts are personal and support up to five viewer profiles including age-appropriate Kids profiles.',
    ],
  },
  copyright: {
    title: 'Copyright & Takedown Process',
    body: [
      'Umbrella Movie respects intellectual property rights globally. Every title displays its license attribution.',
      'To file an authorized DMCA or rights notice, email legal@umbrellamovie.tv with the title URL, rights ownership proof, and contact signature.',
    ],
  },
  disclaimer: {
    title: 'Content & Licensing Disclaimer',
    body: [
      'Umbrella Movie lists titles only when the catalog record includes a public-domain, Creative Commons, or documented distribution authorization.',
      'Availability can vary by region and by the terms of the relevant license. Contact support if a title or attribution needs review.',
    ],
  },
  dmca: {
    title: 'DMCA & Rights Notices',
    body: [
      'Rights holders can send a takedown or licensing notice to legal@umbrellamovie.tv.',
      'Include the title URL, the protected work, your rights basis, and contact details so our team can review the request.',
    ],
  },
};

const BRAND_SWATCHES = [
  { name: 'Primary Yellow', hex: '#FFC400' },
  { name: 'Midnight Black', hex: '#080B18' },
  { name: 'Cinema Red', hex: '#E53935' },
  { name: 'Popcorn White', hex: '#FFF8E7' },
  { name: 'Accent Gold', hex: '#FFDA63' },
];

export function Footer({
  onNavigateHome,
  onOpenAdDashboard,
  requestedTopic,
  onTopicHandled,
}: {
  onNavigateHome: () => void;
  onOpenAdDashboard?: () => void;
  requestedTopic?: FooterTopic;
  onTopicHandled?: () => void;
}) {
  const { setConsentModalOpen } = useAdvertising();
  const [topic, setTopic] = useState<FooterTopic>(null);

  useEffect(() => {
    if (!requestedTopic) return;
    setTopic(requestedTopic);
    onTopicHandled?.();
  }, [requestedTopic, onTopicHandled]);

  return (
    <>
      <footer className="mt-20 border-t border-white/[0.08] bg-[#080B18]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-12 flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
          <div className="flex items-center gap-4">
            <PopcornMascot size="sm" />
            <div className="space-y-1.5">
              <BrandLogo onClick={onNavigateHome} />
              <p className="text-xs text-slate-400">
                Every Story. One Destination. Authorized & Open-License Cinema.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-400">
            {onOpenAdDashboard && (
              <button
                type="button"
                onClick={onOpenAdDashboard}
                className="text-[#FFC400] hover:underline transition-colors cursor-pointer font-medium"
              >
                Ad Revenue & Campaigns
              </button>
            )}
            <button
              type="button"
              onClick={() => setConsentModalOpen(true)}
              className="hover:text-[#FFC400] transition-colors cursor-pointer"
            >
              Ad Consent Settings
            </button>
            <button
              type="button"
              onClick={() => setTopic('brand')}
              className="hover:text-[#FFC400] transition-colors cursor-pointer"
            >
              Brand & Mascot Kit
            </button>
            <button
              type="button"
              onClick={() => setTopic('help')}
              className="hover:text-[#FFC400] transition-colors cursor-pointer"
            >
              Help Center
            </button>
            <button
              type="button"
              onClick={() => setTopic('contact')}
              className="hover:text-[#FFC400] transition-colors cursor-pointer"
            >
              Contact Support
            </button>
            <button
              type="button"
              onClick={() => setTopic('privacy')}
              className="hover:text-[#FFC400] transition-colors cursor-pointer"
            >
              Privacy Policy
            </button>
            <button type="button" onClick={() => setTopic('disclaimer')} className="hover:text-[#FFC400] transition-colors cursor-pointer">Disclaimer</button>
            <button type="button" onClick={() => setTopic('dmca')} className="hover:text-[#FFC400] transition-colors cursor-pointer">DMCA</button>
            <button
              type="button"
              onClick={() => setTopic('terms')}
              className="hover:text-[#FFC400] transition-colors cursor-pointer"
            >
              Terms of Service
            </button>
            <button
              type="button"
              onClick={() => setTopic('copyright')}
              className="hover:text-[#FFC400] transition-colors cursor-pointer"
            >
              Copyright & Takedown
            </button>
          </div>
        </div>
        <div className="border-t border-white/[0.06] py-4 px-4 sm:px-8 max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>© 2026 Umbrella Movie. Every Story. One Destination.</span>
          <span>Global Movie Streaming & Entertainment Discovery Platform</span>
        </div>
      </footer>

      {topic && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl rounded-2xl border border-white/15 bg-[#111827] p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-4">
              <h3 className="font-display text-xl font-bold text-white">
                {topic === 'brand'
                  ? 'Umbrella Movie — Brand & Mascot Guidelines'
                  : LEGAL_COPY[topic].title}
              </h3>
              <button
                type="button"
                onClick={() => setTopic(null)}
                className="w-9 h-9 rounded-lg border border-white/10 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {topic === 'brand' ? (
              <div className="space-y-6">
                <div className="flex flex-col items-center gap-3 rounded-xl border border-white/10 bg-[#080B18] p-5">
                  <PopcornMascot
                    size="lg"
                    variant="celebrate"
                    caption="Popcorn — Permanent Brand Ambassador under the bright yellow umbrella."
                  />
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-300">
                    Logo Lockup Variants
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-xl border border-white/10 bg-[#080B18] p-4 flex items-center justify-center">
                      <BrandLogo variant="dark" />
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-[#FFF8E7] p-4 flex items-center justify-center">
                      <BrandLogo variant="light" />
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-300">
                    Official Color Palette & Typography
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    {BRAND_SWATCHES.map((swatch) => (
                      <div
                        key={swatch.hex}
                        className="rounded-xl border border-white/10 bg-[#080B18] p-2.5 space-y-2"
                      >
                        <div
                          className="w-full h-10 rounded-lg border border-white/10"
                          style={{ backgroundColor: swatch.hex }}
                        />
                        <div>
                          <p className="text-[11px] font-semibold text-white truncate">
                            {swatch.name}
                          </p>
                          <p className="text-[10px] font-mono text-slate-400">
                            {swatch.hex}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                  <p className="text-xs text-slate-400 pt-1">
                    Typography: <strong className="text-white">Outfit</strong> rounded display headings paired with <strong className="text-white">DM Sans</strong> UI copy and <strong className="text-white">JetBrains Mono</strong> metrics.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-sm text-slate-300 leading-relaxed">
                {LEGAL_COPY[topic].body.map((paragraph, index) => (
                  <p key={index}>{paragraph}</p>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
