# Segel — Feature & Requirements Spec (v2, hackathon MVP)

**Event:** IMPACT 2026, GDG on Campus ECU · Sep 9–10, 2026 · Healthcare track
**Team:** Nile Stack — Moaaz (lead, pipeline/Gemini), Amr (Firebase/data/doctor view), Zyad (UI/Arabic), Kareem (NFC, demo documents, clinical rule tables)

**How to use this document.** This file plus the proposal PDF is the full context for building Segel. The proposal explains *why*; this file defines *what* and *in what order*. Build everything tagged **MVP** in the order given in §12. Do not build anything tagged **Stretch** until every MVP acceptance check in §13 passes. Do not build anything in §11 (Out of Scope) without being asked — those are deliberate cuts.

---

## 0. Platform decision — mobile-first web app (PWA), not Flutter

**Decision:** Segel is a single Next.js (App Router, TypeScript) progressive web app, mobile-first, deployed on Vercel with Firebase as the backend. One codebase serves the patient app (`/`) and the doctor view (`/r/[grantId]`).

**Why, in the order that matters:**
1. **Team speed.** The lead's production stack is Next.js; the team can ship a polished web UI in 16 hours. A Flutter app at the same polish level is not realistic for this team in this window.
2. **NFC is simpler on the web.** The card holds a URL. Tapping a URL tag on Android or iPhone opens the browser natively — no app anywhere. Writing the tag uses the Web NFC API (`NDEFReader`) in Chrome on Android, no plugin.
3. **The demo is a browser.** Patient phone in Chrome (mirrored via `scrcpy`), doctor view on the laptop or a second phone. No APK signing, no store, no device install on the judge's phone — they scan a QR and it works.
4. **Same Firebase surface.** Firebase AI Logic, Auth (phone OTP), Firestore, Storage and Hosting all have first-class web SDKs; the "Build with AI + Firebase" story is fully intact.

**What we give up:** Flutter is one of the event's listed themes. On stage, say: "Segel is a mobile-first web app today so a doctor never installs anything; a Flutter wrapper for the patient side is roadmap." Do not apologise for it.

**Hard requirements that follow from this decision:** the app must be served over HTTPS (camera, NFC, and PWA install all require it); it must render correctly at 360–430px widths; it must be installable (manifest + service worker) so it lives on the patient's home screen like an app.

---

## 1. Product summary

Segel is a patient-owned online medical record. The patient — or the family member managing their care — photographs the prescriptions, lab reports and scans they already have. Gemini reads and structures them into one growing record. Every new document is reconciled against the record: names normalised, labs charted, active-prescription conflicts flagged. A doctor opens the record from a patient-approved, time-limited link, QR code or NFC card — never a standing connection, never a doctor login.

**One-line test for every feature:** does it help a doctor see accurate history in seconds, or help the patient trust what they see? If neither, cut it.

---

## 2. Roles

| Role | Identity | Notes |
|---|---|---|
| **Patient** | Firebase Auth, phone + OTP; **national ID as the record key** | Owner of exactly one record. The 14-digit Egyptian national ID is entered at onboarding, validated for structure, parsed for DOB / sex / governorate, and stored **only as a salted hash** (`nationalIdHash`) plus the derived fields and last 4 digits. One record per hash. The ID is never the login credential (it cannot be verified) and the raw number is never persisted. |
| **Caregiver-proxy** | Same session as Patient | An adult child managing a parent's care uses the patient's phone number and session. Same permissions as Patient. No separate accounts, no profile switching (Out of Scope). |
| **Doctor** | Firebase **anonymous** auth, created silently on first open of a grant link | No password, no doctor account, no email. Identity exists only to bind a grant to one device and to write an access log. Expires with the grant. |

---

## 3. Roles & permissions matrix

Source of truth for every access decision. Anything not listed defaults to **denied**.

| Action | Patient / Proxy | Doctor, active grant, read-only | Doctor, active grant, read+write | Doctor, no / expired / revoked grant |
|---|---|---|---|---|
| View timeline, meds, labs, diagnoses, alerts, source photos | Always | Yes | Yes | No |
| Add a document (photo → extraction → review → commit) | Always | No | Yes (same pipeline, `uploadedByRole: "doctor"`) | No |
| Edit an already-committed field | Always | No | No | No |
| Delete a document or the account | Always | No | No | No |
| Create a grant (link / QR / NFC), choose read-only vs read+write | Always | No | No | No |
| Approve a device on a grant | Always | — | — | — |
| Revoke a grant | Always, instantly | No | No | No |
| View access log | Always | No | No | No |
| Forward a grant to another doctor | No (Out of Scope; patient creates a new grant instead) | No | No | No |

**Key rules**
- Doctors never edit or delete anything. Their only write is *adding* a document through the same capture pipeline the patient uses.
- The extracted fields a doctor adds are still reviewed on the doctor's screen before commit, exactly as for the patient.
- **Emergency card (break-glass) — MVP.** The physical card's URL opens the *emergency page* immediately, with no approval: only the fields the patient has explicitly opted in (§7.13). Every open is logged. From that page, "Request full record access" starts the normal approval flow. There is no other unapproved path to any data.

---

## 4. Access-grant design (no Cloud Functions required)

Cloud Functions require the Firebase Blaze plan. The MVP must work on the free plan; Functions are optional hardening (§8). The grant model below is enforced entirely by Firestore Security Rules.

**Flow**
1. Patient taps *Share* → chooses `readOnly` or `readWrite` and an expiry (default 48h, max 7d) → app generates `grantId` = 22+ chars of `crypto.getRandomValues` base64url (unguessable; the grantId *is* the token) → writes `patients/{pid}/accessGrants/{grantId}` and `grantIndex/{grantId} = {patientId}`.
2. Share surfaces: URL `https://<host>/r/{grantId}`, a QR of that URL, or *Write to card* (Web NFC). **The NFC card carries `https://<host>/c/{cardId}`** (the patient's permanent card URL, §7.13), which shows the emergency page and offers "Request full access"; a per-doctor grant link is created from that request. Rewriting the card is never needed.
3. Doctor opens URL → app signs in anonymously → reads `grantIndex/{grantId}` (allowed for any signed-in user, gives only `patientId`) → creates `patients/{pid}/accessGrants/{grantId}/requests/{doctorUid}` with `{requestedAt, userAgent}` → shows "Waiting for the patient to approve…" and listens for approval.
4. Patient app, if open, receives the request in realtime (`onSnapshot`) and shows an approval sheet ("A device is opening your record — Allow / Deny"). On Allow, the patient's app writes `patients/{pid}.viewers[doctorUid] = expiresAt` (and `writers[doctorUid] = expiresAt` for readWrite grants) and `accessGrants/{grantId}.approvedDevices[doctorUid] = approvedAt`.
5. Security rules allow the doctor's reads because `get(/patients/{pid}).data.viewers[request.auth.uid] > request.time`. Expiry is enforced by the timestamp comparison; revoke = patient deletes the map entry. No server involved.
6. Every doctor page view and every doctor-added document appends to `accessGrants/{grantId}/log`.

**Demo note:** the patient phone is open on stage, so approval is instant and visible — it is *part of the demo* ("the doctor can't open it until she allows it"). Push notification when the app is closed is Stretch (§8).

---

## 5. Data model (Firestore)

```
patients/{patientId}                     // patientId == auth uid
  displayName, createdAt
  nationalIdHash: string                 // salted SHA-256; unique index via nationalIdIndex/{hash}
  nationalIdLast4: string
  dateOfBirth, sex, governorateCode      // derived from the national ID, editable
  bloodType: "A+"|"A-"|"B+"|"B-"|"AB+"|"AB-"|"O+"|"O-"|null   // patient-entered
  allergies: [{ substance, reaction, severity: "mild"|"severe", source: "patient"|documentId }]
  emergencyContacts: [{ name, relation, phone }]      // max 3
  cardId: string                         // permanent card/emergency id, random 22+ chars
  emergency: {                           // what the emergency page may show; all default false
    enabled: boolean,
    showBloodType, showAllergies, showConditions, showCriticalMeds, showContacts: boolean,
    conditionIds: string[],              // diagnoses the patient confirmed for display
    criticalPrescriptionIds: string[]    // e.g. insulin, anticoagulant
  }
  viewers:  { [doctorUid]: Timestamp expiresAt }   // read access, rules-enforced
  writers:  { [doctorUid]: Timestamp expiresAt }   // add-document access
  summaryAr, summaryGeneratedAt, summaryRecordVersion   // cached plain-Arabic summary
  recordVersion: number                  // bumped on every commit; drives cache invalidation

patients/{patientId}/documents/{documentId}
  type: "prescription" | "lab_report" | "scan" | "discharge_summary" | "other"
  documentDate: Timestamp | null         // date ON the paper, not upload date
  issuer: { doctorName: string|null, facility: string|null }
  sourcePhotoPath: string                // Storage path; never deleted while doc exists
  uploadedByRole: "patient" | "doctor"
  uploadedByUid, uploadedAt
  extractionConfidence: number           // 0–1, document level
  rawExtractionJson: string              // full Gemini output, audit/debug only
  reviewed: boolean                      // true after the review screen commit
  correctedFields: string[]              // field paths the human changed

patients/{patientId}/diagnoses/{diagnosisId}
  condition, conditionNormalized, diagnosedBy, diagnosedDate
  status: "active" | "resolved" | "chronic"
  sourceDocumentId, confidence

patients/{patientId}/prescriptions/{prescriptionId}
  drugName                 // as written (brand or generic)
  genericName              // canonical, from normalization
  drugClass                // canonical class from the normalization table, used by conflict rules
  dose, frequency, route
  prescribedBy, startDate, courseLengthDays: number|null
  status: "Active" | "Completed" | "Discontinued"
  statusSetBy: "extraction" | "patient" | "auto_expiry"
  sourceDocumentId, confidence

patients/{patientId}/labResults/{resultId}
  testName                 // as written
  testCode                 // canonical (e.g. "hba1c", "creatinine", "sbp", "dbp", "ldl")
  date, orderedBy
  value: number|null, valueText: string   // keep the raw string too
  unit, referenceRange
  flag: "normal" | "abnormal" | "unknown"
  sourceDocumentId, confidence

patients/{patientId}/alerts/{alertId}
  type: "conflict" | "duplicate_active" | "duplicate_test" | "overdue_recheck"
  ruleId                   // which deterministic rule fired
  relatedPrescriptionIds: string[]   // or relatedLabResultIds
  severity: "info" | "warning" | "high"
  explanationAr: string    // Gemini-written, plain Arabic, based on the rule text
  status: "open" | "acknowledged"
  createdAt, recordVersionAtCreation

patients/{patientId}/accessGrants/{grantId}
  permission: "readOnly" | "readWrite"
  label: string            // free text the patient types, e.g. "Dr. Hany – Cardiology"
  createdAt, expiresAt
  revoked: boolean, revokedAt
  approvedDevices: { [doctorUid]: Timestamp }

patients/{patientId}/accessGrants/{grantId}/requests/{doctorUid}
  requestedAt, userAgent, status: "pending" | "approved" | "denied"

patients/{patientId}/accessGrants/{grantId}/log/{entryId}
  at, doctorUid, action: "opened" | "viewed_document" | "added_document", documentId?

grantIndex/{grantId}
  patientId               // readable by any signed-in user

nationalIdIndex/{nationalIdHash}
  patientId               // uniqueness; create-only by the owner, never readable

emergencyPublic/{cardId}                 // PUBLIC READ (unauthenticated). Written ONLY by the patient's app,
  displayName, age, bloodType?, allergies?, conditions?: string[], criticalMeds?: string[],
  contacts?: [{ name, relation, phone }], updatedAt
  // contains exactly the opted-in subset; rebuilt on every emergency-settings change; deleted when disabled

emergencyPublic/{cardId}/opens/{openId}  // create-only by anyone; at, userAgent (approx.), visible to patient
```

**Storage:** `patients/{patientId}/documents/{documentId}.jpg` (compressed) and `…/{documentId}_thumb.jpg`.

---

## 6. The AI pipeline — explicit

All Gemini calls are client-side through **Firebase AI Logic** (`firebase/ai` in the web SDK) using the newest Gemini *Flash* model available at build time; keep the model ID in one constant. Use `responseSchema` with `responseMimeType: "application/json"` — never free-text-then-regex. Set temperature 0.1 for extraction.

| Step | Trigger | Input | Output | Where |
|---|---|---|---|---|
| **Classify + extract** (one call) | Each photo in a batch | Compressed image + system prompt | JSON per schema §6.1 | Client |
| **Normalize** | After extract | `drug_name`, `test_name` strings | `genericName`, `drugClass`, `testCode` | Client, deterministic table first, Gemini suggestion second |
| **Reconcile** | On every commit | All `Active` prescriptions + all labs | New/updated `alerts` | Client, deterministic rules §6.3 |
| **Explain alert** | When a rule fires | Rule text + the two prescriptions | `explanationAr` | Gemini text call |
| **Summarize** | On demand, cached by `recordVersion` | Structured record only (never images) | `summaryAr` | Gemini text call |
| **Ask-the-record** (Stretch) | Doctor types a question | Question + structured record | Grounded answer with `sourceDocumentId` citations or "not in this record" | Gemini text call |

### 6.1 Extraction schema (enforce exactly)

```json
{
  "document_type": "prescription | lab_report | scan | discharge_summary | other",
  "document_date": "YYYY-MM-DD | null",
  "date_confidence": 0.0,
  "issuer": { "doctor_name": "string|null", "facility": "string|null", "specialty": "string|null" },
  "language": "ar | en | mixed",
  "overall_confidence": 0.0,
  "medications": [
    { "drug_name": "", "generic_name_guess": "", "dose": "", "frequency": "", "route": "", "course_length_days": null, "confidence": 0.0 }
  ],
  "lab_results": [
    { "test_name": "", "value": "", "unit": "", "reference_range": "", "flag": "normal | abnormal | unknown", "confidence": 0.0 }
  ],
  "diagnosis_mentions": [
    { "condition": "", "status_guess": "active | resolved | chronic | unknown", "confidence": 0.0 }
  ],
  "scan_findings": [
    { "region": "", "finding": "", "confidence": 0.0 }
  ],
  "illegible_regions": [ "string" ]
}
```

**Prompt requirements (system instruction):** you are reading Egyptian medical documents; handwriting may be Arabic, English or mixed, and Egyptian brand names are common; extract only what is on the page; never infer a diagnosis from a drug; return `null` and low confidence rather than guessing; dates may be dd/mm/yyyy; medications may be written by brand (map to generic in `generic_name_guess` only if certain); output JSON only.

**Confidence handling:** any field with confidence < 0.6, and any document with `overall_confidence` < 0.5, is visually flagged on the Review screen (§7.3) and cannot be committed without the user tapping it (confirm or edit).

### 6.2 Normalization tables (ship as JSON in the repo, owned by Kareem)

- `drugs.json` — ≥ 200 entries: `{ brand, generic, drugClass, aliases[] }` covering the most common Egyptian brands (Panadol, Cataflam, Voltaren, Brufen, Glucophage, Amaryl, Diamicron, Concor, Norvasc, Capoten, Tritace, Lipitor, Crestor, Aspocid, Plavix, Marevan, Augmentin, Flagyl, Nexium, Controloc, Lasix, Aldactone…). Matching: exact → alias → case/diacritic-insensitive → Gemini `generic_name_guess` (flagged "unverified") → unmapped (flagged, excluded from conflict rules).
- `labs.json` — ≥ 40 entries: `{ testCode, canonicalName, aliases[], unit, chartable: boolean, direction }` covering HbA1c, FBS, PPBS, creatinine, urea, eGFR, ALT, AST, TSH, LDL, HDL, TG, cholesterol, Hb, WBC, platelets, vitamin D, uric acid, INR, SBP, DBP.
- `conditions.json` — ≥ 60 common condition aliases (diabetes / DM / سكر / type 2 → `t2dm`, hypertension / HTN / ضغط → `htn`, …).

### 6.3 Reconciliation rules (deterministic; Gemini only writes the explanation)

| ruleId | Fires when | Type / severity |
|---|---|---|
| `dup_active_generic` | Two `Active` prescriptions share `genericName` from different `sourceDocumentId` | `duplicate_active` / high |
| `dup_active_class` | Two `Active` prescriptions share `drugClass` in a single-agent class (ACE inhibitor, ARB, statin, PPI, SSRI, sulfonylurea, beta-blocker) | `conflict` / warning |
| `interaction_pair` | Two `Active` prescriptions whose classes appear in `interactions.json` (≥ 30 pairs: NSAID+anticoagulant, NSAID+ACEi/ARB, ACEi+ARB, ACEi+K-sparing diuretic, macrolide+statin, fluoroquinolone+corticosteroid, SSRI+NSAID, sulfonylurea+fluoroquinolone, metformin+contrast-note, warfarin+antibiotic, …) | `conflict` / severity from table |
| `dup_test_14d` | Same `testCode` ordered by different `orderedBy` within 14 days | `duplicate_test` / info |
| `overdue_recheck` | Chronic condition present and its marker (`t2dm`→`hba1c` 6 months, `htn`→`sbp` 3 months, CKD→`creatinine` 3 months) has no result within the window | `overdue_recheck` / info |
| `auto_expiry` | `Active` prescription whose `startDate + courseLengthDays < today` | Set `status = Completed`, `statusSetBy = auto_expiry` (no alert) |

Rules run client-side on commit, are idempotent (same inputs → same alertIds, derived from `ruleId + sorted related ids`), and never delete a patient-acknowledged alert.

**Every alert renders with:** the rule's plain name, the two source entries with tap-to-photo, the Gemini explanation in Arabic, a confidence/severity badge, and the fixed footer **"اتأكد من الدكتور — Confirm with your doctor"**. Never phrased as a diagnosis.

---

## 7. Screens & flows (with acceptance criteria)

All patient screens: Arabic (RTL) default with English toggle; doctor view: English default with Arabic toggle. Minimum tap target 44px. Every screen must be usable one-handed on a 360px-wide phone.

### 7.1 Onboarding — MVP
Phone entry (Egyptian format hint, +20) → OTP → **national ID** (14 digits; structural validation: century digit 2/3, valid date, governorate code; DOB, sex and governorate auto-filled and shown for confirmation; hashed client-side with a per-project salt from env; duplicate hash → "this ID already has a record, log in with its phone") → name → consent screen (processing + sharing + emergency card, three separate checkboxes) → blood type and allergies (skippable, "add later"). Firebase phone auth on web needs an invisible reCAPTCHA; configure **test phone numbers with fixed codes** in the Firebase console for the demo.
*Done when:* a new phone number reaches the empty timeline in < 60s; a returning user lands on the timeline directly.

### 7.2 Home / Timeline — MVP
Chronological cards by `documentDate` (newest first), type icon, issuer, one-line summary (e.g. "3 medications", "HbA1c 8.4%"). Filter chips: All / Prescriptions / Labs / Scans / Diagnoses. Sticky "Add documents" button. Alert banner at top when open alerts exist. Empty state explains "photograph the papers you already have."
*Done when:* 8 seeded documents render in correct date order in < 1s on reload; filters work; alert banner deep-links to Alerts.

### 7.3 Capture → Processing → Review & correct → Commit — MVP
- Capture: `<input type="file" accept="image/*" capture="environment" multiple>` plus gallery; client-side compress to ≤ 1600px longest side, JPEG q0.8; upload to Storage with progress.
- Processing: one card per photo with state (uploading / reading / done / failed); photos processed in parallel (max 3 concurrent); a failed photo can be retried alone.
- **Review & correct** (the trust screen): split view — source photo (pinch-zoom) above, extracted fields below, grouped by section. Low-confidence fields have an amber outline and an "Check this" label; the Commit button is disabled until each flagged field is tapped (confirm) or edited. Any field editable inline. Document type and date editable. "Not a medical document — discard" available.
- Commit: writes document + child entries, runs normalization + reconciliation, bumps `recordVersion`, returns to Timeline with the new cards highlighted.
*Done when:* 8 photos go from picker to timeline in ≤ 90s on venue wifi; a wrong drug name can be corrected before commit and the correction is reflected in the record and `correctedFields`.

### 7.4 Record detail — MVP
Tap any timeline card → full extracted fields + the source photo (zoomable) + "Open original". From a medication: status control (Active / Completed / Discontinued) editable by owner only. Every child entry across the app has a "source" chip that opens this.
*Done when:* every field on every list traces to a photo in ≤ 2 taps.

### 7.5 Medications — MVP
Three groups: Active / Completed / Discontinued. Each row: brand, generic (with "unverified" badge if from Gemini guess), dose/frequency, prescribed by, start date. Owner can change status (writes `statusSetBy: "patient"`), which re-runs reconciliation.

### 7.6 Labs & Trends — MVP
List grouped by `testCode`; any test with ≥ 2 results shows a sparkline; tap → full Recharts line chart with reference range band and points tappable to the source photo. HbA1c, creatinine, SBP/DBP must chart in the demo.
*Done when:* the seeded patient's HbA1c shows three points on a chart with the reference band.

### 7.7 Alerts — MVP
Dedicated tab with badge count. Cards per §6.3. "Acknowledge" moves to a collapsed "Seen" section; never deletes.

### 7.8 Summary — MVP
"What's in my file" button → cached `summaryAr` if `summaryRecordVersion == recordVersion`, else generates. Plain Egyptian Arabic, ≤ 200 words: conditions, active medications, last key results, open alerts. Fixed footer: not medical advice.

### 7.9 Share — MVP
Sheet: permission (read-only default / read+write), expiry (48h default / 24h / 7d), optional label. Result screen shows: the link (copy / WhatsApp share), the QR (`qrcode.react`), and **Write to NFC card** (Web NFC; button visible only when `"NDEFReader" in window`, i.e. Chrome on Android; otherwise shows "Use QR on this device"). Writing requires a user tap and HTTPS; show "Hold the card to the top of the phone…" state and success/failure.

### 7.10 Sharing management — MVP
List of grants: label, permission, created, expires, approved devices count, status. Per-grant: **Revoke** (immediate; deletes the doctor uids from `viewers`/`writers`), access log (opened / added document, with time). Realtime **approval sheet** appears anywhere in the app when a `requests` doc is created with status `pending`.

### 7.11 Doctor view `/r/[grantId]` — MVP
- Loads with no login. Anonymous sign-in happens silently. States: *invalid link* / *expired or revoked* / *waiting for patient approval* (with a polite explanation and a spinner) / *record*.
- Record: patient name + age only (no phone), open alerts first, Active medications, latest key labs with trend arrows, then the timeline. Source photo opens in a lightbox. Print stylesheet produces a clean one-page summary.
- If `readWrite`: the same capture → review → commit flow, with the commit labelled "Add to record" and `uploadedByRole: "doctor"`. **No edit or delete controls exist anywhere in this view.**
- Every open and every document view writes a log entry.
*Done when:* opening the link on a second phone shows *waiting*, the patient's phone shows the approval sheet, tapping Allow reveals the record on the second phone within 2s; revoking on the patient phone blanks the doctor view within 2s.

### 7.13 Emergency card `/c/[cardId]` — MVP
- **Patient side (Settings → Emergency card):** master toggle; checkboxes for blood type, allergies, conditions (multi-select from extracted diagnoses, chip UI), critical medications (multi-select from Active prescriptions), emergency contacts (up to 3, name/relation/phone). Preview of exactly what a stranger will see. Saving rebuilds `emergencyPublic/{cardId}`; disabling deletes it. "Write to NFC card" and QR live here as well as in Share.
- **Public side:** opens with no login in < 1s. Big header "Emergency medical card — كارت الطوارئ", name, age, then only the enabled sections, contacts as tap-to-call buttons, a "Call 123" button (Egyptian Ambulance), a fixed line "This information was chosen by the patient. Last updated …", and at the bottom **"Request full record access"** → creates a grant request via the normal §4 flow (anonymous sign-in happens only at that moment). Every open writes an `opens` entry.
- **Never shown on the emergency page:** phone number, national ID, full medication list, lab values, documents, photos.
*Done when:* tapping the card on a phone with nothing installed shows the emergency page in < 1s; the patient's opt-out fields are absent from both the page and the `emergencyPublic` document (verify in the emulator, not just the UI); the "opens" log appears in the patient's Sharing management screen.

### 7.12 Settings — MVP (minimal)
Language toggle, Emergency card (§7.13), "Export my record (JSON)" (Stretch), **"Delete my account and all my data"** (deletes Storage files, all subcollections, `grantIndex`, `nationalIdIndex` and `emergencyPublic` entries, then the auth user — this is the PDPL erasure right and it must actually work).

---

## 8. Stretch (only after §13 passes)

1. Push notification (FCM web push) for approval requests when the patient app is closed.
2. Cloud Functions hardening (Blaze): server-side grant validation, scheduled cleanup of expired `viewers` entries, Storage deletion on account delete.
3. Voice readout of the summary (Web Speech API `speechSynthesis`, `ar-EG` voice if present).
4. Ask-the-record for doctors: grounded strictly in structured entries; every sentence cites a `sourceDocumentId`; must answer "not in this record" when absent; refuses open-ended advice.
5. JSON export of the full record (precursor to FHIR).
6. Firebase App Check (reCAPTCHA Enterprise) on Firestore, Storage and AI Logic.

---

## 9. Non-functional requirements

- **Performance:** timeline first paint < 1.5s on 4G; extraction per photo target ≤ 8s (Flash); images compressed client-side before upload.
- **Reliability for the demo:** a `demo/` folder in the repo contains the 8 demo photos and their *pre-verified* extraction JSON. A `NEXT_PUBLIC_DEMO_FALLBACK=1` flag makes the pipeline use the cached JSON for any photo whose hash matches, and a `NEXT_PUBLIC_GEMINI_TIMEOUT_MS=9000` timeout falls back to cache for those photos. Seed script creates the demo patient with 3 HbA1c results, 2 conflicting active prescriptions from two doctors, and 1 duplicate test.
- **Localisation:** all UI strings in a single dictionary (`ar`, `en`); RTL handled by `dir` attribute; numerals Western in both.
- **Accessibility:** contrast ≥ 4.5:1, labels on every input, focus states.
- **Privacy / PDPL:** explicit consent screen at sign-up (processing + sharing) stored with timestamp; no third-party analytics SDKs; no ads; delete-my-data works end-to-end; access log visible to patient; photos never leave Firebase Storage except to Gemini via AI Logic.
- **Security:** Firestore rules per §4 with unit tests via the Firebase Emulator; Storage rules mirror Firestore (`viewers` map check for reads); anonymous users can read only `grantIndex/{id}` and their own `requests` doc until approved; **unauthenticated** users can read only `emergencyPublic/{cardId}` and create `opens` entries; `nationalIdIndex` is never readable by clients.

---

## 10. Tech stack

- **Next.js 15+ (App Router), TypeScript, Tailwind CSS**; PWA via `next-pwa` or a hand-written manifest + minimal service worker (cache app shell only, never Firestore data).
- **Firebase web SDK:** Auth (phone), Firestore, Storage, **AI Logic (`firebase/ai`)** for Gemini, Hosting optional (deploy on Vercel).
- **Gemini:** newest Flash model via AI Logic; Pro as a manual fallback toggle on the Review screen for a single failed document.
- **UI:** shadcn/ui components, `lucide-react` icons, **Recharts** for trends, `qrcode.react` for QR, `browser-image-compression` for client compression.
- **NFC:** Web NFC `NDEFReader.write({ records: [{ recordType: "url", data }] })` (Chrome Android). Reading is native OS behaviour; no reader code needed.
- **Testing:** Vitest for normalization + rules engine; Firebase Emulator rules tests; one Playwright smoke test for the grant flow (Stretch).

---

## 11. Out of scope — do not build

- Multi-profile accounts / profile switching
- Doctor accounts, logins, passwords, directories
- Field edit history / diff view
- Payments, billing, subscriptions
- Forwardable / re-shareable grants
- Any manual structured-entry form that bypasses the photo pipeline
- Native apps (Flutter, iOS) — roadmap only
- Push notifications, App Check, Cloud Functions before §13 passes
- Chat with the record for patients (doctor-only Stretch exists; patient chat never)
- National ID *verification* against any government service; storing the raw national ID

---

## 12. Build order (the demo path first, always)

1. Repo scaffold, Firebase config, auth with test numbers, empty timeline, seed script.
2. Capture → compress → upload → Gemini extraction → Review screen → commit (single photo).
3. Normalization tables + Medications and Labs screens + trend chart on seeded data.
4. Reconciliation rules + Alerts tab + Gemini explanation.
5. Grants: share sheet, QR, `grantIndex`, doctor view with approval flow, revoke, log. Security rules + emulator tests.
6. Emergency card: settings, `emergencyPublic` builder, public `/c/[cardId]` page, opens log. Web NFC write of the card URL; test on the actual demo phones.
7. Summary (cached), Settings with delete-my-data, consent screen.
8. Demo fallback cache, seed data polish, print stylesheet, PWA install.
9. Stretch, in §8 order.

---

## 13. Definition of done (all must pass before any Stretch work)

- [ ] New phone → OTP → profile → empty timeline in < 60s with a test number.
- [ ] 8 real demo photos → 8 timeline cards with correct dates, ≤ 90s total, on venue wifi; fallback cache proven by disabling network.
- [ ] Review screen blocks commit until every amber field is confirmed; an edit changes the stored value.
- [ ] Every entry on every list opens its source photo in ≤ 2 taps.
- [ ] Two active prescriptions from two doctors with a known interaction produce one `conflict` alert with an Arabic explanation and "Confirm with your doctor."
- [ ] HbA1c chart shows 3 points with a reference band; tapping a point opens its photo.
- [ ] Share → QR → second phone shows *waiting* → patient Allow → record visible in ≤ 2s → Revoke → doctor view blanks in ≤ 2s.
- [ ] NFC card written on the demo phone; tapping it on the second phone opens Chrome at `/c/…` with no app installed, and the emergency page renders in < 1s.
- [ ] Emergency page shows only opted-in fields; the `emergencyPublic` doc contains nothing else; "Request full access" leads to the approval sheet on the patient phone.
- [ ] Onboarding with a valid national ID auto-fills DOB/sex/governorate; the raw ID appears nowhere in Firestore (grep the emulator export); a second sign-up with the same ID is rejected.
- [ ] Doctor view has zero edit/delete affordances (grep the route for `delete`, `edit` handlers).
- [ ] Delete-my-data removes Storage files, all Firestore subcollections, `grantIndex` entries and the auth user.
- [ ] Arabic RTL layout has no clipped or mirrored icons on a 360px viewport.
- [ ] Rules tests: anonymous user cannot read any `patients/*` document without an unexpired `viewers` entry; cannot write anything except its own `requests` doc and, if in `writers`, new `documents` (create only).
