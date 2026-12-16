# MISTRADER Number Battle

Mobile-first online 1 vs 1 number guessing game. The top brand is **MISTRADER**.

## Project structure

Keep every folder and file in this structure. Do not flatten files when uploading to GitHub.

- `index.html`
- `src/main.js`
- `src/api.js`
- `src/style.css`
- `functions/api/[[path]].js`
- `migrations/0001_init.sql`
- `migrations/0002_player_avatars.sql`
- `package.json`

## Deploy using Cloudflare Pages (free-tier setup)

1. Push this entire project to a GitHub repository with the folder structure unchanged.
2. In Cloudflare, open **Workers & Pages** > **Create application** > **Pages** > **Connect to Git**.
3. Select the GitHub repository.
4. Framework preset: **Vite**.
5. Build command: `npm run build`
6. Build output directory: `dist`
7. Deploy.
8. In the Pages project, open **Settings** > **Functions** > **D1 database bindings**.
9. Create a D1 database named `mistrader-number-battle`.
10. Add a binding with variable name exactly `DB`, and select that database.
11. Open the D1 database > Console and run the SQL from `migrations/0001_init.sql`.
12. Redeploy the Pages project after binding and migration setup.

The API will not work until the D1 binding and SQL migration are completed.

## Important

- Use Cloudflare **Pages**, not a regular Worker deployment.
- Do not change `index.html` to point at `/main.js`; it must load `/src/main.js`.
- Keep `functions/api/[[path]].js` exactly at that path.
- This starter is intended for a free-tier deployment, subject to Cloudflare's current free plan limits.
