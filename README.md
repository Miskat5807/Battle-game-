# Number Battle Online - Stage 1

A mobile-first 1 vs 1 number guessing game starter.

## Included now
- Mobile-friendly game screens
- Create private room with a 6-digit code
- Join friend's room
- Basic random matchmaking
- Server-side secret number storage
- Higher / Lower hints and alternating turns
- Firebase callable backend source
- Firebase Hosting configuration

## Not deployed yet
This project is not yet connected to your Firebase account, so online play will not work until setup and deployment are completed. Android APK packaging is the next stage after the website is connected and tested.

## Setup
1. Create a Firebase project: https://console.firebase.google.com/
2. Add a Web App. Copy apiKey, authDomain, projectId and appId into `src/firebase.js`.
3. Enable Authentication > Sign-in method > Anonymous.
4. Create a Realtime Database. Set its rules using `database.rules.json`.
5. In `functions/src/index.ts`, change `initializeApp();` to `initializeApp({databaseURL: "YOUR_REALTIME_DATABASE_URL"});` using the exact URL shown in Firebase.
6. Deploy from a Node.js environment (GitHub Codespaces works in a phone browser):
   - `npm install`
   - `npm run build`
   - `cd functions && npm install && npm run build && cd ..`
   - `npm install -g firebase-tools`
   - `firebase login`
   - `firebase deploy`
7. Open the Firebase Hosting URL on both phones. Create a room on one phone and join from the other.

Firebase Cloud Functions deployment may require the Blaze billing plan. Check current pricing before enabling billing. Do not enter payment details unless you understand the potential charges.

## Important
This is an initial development build, not a production-certified release. Before a public launch, add automated tests, room expiration, reconnect handling, rate limiting, stronger matchmaking concurrency controls and monitoring. Secret numbers are stored separately and client database reads/writes are denied; game actions go through authenticated callable functions.

The app currently implements Classic mode (1–100). Expert mode, leaderboard, chat and Android APK packaging are planned for subsequent stages.
