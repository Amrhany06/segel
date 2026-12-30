# Segel

A patient-owned health record for Egypt: photograph a paper prescription or lab sheet, review what the AI read, and carry one bilingual record between doctors.

<a href="https://segel-webapp.vercel.app"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/theme/cover-dark.png"><source media="(prefers-color-scheme: light)" srcset="docs/theme/cover-light.png"><img src="docs/theme/cover-dark.png" alt="Three Segel screens on phones: reviewing what the AI read from a prescription, the medical timeline, and the emergency card" width="100%"></picture></a>

<sub>The patient, doctors and records shown are sample data.</sub>

<p>
<a href="https://segel-webapp.vercel.app"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/theme/badge-live-demo-dark.svg"><source media="(prefers-color-scheme: light)" srcset="docs/theme/badge-live-demo-light.svg"><img src="docs/theme/badge-live-demo-dark.svg" alt="Live demo"></picture></a>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/theme/badge-next-js-16-dark.svg"><source media="(prefers-color-scheme: light)" srcset="docs/theme/badge-next-js-16-light.svg"><img src="docs/theme/badge-next-js-16-dark.svg" alt="Next.js 16"></picture>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/theme/badge-firebase-dark.svg"><source media="(prefers-color-scheme: light)" srcset="docs/theme/badge-firebase-light.svg"><img src="docs/theme/badge-firebase-dark.svg" alt="Firebase"></picture>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/theme/badge-gemini-flash-dark.svg"><source media="(prefers-color-scheme: light)" srcset="docs/theme/badge-gemini-flash-light.svg"><img src="docs/theme/badge-gemini-flash-dark.svg" alt="Gemini Flash"></picture>
</p>

Built by a team of 4 at **IMPACT ECU Hackathon 2026** (GDG on Campus ECU), Healthcare Track, where it placed **13th of 139 teams (top 10%)**.

## What it does

Most patients in Egypt carry their history as a folder of paper. Segel turns that paper into a structured record the patient owns.

- **Capture and extract.** Patients photograph prescriptions and lab sheets. A server route sends the image to Gemini Flash and gets back structured JSON: medications with dose and frequency, lab values with reference ranges, diagnoses, and a confidence score per item.
- **Human review before saving.** Nothing is written to the record until the patient checks each extracted item on a review screen that shows the model's confidence.
- **Timeline, medications and labs.** A chronological record with filters, an active-medication list, and lab panels with trend charts.
- **Drug-conflict detection.** A deterministic rules engine (no AI) flags risky class combinations such as antiplatelets with anticoagulants or NSAIDs with anticoagulants, duplicate drugs from the same class, and overdue routine rechecks. An over-the-counter checker tests common Egyptian pharmacy brands against the active prescriptions.
- **Time-limited doctor access.** The patient creates a link that expires after 24 hours, 48 hours or 7 days. The doctor opens it in any browser, with no app to install. If the patient allows it, the doctor can also add visit notes, which are stored under the link and marked as unverified.
- **Emergency card.** A public page at `/c/[cardId]`, opened from an NFC tag or QR code, opens without login. Each patient turns it on or off at sign-up and picks what it shows: blood type, allergies, conditions, critical medicines and contacts. It needs an internet connection.
- **Bilingual.** Arabic and English, with right-to-left and left-to-right layouts.

## How it works

```mermaid
flowchart LR
    subgraph USERS["Who opens it"]
        direction TB
        P["Patient<br/>Arabic / English"]
        DOC["Doctor<br/>expiring link /r/[grantId]"]
        EMS["First responder<br/>NFC / QR card /c/[cardId]"]
    end
    subgraph APP["Next.js 16 app on Vercel"]
        direction TB
        UI["App Router pages<br/>rules engine and SHA-256<br/>run in the browser"]
        API["/api/extract<br/>server route"]
    end
    subgraph CLOUD["Google services"]
        direction TB
        GEM["Gemini Flash<br/>document OCR"]
        FB[("Firebase<br/>Auth + Firestore")]
    end

    P --> UI
    DOC --> UI
    EMS --> UI
    UI -- "photo" --> API
    API -- "image + prompt" --> GEM
    UI -- "reviewed record" --> FB

    classDef core fill:#172419,stroke:#D0643F,color:#F2EAD3
    classDef accent fill:#D0643F,stroke:#F2EAD3,color:#000000
    classDef ext fill:#F2EAD6,stroke:#8C6400,color:#1C2A18
    class UI,FB core
    class API accent
    class P,DOC,EMS,GEM ext
    style USERS fill:none,stroke:#A79F88,stroke-dasharray:4 3
    style APP fill:none,stroke:#A79F88
    style CLOUD fill:none,stroke:#A79F88,stroke-dasharray:4 3
```

- **Extraction.** The browser resizes the photo on a canvas, then posts it to `/api/extract`. The route keeps the Gemini key on the server, asks for strict JSON, and starts the next model in its list if the first is slow or fails.
- **Privacy on the client.** The national ID is hashed in the browser with salted SHA-256 (Web Crypto API) and only the hash and the last four digits are stored. Firestore rules let only the patient read or write their own record. Hiding a detail from the emergency card also removes it from the public copy.
- **Data.** Each patient's record lives under `patients/{uid}` in Firestore, with sub-collections for documents, prescriptions, labs, diagnoses and alerts. Doctor links (with their visit notes) and emergency cards are separate collections keyed by unguessable ids.

## Results

- **IMPACT ECU Hackathon 2026, Healthcare Track:** 13th of 139 teams (top 10%).
- **Build:** `npm run build` compiles 18 App Router routes (Next.js 16.3.4, Turbopack), checked on this branch.
- **Tests:** 16 Firestore rules tests and 5 medicine-checker tests pass.

## Tech stack

| Area | Tools |
|---|---|
| App | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4 |
| AI | Google Gemini Flash, called from a Next.js route handler |
| Backend | Firebase Authentication (phone OTP, email, Google), Cloud Firestore, Firestore security rules |
| Client | Web Crypto API, Recharts, qrcode.react, browser-image-compression |
| Hosting | Vercel |

## Getting started

You need Node.js 22 and a Firebase project with Authentication and Firestore turned on, plus a Gemini API key for extraction.

```bash
git clone https://github.com/Amrhany06/segel.git
cd segel/segel-webapp
npm ci
cp .env.example .env.local   # then fill in your Firebase config and GEMINI_API_KEY
npm run dev                  # http://localhost:3000
```

For a production build, run `npm run build`. The [app README](segel-webapp/README.md) covers the tests and how to run everything on local Firebase emulators with made-up data.

## Project structure

```
segel/
├── segel-webapp/              Next.js app (the product)
│   ├── app/
│   │   ├── (auth)/            login and onboarding
│   │   ├── (patient)/         timeline, capture, review, medications, labs, alerts, share, settings
│   │   ├── api/extract/       Gemini extraction route
│   │   ├── c/[cardId]/        public emergency card
│   │   ├── r/[grantId]/       doctor access page
│   │   └── verify/[proofId]/  health pass demo
│   ├── components/record/     modals and drawers for the record screens
│   ├── lib/                   ai, auth, crypto, i18n, rules, Firestore helpers
│   ├── tests/                 Firestore rules and medicine-checker tests
│   └── firestore.rules        Firestore security rules
├── docs/                      project status
├── index.html, styles/, scripts/, assets/
│                              static proposal site
└── *.md, Segel_Proposal_v2_2.pdf
                               hackathon proposal and design notes
```

## Team

Segel was built by a team of 4 at IMPACT ECU Hackathon 2026: **Amr Hany** (team lead and head developer), Moaaz, Zeyad and Kareem.

## License

No license file yet, so all rights are reserved.

## Notes

- The health pass (`/verify`), lab booking, medicine refill and health summary are demos, and the screens say so. They are not connected to any lab, pharmacy or authority.
- Segel does not give medical advice. Its alerts are prompts to check with a doctor, not diagnoses.
- This is a hackathon project. Use test data only.

<a href="https://github.com/Amrhany06"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/theme/footer-dark.svg"><source media="(prefers-color-scheme: light)" srcset="docs/theme/footer-light.svg"><img src="docs/theme/footer-dark.svg" alt="More projects by Amr Hany"></picture></a>
