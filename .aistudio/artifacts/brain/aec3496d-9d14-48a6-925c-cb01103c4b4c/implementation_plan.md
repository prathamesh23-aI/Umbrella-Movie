# Umbrella Movie — Advertising Revenue Management Module

Enable privacy-respecting advertising as the primary revenue engine for Umbrella Movie across web and mobile viewports—combining dynamic display, native, sponsored, and skippable video pre-roll/mid-roll placements with respectful ad-blocker detection featuring the Popcorn mascot and a real-time Revenue Analytics & Campaign Management dashboard.

---

## User Review & Critical Decisions

> [!IMPORTANT]
> The following architectural and UX decisions incorporate your confirmed choices and establish how advertising, privacy, and revenue analytics operate across Umbrella Movie:

- **Confirmed Decision — Skippable Video Pre-Roll & Mid-Roll Ads**: Video advertisements inside the movie player run with a 5-second countdown timer (`Skip Ad in 5s` → `Skip Ad`), seamlessly transitioning into or resuming main feature playback while recording verified server-side impressions and clicks.
- **Confirmed Decision — Integrated Ad Revenue & Campaigns Dashboard Tab**: A dedicated **Ad Revenue & Campaigns** workspace tab lives inside the **Account & Dashboard** view, providing KPI telemetry (Ad Requests, Impressions, Unavailable/Blocked Placements, Fill Rate, CTR, eCPM, Estimated Revenue), a Country-Wise Revenue breakdown, and Campaign Scheduling controls.
- **Confirmed Decision — Live Ad-Block & Geo-Targeting Preview Controls**: An interactive preview bar in the dashboard (and quick-toggle in ad placements) lets you test ad-blocked states (triggering the Popcorn mascot support message without blocking content), switch simulated viewer countries (`US`, `UK`, `DE`, `JP`, `IN`, `BR`, `NL`), and adjust privacy consent levels in real time.
- **Strict Privacy & Anti-Circumvention Posture**: Detection relies strictly on ethical, non-invasive checks (container availability, provider response status, request timeout, and placement visibility). The platform never bypasses Brave Shields or uBlock Origin, never disguises ads, never silently reloads blocked scripts, and never forces users to disable their ad blocker (`continue_browsing: true`).

---

## 1. Overview & Core Concept

- **What It Does**: Establishes a full-stack, modular Advertising Revenue Management system as Umbrella Movie's primary monetization model (`premium_membership: false`, `donations: false`). It serves context-aware campaigns across five placement zones, validates ad availability ethically, renders a friendly Popcorn mascot support card when ads are unavailable, and tracks authentic request/impression/click/unfilled metrics on the backend.
- **Target Audience / Persona**:
  - **Streamers & Viewers**: Watch free open-license cinema supported by clearly labeled, responsive ads with full privacy consent control and zero playback lockouts if using an ad blocker.
  - **Platform Operators & Ad Managers**: Monitor fill rate, eCPM, CTR, country-level revenue performance, and active campaign schedules from the Dashboard.
- **Key Value**: Maximizes sustainable ad monetization while honoring user privacy, preventing fake impressions or artificial clicks, and ensuring unavailable ads never break layout or video playback.

---

## 2. User Experience & Visual Design

### Key User Flows
1. **Privacy & Ad Consent Preferences**:
   - Viewers can manage contextual vs. personalized ad consent via a non-intrusive consent banner/settings control. Contextual ads still serve when personalization is declined, respecting regional privacy standards.
2. **Browsing with Active Ad Placements**:
   - **Homepage**: Features a responsive **Sponsored Spotlight Banner** below the hero swimlanes and a **Between-Content Display Banner** separating discovery sections.
   - **Movie Catalog & Genre Views**: Integrates **Native Advertisement Cards** and **Sponsored Placements** clearly labeled as `Sponsored` using clean unboxed metadata (`·`) that match the 1440px grid geometry without masquerading as organic editorial items.
   - **Movie Detail Page**: Displays a contextual **Display Banner** placement alongside film metadata and recommendations.
3. **Watching with Video Pre-Roll & Mid-Roll Ads**:
   - Starting a film or episode requests a targeted **Video Pre-Roll** campaign from the ad service. A top-left badge indicates `Sponsored · Ad 1 of 1` with a bottom-right **5-second countdown button** (`Skip Ad in 5s` → `Skip Ad`) and an advertiser call-to-action link.
   - During longer playback sessions, a scheduled **Video Mid-Roll** triggers at the configured cue point with the same 5-second skippable UX, then resumes the movie at the exact frame.
4. **Browsing or Watching with an Ad Blocker Active (Unavailable Placements)**:
   - When the multi-step detector identifies an unavailable placement (container collapsed/hidden, provider status unavailable, or request timeout), the slot gracefully transforms into a compact, non-blocking **Popcorn Mascot Support Card**:
     - Displays the 3D Popcorn mascot with the exact message: *"Our advertisements help keep Umbrella Movie running. Please consider supporting our platform."*
     - Includes a **"Continue Browsing"** action that dismisses or collapses the notice—never locking content or nagging the viewer.
   - In the Video Player, if pre-roll or mid-roll ads are unavailable/blocked, playback starts or resumes immediately with a brief, non-blocking mascot notice.
5. **Managing Revenue Analytics & Campaigns (Dashboard Tab)**:
   - Switching to the **Ad Revenue & Campaigns** tab in **Account & Dashboard** reveals:
     - **Interactive Simulation Toolbar**: Toggle Simulated Ad-Blocker (`Active` vs `Blocked / Shielded`), switch Viewer Country (`United States`, `United Kingdom`, `Germany`, `Japan`, `Netherlands`, `India`, `Brazil`), and toggle Consent Mode (`Personalized` vs `Contextual Only`).
     - **Executive Revenue KPI Strip**: Tabular-numeral cards for **Ad Requests**, **Successful Impressions**, **Unavailable Placements**, **Fill Rate (%)**, **Click-Through Rate (%)**, **Effective CPM ($)**, and **Estimated Revenue ($)**.
     - **Country-Wise Revenue & Fill Table**: High-density data grid showing requests, impressions, blocked count, eCPM, and estimated revenue per country.
     - **Campaign Manager & Scheduler**: Create, pause/resume, or inspect campaigns across formats (`Display Banner`, `Native Ad`, `Video Pre-Roll`, `Video Mid-Roll`, `Sponsored Placement`), target countries, device types (`Desktop`, `Mobile`, `All`), and CPM rates.

### Visual Identity & Theme
- **Aesthetic Direction**: Dark cinema luxury (`#080B18` primary canvas, `#111827` structural surfaces) paired with precision SaaS analytics (`tabular-nums`, crisp 1px `border-white/[0.08]` dividers, single-elevation depth).
- **Color Palette & Accents**:
  - **60% Dominant Neutral Canvas**: Deep Midnight Navy (`#080B18`).
  - **30% Structural Surfaces**: Slate Obsidian (`#111827`) with subtle hairline borders.
  - **10% Accent Budget**: Umbrella Yellow (`#FFC400`) for primary CTAs, active tabs, and skip timers; Cinema Red (`#E53935`) reserved for alerts; Emerald (`#16A34A`) and Amber (`#D97706`) paired with explicit text labels for campaign status.
- **Typography & Hierarchy**:
  - Display headings in geometric sans with `text-wrap: balance`; body copy optimized for dark-mode legibility; all revenue counters, CPM rates, countdown timers, and percentages rendered in monospace tabular numerals (`font-mono tabular-nums`).
  - Ad disclosure metadata rendered as clean, unboxed inline text (`Sponsored · Advertiser Name · Region`) adhering strictly to the Zero-Pill discipline.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1: Ethical Multi-Signal Ad-Block Detection Without Circumvention**
  - *Chosen Approach*: Combine four transparent signals—(1) DOM ad container availability/dimensions check, (2) advertising API provider response status, (3) strict request timeout guard (2.5s), and (4) `IntersectionObserver` / computed visibility validation—to classify a placement as `served` or `unavailable`.
  - *Why*: Accurately distinguishes genuine ad impressions from blocked or failed requests so revenue metrics aren't polluted by unrendered slots, while 100% respecting Brave Shields and uBlock Origin.
  - *Alternatives Considered*: Obfuscating ad URLs or re-injecting blocked script tags—rejected because it violates user privacy trust and explicit platform rules.
- **Decision 2: Server-Validated Impression & Click Deduplication**
  - *Chosen Approach*: Every ad request generates a signed/unique server `requestId` token. An impression or click is only credited when the client submits a valid `requestId` that has actually rendered in a visible placement and hasn't already been counted.
  - *Why*: Satisfies the requirement for **no fake impressions or artificial clicks** and ensures eCPM, Fill Rate, and CTR reflect real viewer engagement.
- **Decision 3: Primary Advertising Monetization Focus**
  - *Chosen Approach*: Configure platform monetization exclusively around Advertising (`primary_revenue: Advertising`, `premium_membership: false`, `donations: false`), removing any subscription paywalls or donation prompts so every movie and series is accessible via ad-supported streaming.
  - *Why*: Aligns directly with the business model specification while keeping the user experience frictionless.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

### Architecture & Component Diagram

```
┌──────────────────────────────────────────────────────────────────────────────┐
│                        UMBRELLA MOVIE CLIENT (React 19)                      │
├──────────────────────────────────────────────────────────────────────────────┤
│  ┌────────────────────────────────────────────────────────────────────────┐  │
│  │               AdvertisingProvider (Context & Consent Engine)           │  │
│  │  • Consent State (Personalized / Contextual) & Geo/Device Detection    │  │
│  │  • Multi-Method AdBlock Detector (Container + Status + Timeout + Vis)  │  │
│  │  • Live Preview Controls (Simulate AdBlock, Country, Device Override)  │  │
│  └───────────────┬────────────────────────────────────────┬───────────────┘  │
│                  │                                        │                  │
│                  ▼                                        ▼                  │
│  ┌──────────────────────────────────────┐  ┌──────────────────────────────┐  │
│  │     Multi-Format Ad Placements       │  │   VideoPlayerAdController    │  │
│  │  • Display Banner (Home / Detail)    │  │  • Pre-Roll Ad Before Stream │  │
│  │  • Native Ad Card (Catalog Grids)    │  │  • Scheduled Mid-Roll Cue    │  │
│  │  • Sponsored Placement (Swimlanes)   │  │  • 5s Countdown & Skip CTA   │  │
│  │  • Between-Sections Banner           │  │  • Instant Fallback on Block │  │
│  │  • Popcorn Mascot AdBlock Fallback   │  └──────────────┬───────────────┘  │
│  └───────────────┬──────────────────────┘                 │                  │
│                  │        ┌───────────────────────────────┘                  │
│                  ▼        ▼                                                  │
│  ┌────────────────────────────────────────────────────────────────────────┐  │
│  │          Ad Revenue & Campaigns Tab ( inside UserDashboardView )       │  │
│  │  • KPI Summary Strip (Requests, Impressions, Unfilled, CTR, eCPM, $)   │  │
│  │  • Country-Wise Revenue Breakdown Table & Format Performance           │  │
│  │  • Campaign Scheduler (Create / Pause / Target Country & Device)       │  │
│  └───────────────────────────────────┬────────────────────────────────────┘  │
└──────────────────────────────────────┼───────────────────────────────────────┘
                                       │ REST API (/api/ads/*)
                                       ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│                     EXPRESS AD SERVER & PERSISTENT STORE                     │
├──────────────────────────────────────────────────────────────────────────────┤
│  • GET  /api/ads/decide      → Match campaign by placement, country, device  │
│  • POST /api/ads/event       → Validate requestId & record impression/click  │
│                                or unavailable_placement (anti-fraud guard)   │
│  • GET  /api/ads/analytics   → Compute Fill Rate, CTR, eCPM, Country Revenue │
│  • POST /api/ads/campaigns   → Create / toggle scheduled ad campaigns        │
│  • POST /api/ads/consent     → Persist viewer privacy consent preferences    │
└──────────────────────────────────────────────────────────────────────────────┘
```

### Data Model & State
- **AdCampaign**: `id`, `title`, `advertiser`, `format` (`display_banner` | `native_ad` | `video_preroll` | `video_midroll` | `sponsored_placement`), `placements` (`homepage` | `movie_details` | `movie_catalog` | `video_player` | `between_sections`), `targetCountries` (ISO codes or `ALL`), `targetDevices` (`desktop` | `mobile` | `all`), `cpmUsd`, `cpcUsd`, `headline`, `body`, `ctaLabel`, `ctaUrl`, `mediaUrl`, `videoUrl`, `skipAfterSeconds` (default `5`), `midrollTriggerSec`, `startDate`, `endDate`, `status` (`active` | `paused`).
- **AdRequestToken & Event Ledger**:
  - Each `/api/ads/decide` call logs an `adRequest` record with `id`, `campaignId`, `placement`, `format`, `country`, `device`, `status` (`requested` → `impression` | `unavailable`), `clicked` (`boolean`), `revenueUsd`, and `timestamp`.
  - Server-side validation guarantees each `requestId` can transition to `impression` at most once and `clicked` at most once, preventing artificial inflation.
- **Revenue Analytics Aggregation**:
  - Dynamically computes **Total Ad Requests**, **Successful Impressions**, **Unavailable Placements**, **Fill Rate** ($\frac{\text{Impressions}}{\text{Requests}} \times 100$), **CTR** ($\frac{\text{Clicks}}{\text{Impressions}} \times 100$), **Effective CPM** ($\frac{\text{Total Revenue}}{\text{Impressions}} \times 1000$), **Estimated Total Revenue**, and **Country-Wise Breakdown** (`US`, `UK`, `DE`, `JP`, `NL`, `IN`, `BR`).

### Interactive Component & State Mapping
- **AdSlotContainer Component**:
  - Requests a campaign for its `placement` and `format` with a 2.5-second abort timeout.
  - Runs the 4-stage availability check (API response status, timeout check, container DOM presence, and computed visibility).
  - If available and rendered in viewport, fires `POST /api/ads/event` (`type: 'impression'`). Clicking the CTA fires `POST /api/ads/event` (`type: 'click'`) and navigates to the promoted catalog title or partner showcase.
  - If blocked or unavailable, fires `POST /api/ads/event` (`type: 'unavailable'`) and renders the **Popcorn Mascot Adblock Card** with the friendly support message and a working **"Continue Browsing"** button.
- **VideoPlayerModal Pre-Roll & Mid-Roll Integration**:
  - When a movie opens, checks for an active `video_preroll` campaign. If served, plays the pre-roll clip with a live 5-second countdown button (`Skip Ad in 5s` → `Skip Ad`). If blocked/unavailable, skips straight to the movie.
  - Watches playback progress and triggers a `video_midroll` break once when crossing the mid-roll cue timestamp, then resumes the feature film seamlessly.
- **Dashboard Ad Revenue & Campaigns View**:
  - Provides segmented sub-navigation inside **Account & Dashboard** (`Viewer Profile & Library` vs. `Ad Revenue & Campaigns`) so users and admins can inspect real-time metrics, test ad-blocker/country simulation states, and create or toggle campaigns with immediate feedback across the app.
