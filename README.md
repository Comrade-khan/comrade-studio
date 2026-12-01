# Comrade Studio

Invite-only MCQ practice platform. Vite + TypeScript, Firebase Auth (Google), Cloud Firestore, Firebase Hosting (Spark plan). No Cloud Functions, no Storage.

- **Admin**: the single email set in `src/main.ts` and `firestore.rules.txt` uploads HTML tests and approves access requests.
- **Students**: sign in with Google, request access per test, open it once approved (sandboxed iframe).
- **Security**: test HTML lives in `testContent/{id}`; Firestore rules (not the UI) enforce admin-only writes and approval-gated reads.

## Develop & deploy
```
npm install
npm run build
firebase use comrade-studio
firebase deploy --only firestore:rules,hosting
```
Full first-time setup: see `README-SETUP.md`. Rules changes should always be reviewed before deploying.
