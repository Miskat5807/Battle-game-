# Number Battle Online - Free Edition

Mobile-first 1 vs 1 number guessing game. This edition uses Cloudflare Pages Functions + D1 and does not require Firebase or a paid Firebase plan.

## Included
- Create a private room with a six-digit code
- Join a friend's room
- Basic random matchmaking
- Server-side secret numbers (not returned by the API)
- Higher / Lower hints and alternating turns
- Mobile-friendly interface and shareable invite link

## Free-tier notes
Cloudflare Workers Free currently includes 100,000 Worker/Pages Function requests per day. D1 Free currently includes 5 million rows read/day, 100,000 rows written/day, and 5 GB total storage. If a limit is reached, API requests may stop until the daily reset. These are provider limits, not a promise of unlimited free usage. Do not upgrade to a paid plan or add a payment method for this setup.

## Deploy from a phone
1. Push this complete folder to a GitHub repository. Keep the `functions/api/[[path]].js`, `migrations/0001_init.sql`, `src/`, `index.html`, and `package.json` paths exactly as shown.
2. Create a free Cloudflare account and open Workers & Pages > Create > Pages > Connect to Git.
3. Select the GitHub repository. Framework preset: **Vite**. Build command: `npm run build`. Build output directory: `dist`. Deploy.
4. In the Pages project, open Settings > Functions > D1 database bindings. Add a binding named `DB` and select a D1 database. If no database exists, create one under Workers & Pages > D1 SQL Database. Keep the Workers Free plan.
5. Open the D1 database's Console and run the full SQL in `migrations/0001_init.sql` once.
6. Trigger a new Pages deployment (Deployments > Retry deployment) after adding the binding.
7. Open the `*.pages.dev` URL on two phones. Create a room on one and join with its six-digit code on the other.

## Important
This is a prototype, not a production-certified game. It uses a browser-generated random player token as a lightweight guest identity. Do not use it for prizes, payments, or sensitive information. Add stronger identity, abuse protection, room expiry, rate limiting, monitoring, and automated tests before public launch. Classic mode supports numbers 1–100 only. APK packaging can be considered after the website is tested.
