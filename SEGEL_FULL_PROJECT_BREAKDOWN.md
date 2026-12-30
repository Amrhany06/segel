# Segel (سجل) — Comprehensive Technical Architecture & Complete Feature Specification

> **Hackathon pitch document, not a description of the current app.** Where the two differ, the code and the
> [README](README.md) are right. In particular:
> - The "zero-knowledge" health pass (Feature 18), "certified" health report (Feature 19), lab booking and refills are
>   demos. Nothing is verified or certified, and there are no partner labs or pharmacies.
> - The emergency card needs a connection. It no longer saves a copy on the visitor's phone.
> - Share links last 24 hours, 48 hours or 7 days, and show a snapshot. Visit notes are stored under the link, not in
>   the patient's `encounters`.

> **Project Name:** Segel (سجل)  
> **Tagline:** One Patient-Owned Medical Record for Egypt  
> **Target Track:** Healthcare (SDG 3 – Good Health & Well-being)  
> **Production URL:** [https://segel-webapp.vercel.app](https://segel-webapp.vercel.app)  
> **Local Dev Server:** `http://localhost:3000`  
> **Architecture:** Patient-Sovereign, Offline-First PWA, Multimodal AI-Enabled Micro-EHR

---

## 1. System Overview & Core Philosophy

In Egypt, over **70% of outpatient healthcare** is delivered by solo, independent private clinics that operate with zero electronic health record (EHR) interoperability. Over **105 million citizens** navigate this fragmented system by carrying plastic bags or accordion folders filled with wrinkled paper prescriptions, thermal lab receipts, and radiology films.

When a patient visits a new doctor or an emergency room, **their clinical history resets to zero**.

### The Segel Paradigm: "Seed Backward from Paper"
Rather than waiting decades for top-down institutional EHR adoption across 100,000+ independent clinics, Segel **inverts the flow**:
1. **Patient Sovereignty:** The medical record belongs to the citizen, not the hospital or doctor.
2. **Paper-to-Structure:** The patient uses their smartphone camera to photograph their physical documents.
3. **Google Gemini Multimodal AI:** Instantly deciphers handwritten Egyptian doctor handwriting, bilingual prescription formats, and clinical lab values into normalized medical entities.
4. **Instant Interoperability:** Doctors access the patient's longitudinal record via a 15-minute dynamic QR grant on any browser — with **zero app installation**.
5. **Universal Emergency Safety:** First responders tap the patient's NFC card or scan their emergency QR code to view vital emergency data in under 2 seconds, completely unauthenticated and offline-resilient.

---

## 2. Complete Technology Stack

```mermaid
graph TD
    subgraph ClientLayer ["Client Layer (Patient & Clinician)"]
        Next["Next.js 16.3.4 (App Router & Turbopack)"]
        React["React 19.2.8"]
        Tailwind["Tailwind CSS v4 + tw-animate-css"]
        Icons["Lucide React + Recharts (Lab Analytics)"]
        PWA["Progressive Web App (Manifest + Service Worker)"]
    end

    subgraph ServiceLayer ["Cloud & Edge Compute Layer"]
        Vercel["Vercel Edge & Serverless Functions"]
        NextAPI["Next.js Route Handlers (/api/extract)"]
    end

    subgraph AIEngine ["Cognitive Intelligence Engine"]
        Gemini["Google Gemini 1.5 / 2.5 Flash Multimodal API"]
        Normalization["RxNorm & ICD-10 Normalization Engine"]
        ClinicalRules["Deterministic Conflict & Cross-Reaction Engine"]
    end

    subgraph DataStorage ["Data & Security Layer"]
        FireAuth["Firebase Auth (Phone OTP + reCAPTCHA / Email)"]
        Firestore["Google Cloud Firestore (NoSQL Document DB)"]
        WebCrypto["Web Crypto API (SHA-256 National ID Hashing)"]
        ZKP["Zero-Knowledge Proof (ZKP) Verification Engine"]
        NFC["NTAG213 / NTAG215 Physical NFC Hardware"]
    end

    ClientLayer --> ServiceLayer
    ServiceLayer --> AIEngine
    ServiceLayer --> DataStorage
```

### 2.1 Frontend Architecture
- **Framework:** Next.js 16.3.4 with App Router architecture and Turbopack compiler.
- **UI Engine:** React 19.2.8 with React Server Components (RSC) and Client Components (`"use client"`).
- **Styling Engine:** Tailwind CSS v4 featuring native CSS variables, container queries, and dark/light system adaptation.
- **Icons & Visualization:** Lucide React icons, Recharts for biometric and longitudinal lab trend charts.
- **QR & Verification:** `qrcode.react` for dynamic clinical grant generation and public emergency resolution.
- **Image Compression:** `browser-image-compression` for client-side downscaling before cloud transmission.
- **Internationalization (i18n):** Zero-dependency custom `LangProvider` supporting real-time switching between Modern Standard Arabic (العربية) and English, enforcing hardware-level bidirectional RTL/LTR layout changes.

### 2.2 Artificial Intelligence & Medical NLP
- **Core LLM:** Google Gemini 1.5 / 2.5 Flash via official `@google/genai` SDK.
- **Multimodal Pipeline:** Accepts high-resolution JPEG/PNG images of handwritten prescriptions, discharge notes, and diagnostic lab tables.
- **Structured JSON Output:** Uses strict system instructions and JSON schemas to extract:
  - Prescriptions: Trade name, generic molecule, dosage strength, frequency, route, duration, prescribing doctor.
  - Diagnostic Labs: Test name, numerical/text value, measurement unit, reference interval, clinical flag (`normal`, `abnormal`).
  - Diagnoses: Chronic vs. acute conditions, ICD-10 mapped terms.
- **Confidence Scoring:** Generates confidence badges (`extractionConfidence`) per document, triggering mandatory human-in-the-loop review screens for low-confidence parses.

### 2.3 Backend, Authentication & Database
- **Platform:** Google Firebase Client SDK (v12.18.0) backed by Google Cloud Platform.
- **Authentication (`firebase/auth`):**
  - Primary Egyptian Flow: Firebase Phone Authentication with SMS OTP via invisible reCAPTCHA Enterprise (`+20` E.164 format).
  - Secondary / Clinician Flow: Email and password authentication with automatic session persistence.
- **Database (`firebase/firestore`):**
  - Cloud Firestore NoSQL hierarchical document-subcollection database.
  - Real-time listeners (`onSnapshot`) for instant timeline updates, active notifications, and clinical alerts.
  - Strict server-side security rules (`firestore.rules`) enforcing patient-only write authority and grant-authenticated read access.

### 2.4 Cryptographic Security & Hardware Layer
- **National ID Protection:** 14-digit Egyptian National IDs are **never stored in plain text**. Stored as `nationalIdHash = SHA-256(salt + nationalId)` with only the last 4 digits exposed for user verification.
- **Time-Bounded Access Tokens:** Clinician access grants use cryptographic nonces (`nanoid`) expiring automatically after 15 minutes or 24 hours.
- **Zero-Knowledge Proofs (ZKP):** Verifiable cryptographic attestations allowing patients to prove medical facts (e.g. *Viral Hepatitis Clearance* or *Blood Type Verification*) without disclosing full medical records.
- **NFC Hardware Integration:** NXP NTAG213 / NTAG215 waterproof contactless cards and silicone wristbands pre-programmed to route to `https://segel-webapp.vercel.app/c/[cardId]`.

### 2.5 Master Technology Stack & Dependency Matrix

| Technology / Package | Exact Version | Layer / Category | Specific Role & Functionality in Segel |
| :--- | :---: | :--- | :--- |
| **Next.js** | `16.3.4` | Full-Stack Framework | App Router architecture, Turbopack compiler, React Server Components (RSC), API Route Handlers (`/api/extract`), and static generation. |
| **React** | `19.2.8` | Core UI Library | Latest React 19 concurrent features, client components, state hooks, and optimized re-render scheduling. |
| **React DOM** | `19.2.8` | DOM Rendering | High-performance client-side hydration and DOM rendering. |
| **Google Gemini Flash** | `1.5 / 2.5` | Artificial Intelligence | Multimodal vision & medical entity extraction for handwritten prescriptions, lab sheets, and discharge notes. |
| **Firebase Auth** | `12.18.0` | Authentication & Identity | Phone SMS OTP with invisible reCAPTCHA Enterprise (`+20` E.164 Egyptian mobile flow) + Email/Password clinician flow. |
| **Cloud Firestore** | `12.18.0` | Database & Storage | Real-time NoSQL document-subcollection database with real-time `onSnapshot` listeners and role-based security rules. |
| **Tailwind CSS** | `v4.x` | Styling & Design System | Utility-first styling engine with native CSS variables, container queries, and dark/light adaptive theming. |
| **@tailwindcss/postcss** | `^4.0.0` | Build Preprocessor | PostCSS compilation for Tailwind CSS v4. |
| **tw-animate-css** | `1.4.0` | Animation Engine | Micro-interactions, sliding drawers, toast transitions, and pulse alerts. |
| **Lucide React** | `1.41.0` | Vector Iconography | Medical, clinical, and navigation vector iconography (stethoscopes, pills, shields, flasks, bells). |
| **Recharts** | `3.10.1` | Data Visualization | Interactive biometric trend charts for longitudinal lab monitoring (HbA1c, Creatinine, Lipid progression). |
| **qrcode.react** | `4.2.0` | Dynamic QR Generator | SVG/Canvas rendering for time-bounded doctor QR grants and ZKP proof verification passes. |
| **browser-image-compression** | `2.0.2` | Client Image Optimization | Compresses multi-megapixel smartphone photos client-side to $<1.5\text{MB}$ before cloud transmission over mobile networks. |
| **nanoid** | `6.0.1` | Cryptographic ID Generator | Generates URL-safe, collision-resistant 16-character alphanumeric identifiers for NFC emergency cards and doctor grants. |
| **@base-ui/react** | `1.8.0` | Accessible Primitives | Unstyled, accessible UI components ensuring full keyboard navigation and screen-reader accessibility. |
| **class-variance-authority** | `0.7.1` | Type-Safe Component Variants | Manages design system button/card variants with strict TypeScript typing. |
| **Web Crypto API** | Native | Cryptographic Security | In-browser SHA-256 cryptographic hashing for National ID salt-protection and ZKP commitment generation. |
| **NXP NTAG213 / NTAG215** | Hardware Protocol | Contactless NFC Hardware | 13.56 MHz contactless cards/wristbands storing zero plain-text data, routing directly to `/c/[cardId]`. |
| **TypeScript** | `5.x` (Strict) | Language & Type Safety | End-to-end type safety (`noImplicitAny`, strict null checks) ensuring 0 compile errors across the application. |
| **ESLint** | `9.x` (Flat Config) | Code Quality & Linter | Static analysis enforcing clean architecture, hook purity, and Next.js 16 compliance (0 warnings, 0 errors). |
| **Vercel Global Edge Network** | Platform | Hosting & Edge Compute | Global CDN distribution, serverless Next.js route execution, automatic SSL termination, and Brotli compression. |

---

## 3. Directory & File Hierarchy

```
segel - AMR/
├── assets/                         # Static assets for the public marketing portal
│   ├── segel-logo.jpg              # Official Segel emblem (capsule S)
│   └── segel-logo.png
├── index.html                      # Public educational & marketing landing page
├── scripts/
│   └── main.js                     # Interactive scroll & demonstration behaviors
├── styles/
│   ├── base.css                    # Typography & CSS reset
│   ├── components.css              # Reusable marketing UI classes
│   ├── sections.css                # Section grid layouts & responsiveness
│   └── tokens.css                  # Color variables & typographic scale
│
└── segel-webapp/                   # Full-Stack Next.js 16 Progressive Web App
    ├── app/                        # Next.js App Router root
    │   ├── layout.tsx              # Root HTML shell, fonts, PWA metadata, LangProvider
    │   ├── globals.css             # Tailwind CSS v4 design tokens & theme layers
    │   ├── page.tsx                # Smart route redirector (/timeline or /login)
    │   │
    │   ├── (auth)/                 # Authentication route group
    │   │   ├── login/page.tsx      # Phone OTP & Email dual login portal
    │   │   └── onboarding/page.tsx # National ID validation, demographics & blood type
    │   │
    │   ├── (patient)/              # Authenticated patient portal (Mobile Frame)
    │   │   ├── layout.tsx          # Persistent navigation, header, language toggle, alerts drawer
    │   │   ├── timeline/page.tsx   # Longitudinal chronological health feed & category filters
    │   │   ├── medications/page.tsx# Active prescriptions, refill drawer & OTC interaction checker
    │   │   ├── labs/page.tsx       # Biometric lab history, abnormal flags & direct lab router
    │   │   ├── capture/page.tsx    # Multi-page camera capture & Gemini OCR queue
    │   │   ├── review/[batchId]/   # Human-in-the-loop validation screen for AI extractions
    │   │   ├── documents/[id]/     # Original scanned document viewer & raw metadata
    │   │   ├── alerts/page.tsx     # Drug-drug interaction & duplicate testing alert center
    │   │   ├── share/page.tsx      # QR doctor grants, NFC card provisioning & ZKP pass generator
    │   │   └── settings/           # Profile management, emergency contacts & allergy manager
    │   │       ├── page.tsx
    │   │       └── emergency/page.tsx # Granular emergency card display switches
    │   │
    │   ├── api/
    │   │   └── extract/route.ts    # Serverless API endpoint connecting to Google Gemini AI
    │   │
    │   ├── c/[cardId]/page.tsx     # Public Zero-Auth Emergency Medical Card (NFC Target)
    │   └── r/[grantId]/page.tsx    # Clinician Doctor Access Portal with encounter writer
    │
    ├── components/                 # Reusable UI component modules
    │   ├── record/
    │   │   ├── AlertsPanel.tsx     # Slide-over notification panel toggled by bell icon
    │   │   ├── HealthReportModal.tsx # Certified PDF health report generator for print/embassy
    │   │   ├── LabRouterModal.tsx  # Direct lab booking modal with 10% Segel discount
    │   │   ├── OTCCheckerDrawer.tsx# Over-the-counter medication contraindication checker
    │   │   └── RefillModal.tsx     # WhatsApp / pharmacy refill order generator
    │   └── ui/                     # Primitives (buttons, inputs, cards, dialogs)
    │
    ├── data/
    │   └── labPartners.json        # Egypt diagnostic lab partner directory & pricing
    │
    ├── lib/                        # Core business logic, cryptographic & cloud utilities
    │   ├── firebase.ts             # Firebase client initialization & analytics setup
    │   ├── firestore.ts            # Typed Firestore collection references & helpers
    │   ├── types.ts                # TypeScript domain models (Patient, Prescription, Lab, Alert)
    │   ├── utils.ts                # Styling class combinator (cn)
    │   ├── ai/
    │   │   └── extract.ts          # Client-to-server extraction trigger & base64 serializer
    │   ├── auth/
    │   │   ├── AuthGuard.tsx       # Route protection wrapper redirecting unauthenticated users
    │   │   └── hashId.ts           # SHA-256 Egyptian National ID parser & governorate resolver
    │   ├── crypto/
    │   │   └── zkpMock.ts          # Zero-Knowledge Proof cryptographic commitment generator
    │   ├── i18n/
    │   │   ├── index.ts            # Bilingual Arabic / English translation dictionaries
    │   │   └── LangProvider.tsx    # Synchronous localized state manager & RTL director
    │   └── rules/
    │       ├── conflictDetection.ts# Deterministic clinical drug-drug interaction matrix
    │       └── otcChecker.ts       # OTC risk evaluator against patient active prescriptions
    │
    ├── public/                     # Public web assets, manifest & icons
    │   ├── segel-logo.jpg          # Active production emblem
    │   ├── segel-logo.png
    │   └── manifest.json           # PWA installation manifest
    │
    ├── firestore.rules             # Production security rules enforcing RBAC
    ├── next.config.ts              # Turbopack & Webpack alias resolutions & security headers
    ├── package.json                # Project dependencies & operational build scripts
    └── tsconfig.json               # Strict TypeScript configuration
```

---

## 4. Exhaustive Feature-by-Feature Specification

Every single feature built into Segel is documented below, detailing:
- **What it does**
- **Why it matters (Problem solved)**
- **User experience & interactions**
- **Technical & algorithmic execution**

---

### Feature 1: Dual-Mode Identity & Authentication Pipeline
- **Routes:** [`app/(auth)/login/page.tsx`](file:///c:/Users/Amr%20Hany/Downloads/segel%20-%20v2/segel%20-%20AMR/segel-webapp/app/(auth)/login/page.tsx), [`app/(auth)/onboarding/page.tsx`](file:///c:/Users/Amr%20Hany/Downloads/segel%20-%20v2/segel%20-%20AMR/segel-webapp/app/(auth)/onboarding/page.tsx)
- **What it does:** Provides instant, accessible login for Egyptian citizens via Egyptian mobile numbers with SMS OTP verification, and an email/password flow for clinicians and international users.
- **Why it matters:** Most Egyptians do not use passwords for mobile apps. Phone-based OTP ensures zero barrier to entry, while automated invisible reCAPTCHA protects against bot spam.
- **User Experience:**
  - Phone Tab: User enters their 10/11-digit phone number (`010...`, `011...`, `012...`, `015...`). Segel normalizes it to E.164 (`+2010...`), triggers invisible reCAPTCHA, and displays a 6-digit OTP input.
  - Email Tab: Classic email/password with instant register/login mode toggle.
- **Technical Logic:**
  - Uses Firebase `signInWithPhoneNumber` and `RecaptchaVerifier`.
  - Upon successful auth, checks Firestore `patients/{uid}`. If the patient record doesn't exist, routes to `/onboarding`; otherwise routes straight to `/timeline`.

---

### Feature 2: Smart Onboarding & National ID Parsing
- **Route:** [`app/(auth)/onboarding/page.tsx`](file:///c:/Users/Amr%20Hany/Downloads/segel%20-%20v2/segel%20-%20AMR/segel-webapp/app/(auth)/onboarding/page.tsx)
- **What it does:** Onboards first-time patients through a 3-step wizard that validates the 14-digit Egyptian National ID, extracts birth date, sex, and governorate of birth automatically, and assigns an NFC card identifier.
- **Why it matters:** Eliminates manual data entry errors. Automatically establishes the legal identity profile of the patient without storing their plain-text national ID.
- **Technical Logic:**
  - Implements the Egyptian National ID formula in `parseNationalId`:
    - Digit 1: Century indicator (`2` = 1900–1999, `3` = 2000–2099).
    - Digits 2–7: Birth date (`YYMMDD`).
    - Digits 8–9: Egyptian Governorate code (`01` = Cairo, `02` = Alexandria, `21` = Giza, etc.).
    - Digit 13: Gender indicator (odd = male, even = female).
  - Computes `nationalIdHash = SHA-256(salt + nationalId)` via Web Crypto API.
  - Generates a unique 16-character alphanumeric `cardId` via `nanoid(16)` for the NFC emergency card.

---

### Feature 3: Multimodal AI Medical Document Capture & OCR
- **Routes:** [`app/(patient)/capture/page.tsx`](file:///c:/Users/Amr%20Hany/Downloads/segel%20-%20v2/segel%20-%20AMR/segel-webapp/app/(patient)/capture/page.tsx), [`app/api/extract/route.ts`](file:///c:/Users/Amr%20Hany/Downloads/segel%20-%20v2/segel%20-%20AMR/segel-webapp/app/api/extract/route.ts)
- **What it does:** Lets the patient take photos of prescriptions, lab analyses, and discharge summaries using their camera or upload from gallery, automatically converting messy paper into structured database records.
- **Why it matters:** The biggest failure of traditional EHRs is expecting overworked Egyptian doctors to type into computers. Segel digitizes the paper documents the doctor already wrote.
- **User Experience:**
  - Multi-photo capture queue with real-time thumbnail previews and status indicators (`idle` $\rightarrow$ `uploading` $\rightarrow$ `reading` $\rightarrow$ `done`).
  - Single tap "Process All Photos" executes parallel extraction.
- **Technical Logic:**
  - `browser-image-compression` downscales photos to $< 1.5\text{MB}$ and $1920\text{px}$ maximum dimension.
  - Sends base64 payload to `/api/extract`, which invokes Google Gemini 1.5 / 2.5 Flash multimodal vision.
  - Strict system instructions mandate returning JSON according to the `ExtractedMedicalRecord` schema:
    - `documentType`: `prescription` | `lab_report` | `scan` | `discharge_summary`.
    - `prescriptions`: array of normalized drug objects with active ingredients and dosage schedules.
    - `labResults`: array of test names, numeric values, units, reference intervals, and flags.
    - `diagnoses`: acute and chronic conditions.

---

### Feature 4: Human-in-the-Loop Extraction Review Screen
- **Route:** [`app/(patient)/review/[batchId]/page.tsx`](file:///c:/Users/Amr%20Hany/Downloads/segel%20-%20v2/segel%20-%20AMR/segel-webapp/app/(patient)/review/[batchId]/page.tsx)
- **What it does:** Presents every extracted field to the patient or clinician for verification before saving to the permanent record.
- **Why it matters:** Medical safety demands that no AI system writes directly to a clinical record unchecked. It provides an airtight audit trail and gives the patient 100% control over their data.
- **User Experience:**
  - Review items displayed with visual confidence badges (Green $\ge 85\%$, Amber $< 85\%$).
  - Patients can edit drug names, dosages, frequencies, and lab values in-place or remove misidentified items.
  - Side-by-side view with the original photographed document for visual cross-checking.
- **Technical Logic:**
  - Loads parsed batch from `sessionStorage` (`segel_batch_[batchId]`).
  - On user confirmation, executes atomic batch writes to Firestore:
    - Writes to `patients/{uid}/documents`
    - Deconstructs and writes to `patients/{uid}/prescriptions`
    - Writes to `patients/{uid}/labResults`
    - Writes to `patients/{uid}/diagnoses`
    - Cleans up `sessionStorage`.

---

### Feature 5: Longitudinal Chronological Medical Timeline
- **Route:** [`app/(patient)/timeline/page.tsx`](file:///c:/Users/Amr%20Hany/Downloads/segel%20-%20v2/segel%20-%20AMR/segel-webapp/app/(patient)/timeline/page.tsx)
- **What it does:** Unifies every consultation, prescription, diagnostic test, and diagnosis into a single chronological stream.
- **Why it matters:** Eliminates the physical "plastic folder" and gives both patients and doctors an instant understanding of medical history across different clinics and years.
- **User Experience:**
  - Segmented filter tabs: **All Records**, **Medications (أدوية)**, **Labs (تحاليل)**, and **Diagnoses (تشخيصات)**.
  - Clean card design displaying test values, drug dosages, and doctor notes.
  - Tapping any card opens a bottom sheet drawer with detailed clinical metadata and a button to view the original source photograph.

---

### Feature 6: Original Scanned Document Viewer
- **Route:** [`app/(patient)/documents/[id]/page.tsx`](file:///c:/Users/Amr%20Hany/Downloads/segel%20-%20v2/segel%20-%20AMR/segel-webapp/app/(patient)/documents/[id]/page.tsx)
- **What it does:** Displays the original high-resolution photo scan of any prescription, discharge paper, or lab report alongside the AI extraction metadata.
- **Why it matters:** Doctors frequently want to verify the original doctor's handwriting or hospital stamp for medicolegal validation.
- **User Experience:**
  - Full-screen pinch-to-zoom image viewer.
  - Displays issuer facility, doctor name, extraction date, and confidence level.

---

### Feature 7: Active Medication Management & Status Controls
- **Route:** [`app/(patient)/medications/page.tsx`](file:///c:/Users/Amr%20Hany/Downloads/segel%20-%20v2/segel%20-%20AMR/segel-webapp/app/(patient)/medications/page.tsx)
- **What it does:** Catalogs all currently active medications, their generic scientific equivalents, dosage routines, and status.
- **Why it matters:** Egyptian patients frequently take multiple brand names of the same active drug prescribed by different specialists (e.g., Concor and Bisocard), leading to accidental overdoses.
- **User Experience:**
  - Clean list of active prescriptions.
  - Prominently displays the **Generic Active Ingredient (المادة الفعالة)** below the trade name.
  - One-tap status toggle to mark medications as **Discontinued (تم الإيقاف)** or **Completed (تم إنهاء الجرعة)**.

---

### Feature 8: Over-the-Counter (OTC) Drug Interaction Checker
- **Component:** [`components/record/OTCCheckerDrawer.tsx`](file:///c:/Users/Amr%20Hany/Downloads/segel%20-%20v2/segel%20-%20AMR/segel-webapp/components/record/OTCCheckerDrawer.tsx)
- **What it does:** Allows the patient to check whether common Egyptian over-the-counter pharmacy medications safely mix with their current active prescriptions before buying them.
- **Why it matters:** In Egypt, pharmacists dispense drugs without prescriptions. Patients taking ACE inhibitors often take OTC Voltaren or Cataflam for headaches, causing acute kidney injury.
- **User Experience:**
  - Opened directly from the Medications page.
  - Searchable list of popular Egyptian OTC drugs: *Voltaren, Cataflam, Panadol Extra, Brufen, Aspirin Protect, Antinal, Congestal, Ciprofar*.
  - Instant evaluation: Green ("Safe to take") or Red/Amber ("High Risk Interaction") with clear non-jargon explanations in Arabic and English.
- **Technical Logic:**
  - `lib/rules/otcChecker.ts` maps OTC trade names to active drug classes.
  - Cross-references active patient prescriptions against clinical contraindication rules (e.g., NSAID + Hypertension ACEi, Dual Paracetamol overdose risk).

---

### Feature 9: One-Tap WhatsApp Pharmacy Refill Generator
- **Component:** [`components/record/RefillModal.tsx`](file:///c:/Users/Amr%20Hany/Downloads/segel%20-%20v2/segel%20-%20AMR/segel-webapp/components/record/RefillModal.tsx)
- **What it does:** Formats a pre-written, bilingual medication refill order and launches WhatsApp directly to message neighborhood pharmacies.
- **Why it matters:** 90%+ of pharmacy delivery in Egypt happens through WhatsApp chats.
- **User Experience:**
  - Tap "Refill (إعادة صرف)" on any active medication card.
  - Shows an organized order preview with trade name, generic molecule, dosage strength, and patient identifier.
  - Clicking "Send via WhatsApp" opens WhatsApp with the message pre-filled.

---

### Feature 10: Diagnostic Investigations & Biometric Lab Hub
- **Route:** [`app/(patient)/labs/page.tsx`](file:///c:/Users/Amr%20Hany/Downloads/segel%20-%20v2/segel%20-%20AMR/segel-webapp/app/(patient)/labs/page.tsx)
- **What it does:** Organizes all historical laboratory tests into clinical panels with abnormal value alerts and reference ranges.
- **Why it matters:** Lab reports are easily lost thermal paper strips. Patients cannot remember whether their HbA1c or creatinine was higher or lower six months ago.
- **User Experience:**
  - Categorized into panels: Glycemic Control (HbA1c, Glucose), Kidney Function (Creatinine, Urea), Liver Panel (ALT, AST), Lipid Profile (Cholesterol, Triglycerides), and Complete Blood Count.
  - Abnormal results highlighted with amber badges (`abnormal`).
  - Out-of-range visual alerts showing the patient's value next to the standard biological reference interval.

---

### Feature 11: Direct Lab Router with 10% Segel Discount
- **Component:** [`components/record/LabRouterModal.tsx`](file:///c:/Users/Amr%20Hany/Downloads/segel%20-%20v2/segel%20-%20AMR/segel-webapp/components/record/LabRouterModal.tsx)
- **What it does:** Connects the patient directly to accredited Egyptian diagnostic lab chains (Al Borg, Al Mokhtabar, Alfa Scan, Cairo Scan) with a pre-negotiated **10% patient discount**.
- **Why it matters:** Reduces out-of-pocket costs for Egyptian families while providing accredited labs with high-intent patients at zero customer acquisition cost.
- **User Experience:**
  - Clicking any lab test opens the router modal.
  - Displays partner lab branches, home sample collection availability, test pricing, and the **10% discount badge**.
  - Generates a booking voucher token to show at the lab reception or book via WhatsApp.

---

### Feature 12: Real-Time Clinical Conflict & Interaction Detection Engine
- **Engine:** [`lib/rules/conflictDetection.ts`](file:///c:/Users/Amr%20Hany/Downloads/segel%20-%20v2/segel%20-%20AMR/segel-webapp/lib/rules/conflictDetection.ts), [`app/(patient)/alerts/page.tsx`](file:///c:/Users/Amr%20Hany/Downloads/segel%20-%20v2/segel%20-%20AMR/segel-webapp/app/(patient)/alerts/page.tsx)
- **What it does:** Scans the patient's entire active record for life-threatening drug-drug interactions, duplicate therapies, and overdue diagnostic re-checks.
- **Clinical Rules Implemented:**
  1. *NSAIDs + ACE Inhibitors / ARBs:* High severity alert for acute renal impairment and hyperkalemia.
  2. *Duplicate Beta-Blockers:* High severity alert for severe bradycardia and hypotension caused by multiple doctors prescribing competing brands.
  3. *Antibiotic Overuse:* Warnings for repeated fluoroquinolone courses within 30 days.
  4. *Overdue Diabetic HbA1c:* Flags diabetic patients whose glycemic control has not been monitored in $> 90\text{ days}$.
- **User Experience:**
  - Alerts are surfaced in the persistent notification drawer (`AlertsPanel.tsx`) with animated red/amber badges.
  - Offers direct resolution buttons (e.g. "Book Test with 10% Discount" or "Review Medication").

---

### Feature 13: Slide-Over Notification Drawer (`AlertsPanel`)
- **Component:** [`components/record/AlertsPanel.tsx`](file:///c:/Users/Amr%20Hany/Downloads/segel%20-%20v2/segel%20-%20AMR/segel-webapp/components/record/AlertsPanel.tsx)
- **What it does:** A persistent notification center accessible from the top navigation bar of every page via the Bell icon.
- **Why it matters:** Patients do not need to navigate away from their current page to inspect new clinical warnings or lab reminders.
- **User Experience:**
  - Tapping the bell opens a smooth sliding panel.
  - Displays unread notification count.
  - Includes a close "X" button and automatically closes when clicking the bell icon again or clicking outside.

---

### Feature 14: Universal Emergency Medical Card (Zero-Auth & Offline)
- **Route:** [`app/c/[cardId]/page.tsx`](file:///c:/Users/Amr%20Hany/Downloads/segel%20-%20v2/segel%20-%20AMR/segel-webapp/app/c/[cardId]/page.tsx)
- **What it does:** The public emergency webpage that opens instantly when an emergency responder taps the patient's physical NFC card or scans their QR code.
- **Why it matters:** In trauma accidents or unconscious states ("The Golden Hour"), paramedics have zero time to log into accounts or ask for passwords. They need blood group, allergies, and emergency contacts in 2 seconds.
- **User Experience:**
  - High-contrast emergency red styling with zero navigation distractions.
  - Giant blood type indicator (e.g., **O+**, **A-**).
  - Life-threatening allergy warnings (e.g., Penicillin, Sulfa).
  - Active chronic conditions (Diabetes, Hypertension, Epilepsy).
  - Emergency contact cards with direct-dial buttons (`tel:[phone]`) and a direct **Call Ambulance (123)** button.
- **Technical Logic:**
  - Requires **zero authentication** to read.
  - Offline-first: Automatically saves a local snapshot in `localStorage` on first load, so it works even inside basement emergency rooms or metros with zero cellular reception.

---

### Feature 15: Granular Emergency Privacy Controls
- **Route:** [`app/(patient)/settings/emergency/page.tsx`](file:///c:/Users/Amr%20Hany/Downloads/segel%20-%20v2/segel%20-%20AMR/segel-webapp/app/(patient)/settings/emergency/page.tsx)
- **What it does:** Gives the patient total sovereignty to decide exactly what information appears on their public emergency card.
- **User Experience:**
  - Master switch: **"Enable Emergency Card"** (disabling wipes public visibility instantly).
  - Individual toggle switches:
    - *Show Blood Type*
    - *Show Allergies*
    - *Show Chronic Conditions*
    - *Show Critical Medications*
    - *Show Emergency Contacts*
  - Re-engineered toggle switches with strict `dir="ltr"` and `w-11 h-6` dimensions ensuring perfect knob alignment in both Arabic and English modes.

---

### Feature 16: Clinician Doctor Access Portal & Encounter Writer
- **Route:** [`app/r/[grantId]/page.tsx`](file:///c:/Users/Amr%20Hany/Downloads/segel%20-%20v2/segel%20-%20AMR/segel-webapp/app/r/[grantId]/page.tsx)
- **What it does:** A web portal designed for attending physicians during clinical consultations.
- **Why it matters:** Doctors refuse to download separate apps for every patient. This portal runs in any desktop or mobile browser via a scanned QR code.
- **User Experience:**
  - Active countdown timer showing remaining session time (e.g., 15 minutes).
  - Read-Only Mode: Review longitudinal history, prescriptions, and lab trends.
  - Read & Write Mode: The doctor can open the **Clinical Examination Encounter** form to write:
    - Clinical Diagnoses
    - Examination / Consultation Notes
    - New Prescriptions (drug name, dose, frequency)
    - Recommended Diagnostic Investigations (lab tests / radiology)
  - Saves directly to the patient's record with the doctor's name and timestamp.

---

### Feature 17: Time-Bounded QR Clinical Grants & One-Tap Revocation
- **Route:** [`app/(patient)/share/page.tsx`](file:///c:/Users/Amr%20Hany/Downloads/segel%20-%20v2/segel%20-%20AMR/segel-webapp/app/(patient)/share/page.tsx)
- **What it does:** Allows the patient to generate temporary QR codes for their doctor with configurable durations (15 minutes or 24 hours) and permissions (Read Only or Read & Write).
- **User Experience:**
  - Patient selects duration and permission, then taps "Generate Doctor QR".
  - A dynamic QR code appears for the doctor to scan with their smartphone camera.
  - Active grants list shows all open connections with an instant **"Revoke Access (إلغاء الصلاحية)"** button to cut off access immediately.

---

### Feature 18: Zero-Knowledge Health Attestation Engine (ZKP)
- **Module:** [`lib/crypto/zkpMock.ts`](file:///c:/Users/Amr%20Hany/Downloads/segel%20-%20v2/segel%20-%20AMR/segel-webapp/lib/crypto/zkpMock.ts), [`app/(patient)/share/page.tsx`](file:///c:/Users/Amr%20Hany/Downloads/segel%20-%20v2/segel%20-%20AMR/segel-webapp/app/(patient)/share/page.tsx)
- **What it does:** Generates verifiable cryptographic health passes proving medical claims (e.g. *Fit to Work*, *Hepatitis C Cleared*) without revealing the patient's medical dossier.
- **Available Claims:**
  1. *Viral Hepatitis Clearance:* Proves negative Hepatitis C/B laboratory test within 12 months.
  2. *Glycemic Stability (HbA1c < 7.0%):* Proves controlled blood sugar for insurance without disclosing diabetic medication regimens.
  3. *No Penicillin Allergy:* Verifies safety for surgical clearance and dental procedures.
  4. *Accredited Blood Group:* Verifies certified laboratory blood typing.
- **Technical Logic:**
  - Calculates cryptographic commitment: $\text{SHA-256}(\text{salt} \parallel \text{patientHash} \parallel \text{claimType} \parallel \text{timestamp})$.
  - Outputs a verifiable QR pass with cryptographic signature.
  - Verifiers scanning the QR code see **"VERIFIED: TRUE"** with zero exposure of underlying diagnoses or prescriptions.

---

### Feature 19: Certified Health Report (Printable & PDF Generator)
- **Component:** [`components/record/HealthReportModal.tsx`](file:///c:/Users/Amr%20Hany/Downloads/segel%20-%20v2/segel%20-%20AMR/segel-webapp/components/record/HealthReportModal.tsx)
- **What it does:** Generates a formal, bilingual medical report formatted for employers, visa embassies, and health insurance providers.
- **User Experience:**
  - Tapping "Health Report (تقرير طبي معتمد)" in settings opens the preview.
  - Displays official Segel Health letterhead, document tracking ID, verified patient demographics, chronic diagnoses, active medication regimen, and latest lab investigations.
  - Integrated "Print / Save PDF" button triggers native browser print stylesheets configured for clean A4 paper output.

---

### Feature 20: Comprehensive Patient Profile & Emergency Contact Manager
- **Route:** [`app/(patient)/settings/page.tsx`](file:///c:/Users/Amr%20Hany/Downloads/segel%20-%20v2/segel%20-%20AMR/segel-webapp/app/(patient)/settings/page.tsx)
- **What it does:** Central hub for managing personal demographic data, allergens, emergency contacts, and account security.
- **Capabilities:**
  - **Allergy Manager:** Add or delete allergens with severity levels (mild vs. severe) and specific reactions (e.g. anaphylaxis, rash).
  - **Emergency Contacts:** Manage family member names, relationships (Spouse, Parent, Sibling, Child), and telephone numbers.
  - **Chronic Diagnoses:** Maintain verified ongoing conditions.
  - **National ID Privacy Inspector:** Shows the cryptographic SHA-256 hash of the patient's ID to demonstrate that raw numbers are never stored.

---

### Feature 21: Native Bidirectional Internationalization (i18n) Engine
- **Engine:** [`lib/i18n/LangProvider.tsx`](file:///c:/Users/Amr%20Hany/Downloads/segel%20-%20v2/segel%20-%20AMR/segel-webapp/lib/i18n/LangProvider.tsx), [`lib/i18n/index.ts`](file:///c:/Users/Amr%20Hany/Downloads/segel%20-%20v2/segel%20-%20AMR/segel-webapp/lib/i18n/index.ts)
- **What it does:** Powers seamless switching between Modern Standard Arabic (العربية) and English.
- **Technical Highlights:**
  - Synchronous `localStorage` state initialization preventing layout hydration flash.
  - Automatically flips the HTML document `dir` attribute between `rtl` and `ltr`.
  - Full dictionary coverage for all medical terminology, navigation headers, alert messages, and form inputs.
  - Top header language button switches the interface with a single tap.

---

## 5. Database Schema & Data Models

### 5.1 Patient Profile (`patients/{uid}`)
```typescript
interface Patient {
  displayName: string;
  createdAt: Date;
  nationalIdHash: string;      // SHA-256(salt + nationalId)
  nationalIdLast4: string;     // Last 4 digits for UI display
  dateOfBirth: Date | string;
  sex: "male" | "female";
  governorateCode: string;     // 2-digit Egyptian governorate code (e.g. "01" for Cairo)
  bloodType: "A+" | "A-" | "B+" | "B-" | "AB+" | "AB-" | "O+" | "O-" | null;
  allergies: Array<{
    substance: string;
    reaction: string;
    severity: "mild" | "severe";
  }>;
  emergencyContacts: Array<{
    name: string;
    relation: string;
    phone: string;
  }>;
  cardId: string;              // Unique 16-character alphanumeric NFC public identifier
  emergency: {
    enabled: boolean;
    showBloodType: boolean;
    showAllergies: boolean;
    showConditions: boolean;
    showCriticalMeds: boolean;
    showContacts: boolean;
  };
  recordVersion: number;
}
```

### 5.2 Prescriptions Subcollection (`patients/{uid}/prescriptions/{rxId}`)
```typescript
interface Prescription {
  id?: string;
  drugName: string;            // Commercial / Trade Name (e.g. "Concor 5mg")
  genericName: string;         // Active Pharmaceutical Molecule (e.g. "Bisoprolol")
  drugClass: string;           // E.g. "Beta-Blocker", "ACE Inhibitor"
  dose: string;                // E.g. "5mg", "1 tablet"
  frequency: string;           // E.g. "Once daily morning"
  route: string;               // E.g. "Oral", "Intravenous"
  prescribedBy: string | null; // Doctor name or clinic
  startDate: Date | null;
  courseLengthDays: number | null;
  status: "Active" | "Completed" | "Discontinued";
  sourceDocumentId: string;    // Foreign key to documents subcollection
  confidence: number;          // AI confidence (0.0 to 1.0)
}
```

### 5.3 Diagnostic Lab Results Subcollection (`patients/{uid}/labResults/{labId}`)
```typescript
interface LabResult {
  id?: string;
  testName: string;            // E.g. "Hemoglobin A1c", "Serum Creatinine"
  testCode: string;            // Normalized code
  date: Date | string;
  orderedBy: string | null;
  value: number | null;
  valueText: string;           // Formatted string representation
  unit: string;                // E.g. "mg/dL", "%", "U/L"
  referenceRange: string;      // E.g. "70 - 99", "< 5.7"
  flag: "normal" | "abnormal" | "unknown";
  sourceDocumentId: string;
  confidence: number;
}
```

### 5.4 Public Emergency Card Collection (`emergencyPublic/{cardId}`)
```typescript
interface EmergencyPublicDocument {
  cardId: string;
  patientUid: string;
  displayName: string;
  bloodType: string | null;
  allergies: Array<{ substance: string; reaction: string; severity: string }>;
  conditions: string[];
  criticalMeds: string[];
  contacts: Array<{ name: string; relation: string; phone: string }>;
  updatedAt: string;
  disabled?: boolean;
}
```

---

## 6. Security, Privacy & Compliance Framework

### 6.1 Compliance with Egypt Data Protection Law (PDPL No. 151 of 2020)
- **Sensitive Data Classification:** Health records are treated under strict Chapter 3 rules for sensitive personal data.
- **Explicit Consent Architecture:** No medical data is visible to clinicians or third parties without real-time, user-granted authorization tokens.
- **Irreversible De-identification:** Plain-text National ID numbers are scrubbed at the edge; database breaches yield only cryptographically salted SHA-256 hashes.
- **Right to Erasure:** Patients have direct controls in `/settings` to wipe emergency profiles, revoke doctor access tokens, or delete document scans.

### 6.2 Firestore Security Rules Overview
- **Rule 1 (Patient Privacy):** Only the authenticated user whose `request.auth.uid == uid` can read or write documents, prescriptions, and lab results under `/patients/{uid}`.
- **Rule 2 (Emergency Public Read):** `/emergencyPublic/{cardId}` is publicly readable to allow instantaneous paramedic NFC resolution, but strictly writeable only by the matching authenticated patient.
- **Rule 3 (Clinician Access):** Attending doctors can read `/patients/{uid}` records and append to `/encounters` **only** when presenting an unexpired, unrevoked grant matching `/patients/{uid}/grants/{grantId}`.

---

## 7. Production Build & Deployment Statistics

- **Hosting Platform:** Vercel Global Edge Network
- **Production Alias:** `https://segel-webapp.vercel.app`
- **Compiler Version:** Next.js 16.3.4 (Turbopack Engine)
- **TypeScript Strictness:** 100% compliant (`tsc --noEmit` exits with `0` errors)
- **ESLint Compliance:** 100% compliant (`eslint` exits with `0` errors, `0` warnings)
- **Total Deployed Routes:** 14 static and dynamic routes
- **Average Route Compilation Time:** 5.9 seconds
- **Production Bundle Optimization:** Standalone chunk tree with zero unsupported platform binaries.
