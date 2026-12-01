# Comrade Studio — beginner setup

1. Create a Firebase project at https://console.firebase.google.com/.
2. Project settings → General → Your apps → Web app (</>). Copy the web config and replace the PASTE_ values in src/main.ts.
3. Replace YOUR_ADMIN_EMAIL@gmail.com in src/main.ts and firestore.rules.txt with your exact Google email.
4. Firebase Console → Authentication → Get started → Sign-in method → Google → Enable and Save.
5. Build → Firestore Database → Create database (production mode).
6. Open Firestore Rules, paste firestore.rules.txt after replacing the admin email, and Publish.
7. Install Node.js LTS from https://nodejs.org/. In a terminal run:
   npm install -g firebase-tools
   firebase login
8. In the project folder run:
   npm install
   npm run build
   firebase use --add
   firebase deploy --only firestore:rules,hosting
9. The public URL is https://YOUR_PROJECT_ID.web.app. If sign-in gives unauthorized-domain, add the hostname in Authentication → Settings → Authorized domains.

## Test with a fake student
Use a second Google account in an incognito/private window or a different browser profile. Sign in, save a name, request a test, then sign in as admin in your regular browser and approve the request. Refresh the student page; Open test should work only after approval. Try a test without approval to confirm the content is blocked.

## Common fixes
- permission-denied: publish rules; compare admin email in both places; confirm the access status is approved.
- unauthorized-domain: add the current site domain under Authentication → Settings → Authorized domains.
- popup blocked: allow popups or use Chrome.
- invalid API key: replace every PASTE_ config value.
- admin tools missing: admin email must exactly match the Google account.
- file too large: Firestore document limit is about 1 MiB; app rejects HTML over 850,000 bytes.
- tests missing: upload with hidden=false and verify Firestore is created.

## Security
Test metadata lives in tests/{id}; HTML is stored separately in testContent/{id}. Students cannot read testContent until their users/{uid}/access/{testId}.status is approved. The iframe sandbox omits allow-same-origin, popups and top-navigation. Review HTML before upload; do not collect passwords or sensitive personal information in tests. No Firebase Storage or Cloud Functions are used.

Note: This project is a static Vite app. Its Firebase Hosting deployment is separate from any AppDeploy preview link.
