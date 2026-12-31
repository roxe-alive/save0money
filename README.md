# Deploy Koban Quest to Vercel

1. Push this folder to a GitHub repository and import it in Vercel.
2. In Vercel: Storage, add Neon Postgres and connect it to the project (this sets DATABASE_URL).
3. Open the database in Neon, then run db/schema.sql in the SQL Editor.
4. In Google Cloud Console, create a "Web application" OAuth client ID.
   Add your Vercel address as an Authorized JavaScript origin.
5. In Vercel environment variables, add GOOGLE_CLIENT_ID.
6. Redeploy. If you use a custom domain, also set SITE_URL (https://yourdomain.com).

To run locally: npm install, then npx vercel dev (add http://localhost:3000 to the Google origins).
