# HouseInKigali

Next.js property listings and property-management site for HouseInKigali in Kigali, Rwanda. Express provides the SQLite API and upload handling; all public and admin pages are rendered by the Next.js App Router.

## Run locally

1. Install the dependencies with `npm install`.
2. Set a persistent `JWT_SECRET` environment variable before launching the server.
3. Run `npm run dev` and open <http://localhost:3000>.
4. On first setup only, create the administrator at `/admin/signup`. Further public admin sign-ups are disabled.

For production, build with `npm run build`, set `NODE_ENV=production`, then run `npm start`. The custom server hosts the Next.js app and Express API together. Property records are stored in `data.db`; uploaded images are stored in `uploads/`.

## Admin password recovery

Password reset links are sent through the Resend email API. Configure these environment variables to enable recovery:

- `RESEND_API_KEY` — Resend API key
- `HOUSEINKIGALI_EMAIL_FROM` — verified sender address in Resend
- `APP_URL` — public base URL used in reset links
- `JWT_SECRET` — persistent, high-entropy secret for admin sessions

Without the email settings, the recovery page reports that email delivery is not configured instead of claiming a reset email was sent.

## Listings

The admin property form accepts up to 20 images per listing (8 MB each). The first uploaded image is used on listing cards; all uploaded images are available in the property detail gallery. Search matches property title, location, type, city, and sale/rent status.

On the homepage, Popular properties are ranked by booking requests. Recent properties show the newest listings that have not yet received requests, so the two sections do not repeat the same homes.
