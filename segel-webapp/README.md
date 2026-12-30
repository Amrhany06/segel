# Segel web app

Next.js app for a patient-owned medical record. The project overview is in the [main README](../README.md).

## Run it

```bash
npm ci
cp .env.example .env.local   # then fill in the Firebase and Gemini keys
npm run dev
```

## Check it

```bash
npm run lint
npm run typecheck
npm test              # medicine checker
npm run test:rules    # Firestore rules, in the emulator
npm run build
```

`test:rules` needs Java and the Firebase CLI (`npm i -g firebase-tools`). If the emulator stops with
"Unable to establish loopback connection" on Windows, set this first:

```powershell
$env:JAVA_TOOL_OPTIONS = "-Djdk.net.unixdomain.tmpdir=C:/Users/Public"
```

To use the app without touching real data, set `NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-segel` and
`NEXT_PUBLIC_USE_EMULATORS=true` in `.env.local`, then run
`firebase emulators:start --only auth,firestore --project demo-segel`. The switch only works on localhost.

## Access rules

`firestore.rules` is the only thing protecting patient data, so run `npm run test:rules` before deploying it.

- Only the patient can read or write `patients/{uid}` and everything under it.
- `/c/[cardId]` reads one public emergency card by id. Cards cannot be listed, and a disabled card is hidden.
- `/r/[grantId]` reads a snapshot stored in the share link until the link expires or is revoked.
  A read-write link can also add visit notes under that link. The writer is not signed in, so notes are unverified.

## Demo features

The health pass (`/verify`), lab booking, medicine refill and health summary are demos. They are not connected to
any lab, pharmacy or authority, and the screens say so. Keep those labels until the real service exists.
