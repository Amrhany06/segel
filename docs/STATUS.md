# Status

Last updated: 2026-12-31

`main` now holds both copies of Segel: the code that was behind the live site (never in git before) and this repository.
The site is deployed from `segel-webapp/` with the Vercel CLI, so a push does not deploy it.

**Done:** AI capture and review from the live site, strict Firestore rules, visit notes under the share link, no invented
medical data, demo labels, rules tests and medicine checker tests. Sign-up asks each patient to turn the
emergency card on or off, and hidden details stay hidden when edited, also with Settings open in two tabs.

**Not done:**
- `firestore.rules` still has to be deployed. Until then, saving a visit note fails with a message and everything else works.
- Not tested: Google sign-in, phone SMS and a real Gemini reading, because they need real keys.
- Accounts created before the sign-up choice may have a public card while their switch says off. They need a one-time fix
  or a prompt in the app. Nothing has been changed in the live database.
- Patients can only see visit notes by opening the share link. There is no screen for them in the app.
- Some red buttons have dark text that is hard to read.

How to run and test: [segel-webapp/README.md](../segel-webapp/README.md)
