# SEGEL (سيجل) — Complete Codebase Audit & Architectural Deep-Dive

**Document Version:** 1.0.0  
**Generated Date:** September 2026  
**Project Workspace:** `segel - v2 / segel - AMR`  
**Primary Tech Stack:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Firebase SDK v12 (Auth & Firestore), Gemini Vision API (generativelanguage.googleapis.com), Web NFC (NDEFReader), Recharts.

---

## TABLE OF CONTENTS
1. [Executive Overview & Repository Topology](#1-executive-overview--repository-topology)
2. [Project Root & Static Presentation Site](#2-project-root--static-presentation-site)
   - `index.html`
   - `scripts/main.js`
   - `styles/` (`tokens.css`, `base.css`, `components.css`, `sections.css`)
3. [Specifications & Orchestration Documentation](#3-specifications--orchestration-documentation)
   - `README.md`
   - `Segel_Claude_Code_Master_Prompt.md`
   - `Segel_Feature_Requirements_v2.md`
4. [Next.js Web Application (`segel-webapp/`) Architecture](#4-nextjs-web-application-segel-webapp-architecture)
   - App Shell & Global Configuration (`layout.tsx`, `page.tsx`, `globals.css`)
   - Authentication & Onboarding Routes (`/login`, `/onboarding`)
   - Patient Core Experience Routes (`/timeline`, `/capture`, `/review/[batchId]`, `/documents/[id]`)
   - Clinical Modules (`/medications`, `/labs`, `/alerts`)
   - Sharing & Public Portals (`/share`, `/c/[cardId]`, `/r/[grantId]`)
   - Settings & Emergency Config (`/settings`, `/settings/emergency`)
   - API Ingestion Pipeline (`/api/extract`)
5. [UI Components & Modal Subsystems](#5-ui-components--modal-subsystems)
   - `LabRouterModal.tsx`
   - `OTCCheckerDrawer.tsx`
   - `RefillModal.tsx`
   - `HealthReportModal.tsx`
   - `components/ui/button.tsx`
6. [Core Libraries, Engines & Data Layer (`lib/`)](#6-core-libraries-engines--data-layer-lib)
   - `lib/firebase.ts` & `lib/firestore.ts`
   - `lib/types.ts`
   - `lib/auth/AuthGuard.tsx` & `lib/auth/hashId.ts`
   - `lib/i18n/LangProvider.tsx` & `lib/i18n/index.ts`
   - `lib/ai/extract.ts`
   - `lib/rules/conflictDetection.ts`
   - `lib/rules/otcChecker.ts`
   - Empty Scaffolding Directories (`lib/emergency/`, `lib/normalize/`, `lib/grants/`)
7. [Database, Config & Assets](#7-database-config--assets)
   - `firestore.rules`
   - `.env.local`
   - `data/labPartners.json`
   - `public/manifest.json`
   - Project Manifests (`package.json`, `next.config.ts`, `tsconfig.json`)
8. [Comprehensive Inventory of Bugs, Security Vulnerabilities & Edge Cases](#8-comprehensive-inventory-of-bugs-security-vulnerabilities--edge-cases)

---

## 1. EXECUTIVE OVERVIEW & REPOSITORY TOPOLOGY

The Segel repository is organized as a hybrid project containing two parallel implementations:
1. **The Static Landing & Pitch Site** (located in the root folder): A pure HTML5/CSS3/Vanilla JS pitch deck and landing page built without build tools, tailored for hackathon judges, investors, and prospective partners.
2. **The Production Next.js PWA** (located in `segel-webapp/`): A full-stack Next.js 16 application delivering the actual end-to-end patient experience, OCR ingestion via Gemini Vision, deterministic interaction safety engine, emergency NFC card reader/writer, doctor access portal, and diagnostic booking flows.

```
segel - AMR/
├── index.html                           # Static presentation landing page
├── README.md                            # Pitch site documentation
├── Segel_Claude_Code_Master_Prompt.md   # Claude Code orchestration prompt
├── Segel_Feature_Requirements_v2.md     # Authoritative product specification
├── Segel_Proposal_v2_2.pdf              # Original competition proposal deck
├── scripts/
│   └── main.js                          # Header sync & scroll-reveal animations
├── styles/
│   ├── tokens.css                       # Design tokens & color palette
│   ├── base.css                         # CSS reset, typography & fluid layout
│   ├── components.css                   # Reusable UI component styles
│   └── sections.css                     # Page section layouts & animations
└── segel-webapp/                        # Next.js 16 Web Application
    ├── package.json
    ├── next.config.ts
    ├── tsconfig.json
    ├── firestore.rules                  # Firebase security rules
    ├── .env.local                       # Environment secrets (Firebase, Gemini)
    ├── data/
    │   └── labPartners.json             # Diagnostic labs catalog & test prices
    ├── public/
    │   └── manifest.json                # PWA manifest
    ├── lib/                             # Core business logic & SDK abstractions
    └── app/                             # Next.js App Router
```

---

## 2. PROJECT ROOT & STATIC PRESENTATION SITE

### `index.html` (39,748 bytes)
- **Purpose**: Serves as the interactive marketing landing page and hackathon proposal document.
- **Sections**:
  - **Header & Navigation**: Sticky blur bar with brand mark and links to `#problem`, `#how`, `#record`, `#model`, and `#privacy`.
  - **Hero**: Value proposition with primary CTA and interactive floating medical record simulation card.
  - **Sector Statistics**: Highlights 314 EHR hospitals, 1,145 private facilities, 21M outpatient visits, and UHIS digitization gaps.
  - **Problem Statement**: Breaks down repeated blood tests, uncoordinated multi-doctor drug conflicts, and lost consultation minutes.
  - **Four-Step Workflow**: Visualizes Capture, Structure, Reconcile, and Share.
  - **Record Schema**: Details the 5 Firestore collections (`diagnoses`, `prescriptions`, `labResults`, `documents`, `alerts`).
  - **AI Safety Matrix**: Clarifies the core ethical boundary: *Gemini extracts and translates; deterministic logic checks medical interactions.*
  - **Competitive Matrix**: Compares Segel against government UHIS, hospital EMRs, clinic software, and WhatsApp folders.
  - **NFC Architecture**: Explains zero-storage NFC bookmarking pointing to ephemeral links.
  - **Monetization & Legal Compliance**: Details B2B hospital/insurer tiers, zero patient fees, and Egyptian PDPL Law 151/2020 alignment.

### `scripts/main.js` (1,568 bytes)
- **Header Synchronization**: Listens for window scroll events and toggles `dataset.scrolled = "true"` on `#siteHeader` when `window.scrollY > 8`.
- **Intersection Observer**: Observes all `.reveal` DOM elements and attaches `.is-visible` when 15% of the element enters the viewport with a `-60px` bottom margin.
- **Motion Safety**: Detects `prefers-reduced-motion: reduce` and calls `showAll()` to immediately display elements without transition delays.

### `styles/` Design System
- **`tokens.css`**: Establishes the "Clinical Paper" aesthetic palette:
  - Deep Teal (`--teal: #0d6e6e`, `--teal-dark: #074646`), Warm Paper (`--paper: #fbf9f4`), Card Ground (`--card: #ffffff`), Dark Ink (`--body: #1c2b2b`), Muted Slate (`--muted: #5c6e6e`), Accent Gold (`--accent: #c8963e`).
  - Status tokens: `--ok: #1d7a5a` (green), `--warn: #a86b1a` (amber), `--alert: #b4462f` (brick red).
  - Fluid typography scale via `clamp()`, border radius scale, and custom bezier curve `--ease`.
- **`base.css`**: Box-sizing reset, root typography, fluid heading styles, skip-to-content accessibility link (`.skip-link`), and `:focus-visible` ring outlines.
- **`components.css`**: Buttons (`.btn--primary`, `.btn--outline`), cards with hover lift, status pills, horizontally scrollable data tables, numbered step indicators, and dark inverted theme styles.
- **`sections.css`**: Multi-column grid compositions, responsive breakpoints (768px, 1024px), orbit ring animations (`@keyframes spin`), card float animation (`@keyframes float`), and accessibility motion-reduction overrides.

---

## 3. SPECIFICATIONS & ORCHESTRATION DOCUMENTATION

### `README.md`
- Outlines the development instructions for the static site.
- **Identified Discrepancy**: Documents running `python3 -m http.server 4173 --directory web`, but there is no `web` folder in the repository—all files are at the root.

### `Segel_Claude_Code_Master_Prompt.md` (11,870 bytes)
- Configures Claude Code as the Lead Software Engineer for the IMPACT 2026 hackathon.
- Enforces the hierarchy of authority: `Segel_Feature_Requirements_v2.md` > `Segel_Proposal_v2_2.pdf` > Master Prompt.
- Establishes non-negotiable engineering principles:
  1. Strict separation between Gemini extraction and deterministic rule enforcement.
  2. Zero raw National ID persistence (client-side salted hashing only).
  3. No Cloud Functions required for the MVP (serverless Firestore security rules model).
  4. Ephemeral, expiring doctor consultation grants.

### `Segel_Feature_Requirements_v2.md` (32,516 bytes)
- The definitive product and architectural specification.
- Details the complete Firestore schema, security rules model, AI extraction pipeline schemas, OCR confidence scoring, field correction workflows, deterministic drug-drug conflict pairs, and the 14-point Definition of Done checklist.

---

## 4. NEXT.JS WEB APPLICATION (`segel-webapp/`) ARCHITECTURE

### App Shell & Global Configuration
- **`app/layout.tsx`**: Defines the HTML shell, Geist font variables, viewport tags, PWA metadata, `LangProvider`, and `AuthGuard`.
- **`app/page.tsx`**: Server-side redirect sending incoming requests from `/` to `/login`.
- **`app/globals.css`**: Tailwind CSS v4 `@theme inline` configuration mapping clinical CSS variables to standard Tailwind color classes (`bg-background`, `text-primary`, `border-border`).

### Authentication & Onboarding
- **`app/(auth)/login/page.tsx`**: Dual-mode login interface:
  - **Phone + OTP Flow**: Integrates Firebase `signInWithPhoneNumber` with an invisible `RecaptchaVerifier` container and 6-digit confirmation code input.
  - **Email + Password Flow**: Implements `signInWithEmailAndPassword` and `createUserWithEmailAndPassword` for rapid evaluation and testing.
  - Redirects existing patients to `/timeline` and new users to `/onboarding`.
- **`app/(auth)/onboarding/page.tsx`**: Three-step wizard:
  1. *National ID Input*: Validates 14 digits, extracts century, birthdate, sex, and governorate code mathematically, and hashes the ID using `hashNationalId()`.
  2. *Name Confirmation*: Pre-fills demographic information deduced from the National ID and captures the patient's full name.
  3. *Blood Type Selection*: Quick grid selection for A/B/AB/O (positive/negative) or option to skip. Generates a unique 16-character `cardId` via `nanoid` and initializes both `patients/{uid}` and `emergencyPublic/{cardId}` in Firestore.

### Patient Core Experience
- **`app/(patient)/layout.tsx`**: Sticky bottom mobile navigation bar with five active tabs: Timeline, Medications, Labs, Alerts, and Share.
- **`app/(patient)/timeline/page.tsx`**: Chronological feed of all uploaded medical documents, filtering tabs (All, Prescriptions, Labs, Scans), active alert count badge, and a Floating Action Button (FAB) routing to `/capture`. Houses the entry point to the Certified Medical Report.
- **`app/(patient)/capture/page.tsx`**: Document upload workflow supporting camera capture and gallery selection. Runs client-side HTML5 canvas compression, dispatches images to `/api/extract`, handles retry states, saves parsed results to `sessionStorage`, and routes to `/review/[batchId]`.
- **`app/(patient)/review/[batchId]/page.tsx`**: Side-by-side verification interface. Allows patients to inspect AI-extracted medications, doses, frequencies, lab values, and diagnoses, correct any low-confidence OCR errors, and commit the batch to Firestore subcollections (`documents`, `prescriptions`, `labResults`, `diagnoses`).
- **`app/(patient)/documents/[id]/page.tsx`**: Document detail viewer showing the original photo, OCR extraction metadata, verified fields, and associated items, with cascading deletion.

### Clinical Modules
- **`app/(patient)/medications/page.tsx`**: Medication manager grouping prescriptions into Active, Completed, and Discontinued. Houses the header banner trigger for the **OTC Drug Interaction Drawer** and instant pharmacy refill actions.
- **`app/(patient)/labs/page.tsx`**: Diagnostic dashboard grouping test results by test code. Renders SVG sparklines using Recharts with reference range threshold lines. Displays trend indicators (improving, worsening, stable) and direct triggers to the **Smart Lab Router Modal**.
- **`app/(patient)/alerts/page.tsx`**: Clinical alert center running `detectConflicts()` against current prescriptions and lab results on mount. Categorizes alerts by severity (High, Warning, Info) and provides one-tap doctor confirmation acknowledgments and lab booking CTAs for overdue tests.

### Sharing & Public Portals
- **`app/(patient)/share/page.tsx`**: Unified sharing and NFC management hub:
  1. *Emergency NFC Card*: Flashes the permanent emergency card URL (`/c/[cardId]`) to physical NTAG213 chips using the browser's Web NFC `NDEFReader` API.
  2. *Doctor Portal Generator*: Generates time-bound (24h, 48h, 7d) expiring access links (`/r/[grantId]`) with configurable permissions (`readOnly` vs `readWrite`), QR codes, and embedded snapshot backups.
- **`app/c/[cardId]/page.tsx`**: Public emergency card viewer accessible without login. Displays blood type badge, severe allergies, chronic conditions, critical medications, emergency contact dial buttons, and a direct "Call Ambulance — 123" button.
- **`app/r/[grantId]/page.tsx`**: Doctor consultation interface validating grant validity, revocation status, and expiry. Organizes the patient's record into collapsible sections (Alerts, Active Medications, Lab Trends, Diagnoses) and provides rapid **Clinical Action Stamps** for documenting consultation decisions.

### Settings & Emergency Configuration
- **`app/(patient)/settings/page.tsx`**: Profile management interface for updating emergency contacts, known allergies, chronic conditions, and language preferences.
- **`app/(patient)/settings/emergency/page.tsx`**: Granular privacy controls for the public NFC card. Allows patients to toggle whether blood type, allergies, conditions, critical medications, or contacts are visible publicly, updating `emergencyPublic/{cardId}` accordingly.

### API Ingestion Pipeline
- **`app/api/extract/route.ts`**: Edge/Serverless POST route receiving base64 image data and mime-type. Injects an expert clinical pharmacist prompt instructing Gemini Vision to decipher cursive Egyptian doctor handwriting, extract dosage conventions (e.g., 1x3, bid, tid), identify common Middle Eastern drug brands, and return strictly formatted JSON. Falls back across `gemini-flash-latest` and `gemini-3.6-flash`.

---

## 5. UI COMPONENTS & MODAL SUBSYSTEMS

### `LabRouterModal.tsx` (12,489 bytes)
- **Function**: Smart Lab Booking & Routing engine ("طالب تحاليل").
- **Capabilities**: Resolves test details from `data/labPartners.json`, displays clinical preparation and fasting instructions, toggles home sample collection with fee calculations, compares partner labs (Al Borg, El Mokhtabar, Cairo Lab), and generates digital vouchers with dynamic QR passes and discount codes.

### `OTCCheckerDrawer.tsx` (9,358 bytes)
- **Function**: Over-The-Counter medication safety checker ("اسأل قبل ما تشتري").
- **Capabilities**: Search input with quick-select chips for prevalent Egyptian OTC products (Brufen, Cataflam, Congestal, Voltaren, Antinal, Panadol). Cross-checks queries against active prescriptions via `otcChecker.ts`, displays severity badges, explains pharmacology in plain Arabic, and suggests safe alternatives with pharmacy discount coupons.

### `RefillModal.tsx` (11,775 bytes)
- **Function**: Instant repeat prescription fulfillment.
- **Capabilities**: Delivery vs pickup toggling, pharmacy partner selection (El Ezaby, Seif, 19011), address entry, instant 10–12% discount voucher code generation, and simulated dispatch notification.

### `HealthReportModal.tsx` (14,651 bytes)
- **Function**: Certified Health Report generator.
- **Capabilities**: Pulls patient profile, active prescriptions, lab history, and diagnoses into an official A4 medical summary document featuring institutional letterheads, PDPL Law 151/2020 compliance citations, verification hashes, and print-optimized CSS (`@media print`).

---

## 6. CORE LIBRARIES, ENGINES & DATA LAYER (`lib/`)

### `lib/firebase.ts` & `lib/firestore.ts`
- Initialises Firebase app, Auth, Firestore, and Analytics singletons.
- Data access functions for creating and querying `Patient`, `MedicalDocument`, `Prescription`, `Diagnosis`, `LabResult`, `Alert`, and `AccessGrant` records.

### `lib/types.ts`
- Core TypeScript interfaces and domain types mapping to the Firestore database schema and Gemini extraction outputs.

### `lib/auth/AuthGuard.tsx` & `lib/auth/hashId.ts`
- Client-side route protection checking auth state and profile existence.
- SHA-256 National ID hashing using browser Web Crypto API and `SALT = "segel-2026-impact-hackathon"`.

### `lib/i18n/LangProvider.tsx` & `lib/i18n/index.ts`
- Bilingual dictionary providing 89 translation keys for Arabic and English.
- React context managing active language, RTL flags, and translation resolution.

### `lib/ai/extract.ts`
- Client upload helper executing canvas image resizing and posting payloads to `/api/extract`.

### `lib/rules/conflictDetection.ts`
- Deterministic medical rule engine covering:
  - **Drug Class Conflicts**: Antiplatelet + Anticoagulant, NSAID + Anticoagulant, NSAID + Antiplatelet, Sulfonylurea + Biguanide.
  - **Duplicate Active Classes**: Flags multiple active drugs belonging to the same therapeutic class.
  - **Overdue Lab Rechecks**: Evaluates time elapsed since last HbA1c (3 months), Creatinine (6 months), and LDL (6 months).

### `lib/rules/otcChecker.ts`
- Evaluates Egyptian OTC brands against anticoagulants (bleeding/ulcer risk) and antihypertensives (fluid retention, renal stress, pseudoephedrine vasoconstriction).

---

## 7. DATABASE, CONFIG & ASSETS

### `firestore.rules`
- Security rules defining read/write permissions for `/emergencyPublic/{cardId}`, `/publicGrants/{grantId}`, and `/patients/{uid}`.

### `data/labPartners.json`
- Egyptian lab profiles including branch counts, turnaround times, discounts, home visit policies, base test prices, and fasting instructions.

### `public/manifest.json`
- PWA manifest defining standalone display mode, orientation, background color, and icons.

---

## 8. COMPREHENSIVE INVENTORY OF BUGS, SECURITY VULNERABILITIES & EDGE CASES

| # | Severity | File & Location | Description |
|---|---|---|---|
| **1** | **CRITICAL** | `firestore.rules:L30, L35` | **World-Readable Medical Records**: `allow read: if true;` on `/patients/{uid}` and all subcollections exposes all medical data to any unauthenticated client. |
| **2** | **CRITICAL** | `conflictDetection.ts:L140` | **Broken Overdue Lab Engine**: Calling `new Date(r.date)` on Firestore `Timestamp` objects produces `Invalid Date` (`NaN`), preventing overdue lab alerts from ever triggering. |
| **3** | **HIGH** | `firestore.rules:L17, L24` | **Insecure Public Writes**: `allow write: if isSignedIn();` on `emergencyPublic` and `publicGrants` allows any logged-in user to overwrite other patients' emergency cards and doctor links. |
| **4** | **HIGH** | `otcChecker.ts:L55` | **False-Positive OTC Matching**: Bidirectional `k.includes(query)` without string length bounds matches unrelated queries (e.g. typing "a" matches "Cataflam"). |
| **5** | **HIGH** | `app/r/[grantId]/page.tsx:L83` | **Ephemeral Doctor Notes**: Clinical action stamps and consultation notes are saved only to local React state and vanish on browser refresh. |
| **6** | **HIGH** | `hashId.ts:L5` | **Low-Entropy National ID Hashing**: Single-round SHA-256 with static salt is vulnerable to offline rainbow table precomputation given the predictable structure of 14-digit Egyptian National IDs. |
| **7** | **HIGH** | `public/manifest.json:L12` | **Missing PWA Icons**: Manifest references `/icon-192.png` and `/icon-512.png`, which do not exist in `/public`, causing 404 errors during manifest evaluation. |
| **8** | **MEDIUM** | `conflictDetection.ts:L25` | **Localization Inconsistency**: Clinical explanations in `conflictDetection.ts` are hardcoded in English despite being stored in `explanationAr`. |
| **9** | **MEDIUM** | `package.json:L13` | **Darwin Platform Lock**: Production dependency `@next/swc-darwin-arm64` can cause npm installation warnings or failures on Linux/Windows. |
| **10** | **MEDIUM** | `LangProvider.tsx:L28` | **RTL Portal Disconnection**: Applying `dir="rtl"` to an internal `div` rather than `document.documentElement` leaves dialogs, modals, and drawers rendering in LTR. |
| **11** | **MEDIUM** | `README.md:L8` | **Invalid Run Command**: Directs users to serve non-existent `web/` directory. |
| **12** | **MEDIUM** | `app/api/extract/route.ts:L18`| **Improper Fallback Key**: Falls back to `NEXT_PUBLIC_FIREBASE_API_KEY` for Gemini calls, which returns a 403 on Google Generative Language endpoints. |
