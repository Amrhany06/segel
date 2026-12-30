<div align="center">

# 🩺 Segel (سجل)
### One Patient-Owned Medical Record for Egypt
**سجلك الطبي الموحد في جيبك — من الورق إلى المستقبل**

[![Live Web App](https://img.shields.io/badge/Live%20Demo-segel--webapp.vercel.app-0d6e6e?style=for-the-badge&logo=vercel)](https://segel-webapp.vercel.app)
[![Built for IMPACT 2026](https://img.shields.io/badge/IMPACT%202026-Healthcare%20Track%20(SDG%203)-emerald?style=for-the-badge)](https://segel-webapp.vercel.app)
[![Powered by Google](https://img.shields.io/badge/Powered%20by-Google%20Gemini%20%2B%20Firebase-4285F4?style=for-the-badge&logo=google)](https://segel-webapp.vercel.app)

<br/>

<img src="assets/segel-logo.png" alt="Segel Logo" width="120" />

<br/>

**Built with Next.js 16 (Turbopack) · React 19 · Tailwind CSS v4 · Google Gemini Flash · Firebase**

</div>

---

## 📌 Problem: The Egyptian "Plastic Folder" Crisis
In Egypt, over **70% of outpatient care** takes place in independent private clinics with **zero electronic health record (EHR) interoperability**. Over **105 million citizens** must carry plastic bags or accordion folders filled with wrinkled paper prescriptions, thermal lab receipts, and scans between doctors.

When a patient enters a new clinic or an emergency room, **their clinical history resets to zero**:
- **Fatal Drug Interactions:** Doctors unknowingly prescribe contraindicated drugs (e.g. NSAIDs on top of ACE inhibitors causing acute kidney injury).
- **Redundant Lab Spending:** Egyptian families waste billions of EGP repeating diagnostic tests done weeks prior.
- **Emergency Blindspots:** During trauma accidents (The Golden Hour), paramedics have zero access to the patient's blood type, severe allergies, or chronic conditions.

---

## 💡 Solution: "Seed Backward from Paper"
Rather than waiting decades for top-down institutional software adoption across 100,000+ clinics, Segel inverts the paradigm:
1. **Patient Sovereignty:** The medical record belongs to the citizen, not the hospital.
2. **Multimodal AI OCR:** The patient snaps a photo of their physical paper prescription or lab sheet. **Google Gemini Flash** converts handwritten Arabic/English medical handwriting into structured, normalized medical entities.
3. **Zero-App Doctor Access:** The patient shares a link or QR code that expires after 24 hours, 48 hours or 7 days. The doctor opens it in any browser to read a snapshot of the record and, if the patient allows it, add visit notes.
4. **Universal Emergency Card:** Contactless NFC cards and QR passes (`/c/[cardId]`) allow first responders to read life-critical allergies and blood groups in 2 seconds without login.
5. **Health Pass (concept demo):** Shows how a patient could prove one health fact without sharing the whole record. It checks nothing yet, and the app says so.

---

## 🚀 Key Features

- **📸 Multimodal Document Capture (`/capture`):** Multi-photo capture with client-side image compression and Google Gemini multimodal clinical parsing.
- **🔍 Human-in-the-Loop Review (`/review/[batchId]`):** Visual confidence badging where patients inspect and confirm extracted data before writing to Firestore.
- **📅 Longitudinal Health Timeline (`/timeline`):** Chronological medical history with category filters (Prescriptions, Labs, Diagnoses) and original document viewers.
- **💊 Active Medication Regimen (`/medications`):** Highlights generic active pharmaceutical ingredients and tracks adherence.
- **⚠️ Over-the-Counter (OTC) Safety Checker:** Evaluates popular Egyptian pharmacy drugs (Voltaren, Panadol Extra, Cataflam) against active prescriptions to prevent organ toxicity.
- **🧪 Lab Results (`/labs`):** Groups lab results into trends with reference ranges. The lab price comparison and booking screen is a demo with example labs and prices.
- **🚨 Real-Time Conflict Detection Engine (`/alerts`):** Automated detection of drug-drug interactions, duplicate beta-blockers, and overdue diabetic rechecks.
- **🆘 Emergency Medical Card (`/c/[cardId]`):** Public page, no login, showing only the fields the patient chose (blood type, allergies, conditions, contacts), with one-tap 123 ambulance calling. Needs an internet connection.
- **👨‍⚕️ Clinician Doctor Access Portal (`/r/[grantId]`):** Temporary browser interface with active countdown timers and an in-encounter clinical consultation writer.
- **🔒 Health Pass, concept demo (`/share`, `/verify/[proofId]`):** The QR code opens a page that states the pass is a demo and proves nothing.
- **📄 Health Summary, demo (`HealthReportModal`):** Printable summary of what the patient has recorded. Not an official or certified document.
- **🌐 Dual-Language Engine:** Instant Modern Standard Arabic (العربية) and English with native bidirectional RTL/LTR layout switching.

---

## 🛠️ Complete Technology Stack

| Layer | Technology | Version | Purpose |
|---|---|---|---|
| **Framework** | **Next.js** | `16.3.4` | App Router, Turbopack, React Server Components, API Route Handlers |
| **Frontend** | **React** | `19.2.8` | Concurrent rendering, client action transitions, and state hooks |
| **Styling** | **Tailwind CSS** | `v4.x` | Native CSS variables, container queries, dark/light theme |
| **Artificial Intelligence** | **Google Gemini Flash** | `1.5 / 2.5` | Multimodal medical OCR & bilingual clinical entity extraction |
| **Auth & Identity** | **Firebase Auth** | `12.18.0` | Egyptian phone SMS OTP (+20) with invisible reCAPTCHA Enterprise |
| **Database** | **Cloud Firestore** | `12.18.0` | Real-time NoSQL document-subcollection database with strict security rules |
| **Data Visualization** | **Recharts** | `3.10.1` | Biometric progression curves for longitudinal lab monitoring |
| **QR Code Engine** | **qrcode.react** | `4.2.0` | Dynamic vector QR generation for doctor access and the health pass demo |
| **Cryptography** | **Web Crypto API** | *Native* | Salted SHA-256 National ID hashing |
| **Hardware** | **NFC NTAG213 / NTAG215** | *13.56 MHz* | Contactless emergency cards and wristbands linked to `/c/[cardId]` |
| **Edge Hosting** | **Vercel** | *Production* | Serverless execution, edge CDN caching at `https://segel-webapp.vercel.app` |

---

## 📂 Repository Structure

```
├── assets/                         # Brand emblems & official logos
├── index.html                      # Marketing landing page & project manifesto
├── scripts/                        # Landing page interactions & animations
├── styles/                         # Landing page design tokens & stylesheets
├── SEGEL_FULL_PROJECT_BREAKDOWN.md # Exhaustive technical architecture specification
└── segel-webapp/                   # Full-Stack Next.js 16 Progressive Web App
    ├── app/                        # 15 static and dynamic App Router routes
    │   ├── (auth)/                 # Login (Phone OTP + Email) & Onboarding
    │   ├── (patient)/              # Timeline, Medications, Labs, Capture, Share, Settings
    │   ├── api/extract/            # Google Gemini AI extraction endpoint
    │   ├── c/[cardId]/             # Public Zero-Auth Emergency Card
    │   ├── r/[grantId]/            # Doctor Access View & Encounter Writer
    │   └── verify/[proofId]/       # Health pass demo page
    ├── components/                 # Modals, drawers, and UI primitives
    ├── lib/                        # AI, Firebase, i18n, Crypto, and Clinical Rules
    └── public/                     # Icons, PWA manifest, and production assets
```

---

## ⚡ Quickstart & Local Setup

```bash
# Clone the repository
git clone https://github.com/Amrhany06/segel.git
cd segel/segel-webapp

# Install dependencies
npm install

# Configure environment variables
cp .env.example .env.local
# Add your Firebase and Gemini API keys in .env.local

# Start the development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 👥 Team Segel
- **Amr Hany**
- **Moaaz**
- **Zeyad**
- **Kareem**

*Built for IMPACT 2026 · GDG on Campus ECU · Healthcare Track (SDG 3)*  
*Segel never gives medical advice. اتأكد من الدكتور.*
