# Status

Last updated: 2026-12-30

Branch `merge/live-dec19` joins the two copies of Segel: the code behind the live site (never in git) and this repository.

**Done:** AI capture and review from the live site, strict Firestore rules, visit notes under the share link, no invented
medical data, demo labels, rules tests and medicine checker tests.

**Not done:**
- The branch is not pushed, and neither the site nor the rules are deployed from it.
- Deploy the rules and the site together. Visit notes need the new rules.
- Not tested: Google sign-in, phone SMS and a real Gemini reading, because they need real keys.
- Patients can only see visit notes by opening the share link. There is no screen for them in the app.
- Some red buttons have dark text that is hard to read.

How to run and test: [segel-webapp/README.md](../segel-webapp/README.md)
