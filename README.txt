HouseInKigali
=============

This is a Next.js application. Its API routes use Turso (hosted SQLite-compatible
database) and Vercel Blob (public property photos) so that data and uploads persist
across Vercel serverless invocations.

Vercel setup
------------

1. Create a Turso database and an auth token. The Turso CLI commands are:

   turso db create houseinkigali
   turso db show --url houseinkigali
   turso db tokens create houseinkigali

2. In the Vercel project, open Storage, create a **public** Blob store, and connect
   it to this project. Create or connect a read-write token and make sure
   `BLOB_READ_WRITE_TOKEN` is available in Production and Preview.

3. Add these environment variables to the Vercel project:

   - `TURSO_DATABASE_URL` — the URL from `turso db show --url`
   - `TURSO_AUTH_TOKEN` — the token from `turso db tokens create`
   - `JWT_SECRET` — a private random string of at least 32 characters
   - `BLOB_READ_WRITE_TOKEN` — provided by the connected Vercel Blob store

   For password reset emails, also set `RESEND_API_KEY`,
   `HOUSEINKIGALI_EMAIL_FROM`, and optionally `APP_URL` to the production site URL.
   Never commit these values to the repository.

4. To transfer the existing local listings, admin account, bookings, settings,
   and property photos, pull the Turso and Blob environment variables into your
   local shell and run this once before deploying:

   PowerShell:

   $env:TURSO_DATABASE_URL = "libsql://your-database.turso.io"
   $env:TURSO_AUTH_TOKEN = "your-database-token"
   $env:BLOB_READ_WRITE_TOKEN = "your-blob-token"
   npm run migrate:data

   The migration imports the tracked `data.db` and files in `uploads/`. It refuses
   to import into a database that already contains application records. Keep the
   migration environment variables private.

5. Push the changes to the connected Git repository and redeploy on Vercel. The
   project uses the standard Next.js build; no custom Express server or
   `vercel.json` routing configuration is needed.

Local development
-----------------

Run `npm run dev`. Without Turso credentials, the API uses the local `data.db`;
property photos are written to the ignored `public/uploads/` directory. When
Turso credentials are present, the API uses that database instead.

The first administrator can be created at `/admin/signup`. Once created, public
administrator registration is closed.
