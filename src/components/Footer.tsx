import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { PopcornMascot } from './PopcornMascot';
import { JoinTelegramLink } from './TelegramButton';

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
    title: 'Help Center & Viewer Guide',
    body: [
      'Keyboard Shortcuts: Press Space or K to play/pause, F for fullscreen, M to mute, and Left/Right arrow keys to jump backward or forward by 10 seconds.',
      'Server Switcher: If an active server experiences buffering, use the Server selector dropdown directly inside the video player to switch between any of our 7 HD multi-audio streaming servers (Cineverse HD, GD mirror HD, Nexus HD, Vidrift HD, VIDOUT HD, Filmu HD, Vidbolt HD).',
      'Adaptive Quality: Use the player control bar settings to switch between Auto (1080p HLS) or manual resolution tiers.',
      'Playback Reports: Open any title detail page and select Report Issue to submit diagnostics directly to our engineering desk.',
    ],
  },
  contact: {
    title: 'Contact Support & Legal Desk',
    body: [
      'General Viewer Support: support@umbrellamovie.com — Average response time within 24 hours.',
      'DMCA & Copyright Takedowns: legal@umbrellamovie.com — Processed promptly within 1 to 4 business days.',
      'Licensing & Partnerships: partnerships@umbrellamovie.com — For distributor inquiries and verified catalog syndication.',
      'Official Portal: https://umbrellamovie.com',
    ],
  },
  disclaimer: {
    title: 'Content & Usage Disclaimer',
    body: [
      'Welcome to Umbrella Movie (https://umbrellamovie.com). This disclaimer provides essential information regarding the usage of our website and services. By accessing and using our website, you acknowledge and agree to comply with the terms and conditions outlined in this disclaimer.',
      'Content Availability: Umbrella Movie does not host, store, or transmit any multimedia video files on its servers. None of the files listed on this website are hosted on our servers. All video streams and multimedia files are hosted on external third-party file hosts and streaming networks. We provide indexing and links to external websites that host the content. We do not guarantee the availability, accuracy, or quality of the content provided by these third-party websites. Users are solely responsible for verifying the authenticity and legality of the content before accessing or streaming it.',
      'Third-Party Websites: Umbrella Movie may contain links and embedded players from external websites that are not owned or controlled by us. We do not endorse or assume responsibility for the content, privacy policies, or practices of these third-party websites. Users should review the respective terms, conditions, and privacy policies of these websites before engaging with them.',
      'Copyright Infringement: Umbrella Movie respects the intellectual property rights of creators and organizations. We do not knowingly or intentionally host or promote copyrighted content without proper authorization. If you believe that your copyrighted material has been indexed without proper permission, please contact us promptly to address the issue.',
      'User Responsibility: Users are solely responsible for their actions while using our website. Any reliance on the content provided or indexed on Umbrella Movie is at the user’s own risk. We are not liable for any damages, losses, or legal claims resulting from the use of our website or the content accessed through it.',
      'Changes to Disclaimer: Umbrella Movie reserves the right to modify or update this disclaimer at any time without prior notice. It is the user’s responsibility to review this page periodically for any changes. By continuing to use Umbrella Movie, you acknowledge that you have read and understood this disclaimer.',
    ],
  },
  dmca: {
    title: 'DMCA Copyright & Takedown Policy',
    body: [
      'Umbrella Movie (https://umbrellamovie.com) complies with the Digital Millennium Copyright Act (DMCA) and applicable international copyright frameworks.',
      'Inadvertent Inclusion Notice: If we have indexed or linked content that belongs to you or your organization by mistake, we are truly sorry. We apologize for that and assure you that this was unintentional and will be promptly rectified upon notice.',
      'How to File a Notice: If you are the rightful copyright owner or authorized representative of content indexed on our website, please email us with the required documentation so we can take immediate action:',
      '• Your Full Legal Name and Organization / Company Name.',
      '• Official Contact Details (verifiable business email, phone number, and mailing address).',
      '• The specific URL(s) on https://umbrellamovie.com where the copyrighted material is referenced.',
      '• Verifiable Proof of Copyright Ownership (registration certificate, official distribution URL, or legal documentation).',
      '• A statement confirming you have a good-faith belief that the disputed use is not authorized by the copyright owner, its agent, or the law.',
      'Submission Email: Send all removal notices to legal@umbrellamovie.com. Please keep correspondence polite and professional. We delist and remove matching postings as quickly as possible, usually within 1 to 4 business days.',
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    body: [
      'Who We Are: Our website address is: https://umbrellamovie.com. Umbrella Movie is committed to maintaining user trust with strict data privacy principles.',
      'User Accounts: For users that register on our website, we store the personal information provided in their user profile (display name, email, encrypted password hash, and playback preferences). All users can see, edit, or delete their profile information at any time. Website administrators also maintain security auditing to protect user accounts.',
      'Cookies & Sessions: If you visit our login page, we set a temporary cookie to determine if your browser accepts cookies; this contains no personal data and is discarded when you close your browser. When you log in, we set up secure session cookies to save your authentication and display choices. Login session cookies last for your active session, or two weeks if you select "Remember Me". Logging out clears session cookies immediately.',
      'Comments & Feedback: When visitors leave comments, feedback, or issue reports on the site, we collect the submitted data, timestamp, and the visitor’s IP address and browser user-agent string to aid in spam and abuse prevention.',
      'Embedded Content: Video players and media streams on this site include embedded content from third-party hosts. Embedded content from external websites behaves in the exact same way as if the visitor visited the other website directly. These external providers may collect data about you, use cookies, embed additional third-party tracking, and monitor your interaction with that embedded content.',
      'Data Sharing: If you request a password reset, your IP address is included in the reset email for fraud prevention. We do not sell or trade user data or viewing history with external brokers.',
      'How Long We Retain Data: Account profiles, watch progress, and submitted feedback are retained while your account remains active. Users can request an export of their personal data or complete account deletion at any time by contacting privacy@umbrellamovie.com.',
      'Where Data Is Sent: Automated security checks and visitor comments may be verified through automated anti-spam and threat detection services.',
    ],
  },
  copyright: {
    title: 'Copyrighted Contents & Delisting Policy',
    body: [
      'Hosting Clarification: Please note that Umbrella Movie (https://umbrellamovie.com) does not host any copyrighted multimedia video files on its servers. The content on our website contains only metadata and links shared on the public internet. None of the files listed on this website are stored on our servers; all files are hosted on external third-party file hosts.',
      'Takedown Service: We offer a dedicated, rapid service to remove links and content from our website if the copyright holder requests so. Removal requests are valid and processed if all of the following conditions are met:',
      '• You, or your company, are the verified copyright holder or authorized legal agent of the content in question.',
      '• You provide the exact, specific URL(s) to the content page on https://umbrellamovie.com.',
      '• You provide the complete official name(s) of the copyrighted work in question.',
      '• You send the removal request using an official, verifiable corporate or domain email address.',
      'How to Submit: If your request complies with these rules, please email our legal desk at: legal@umbrellamovie.com. Please keep the correspondence polite and professional. We review and remove verified postings promptly, usually within 1 to 4 business days.',
    ],
  },
  terms: {
    title: 'Terms of Service',
    body: [
      'By accessing and using Umbrella Movie (https://umbrellamovie.com), you agree to be bound by these Terms of Service and all applicable regulations.',
      'Platform Role: Umbrella Movie functions as an entertainment catalog, discovery index, and streaming interface. We do not host, store, or upload media files to our infrastructure. All video playback is rendered via external third-party embeds.',
      'User Conduct: You agree to use the service for personal, non-commercial entertainment only. You agree not to attempt security penetration, automated scraping, or disruption of site infrastructure.',
      'Profiles & Accounts: Accounts support multiple profiles, including dedicated Kids profiles with maturity protection. You are responsible for maintaining the confidentiality of your account credentials.',
      'Limitation of Liability: Umbrella Movie is provided on an "as is" and "as available" basis. We disclaim all warranties regarding third-party stream continuity, audio-visual quality, or external content uptime.',
      'Policy Updates: Umbrella Movie reserves the right to modify these terms at any time. Continued use of the platform constitutes acceptance of updated terms.',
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
  requestedTopic,
  onTopicHandled,
}: {
  onNavigateHome: () => void;
  requestedTopic?: FooterTopic;
  onTopicHandled?: () => void;
}) {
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
            <JoinTelegramLink
              label="Join Us on Telegram"
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-[#29B6F6]/40 bg-[#29B6F6]/10 hover:bg-[#29B6F6]/20 text-[#7DD3FC] hover:text-white font-semibold transition-colors"
            />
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
        {/* Semantic Keyword & Discoverability Section */}
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 pt-8 pb-6 border-t border-white/[0.06] text-slate-400 text-xs leading-relaxed space-y-4">
          <h2 className="text-sm font-bold text-slate-200">
            Watch Movies Online Free on Umbrella Movie — The Best Free Movie Streaming Site
          </h2>
          <p>
            Welcome to <strong className="text-slate-300">Umbrella Movie</strong>, your premier destination to <strong className="text-[#FFC400]">watch movies online free</strong> and stream complete web series in full HD. As one of the <strong className="text-slate-300">best free movie websites</strong> and a fast, unblocked <strong className="text-slate-300">moviebox online</strong> alternative, Umbrella Movie indexes over 4,000+ titles with 7 high-speed backup streaming servers, adaptive 1080p playback, and zero buffer lag.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
            <div className="space-y-1">
              <h3 className="font-semibold text-slate-300">Free Movies & Series Streaming</h3>
              <p className="text-[11px] text-slate-500">
                Stream movies free online with 7 high-speed backup servers. Enjoy zero buffering, adaptive 1080p playback, and multi-language audio.
              </p>
            </div>
            <div className="space-y-1">
              <h3 className="font-semibold text-slate-300">Free Movie Sites Reddit Pick</h3>
              <p className="text-[11px] text-slate-500">
                Recommended across streaming communities as a clean, reliable movie website alternative to MovieBox, FMovies, SolarMovie, and LookMovie.
              </p>
            </div>
            <div className="space-y-1">
              <h3 className="font-semibold text-slate-300">Watch Free Movies Anywhere</h3>
              <p className="text-[11px] text-slate-500">
                Stream on mobile phones, tablets, smart TVs, or desktop without subscription or hidden fees. Unblocked cinema accessible 24/7.
              </p>
            </div>
            <div className="space-y-1">
              <h3 className="font-semibold text-slate-300">Massive Cinema Library</h3>
              <p className="text-[11px] text-slate-500">
                From Hollywood blockbusters to trending Indian cinema, Korean dramas, and anime, discover full movies and complete series updated daily.
              </p>
            </div>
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
          <div className="w-full max-w-2xl rounded-2xl glass-dropdown p-6 sm:p-7 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto border border-white/10 bg-[#080B18]/95 backdrop-blur-xl">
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
              <div className="space-y-4 text-sm text-slate-300 leading-relaxed">
                {LEGAL_COPY[topic].body.map((paragraph, index) => {
                  if (paragraph.startsWith('• ')) {
                    return (
                      <p key={index} className="pl-3 sm:pl-4 flex items-start gap-2.5 text-slate-200">
                        <span className="text-[#FFC400] font-bold text-base leading-none select-none">•</span>
                        <span>{paragraph.slice(2)}</span>
                      </p>
                    );
                  }
                  const colonIdx = paragraph.indexOf(': ');
                  if (colonIdx > 0 && colonIdx < 35) {
                    const heading = paragraph.slice(0, colonIdx);
                    const rest = paragraph.slice(colonIdx + 2);
                    return (
                      <p key={index}>
                        <strong className="text-white font-semibold">{heading}:</strong>{' '}
                        <span>{rest}</span>
                      </p>
                    );
                  }
                  return <p key={index}>{paragraph}</p>;
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
