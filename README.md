# Om Raje Management Portal

The visible dashboard contains the administrator login, email OTP verification, grievances and candidate applications. Analytics and the previous demo views remain in the project but are hidden. The dashboard reads real records only after authenticated requests; it does not fall back to demo data.

## Local setup

1. Use Node.js 22 or newer and run `npm install`. Set `VITE_API_BASE_URL=https://omraje-email-backend.onrender.com` in `.env.local` or in the deployment's build environment. This is also the default when no URL is configured. To use a different backend, set the variable to its **origin**; for a local backend, use `http://127.0.0.1:8081` in development only. The previous `VITE_ADMIN_API_BASE_URL` remains supported if `VITE_API_BASE_URL` is unset. Do not copy backend credentials to the dashboard. Restart Vite or rebuild after changing environment settings.
2. The backend operator must configure the existing submission database settings (`SUBMISSIONS_DATABASE_URL`, `SUBMISSIONS_DATABASE_USER`, `SUBMISSIONS_DATABASE_PASSWORD`), existing SMTP settings (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `MAIL_FROM` and `MAIL_RECIPIENT`), and admin settings (`ADMIN_JWT_SECRET`, `ADMIN_AUTH_ENABLED`, `ADMIN_CORS_ALLOWED_ORIGINS` and the migration/provisioning settings). These belong exclusively in the backend environment, never in `VITE_` variables or browser code.
3. Configure `ADMIN_CORS_ALLOWED_ORIGINS` on the backend to include the exact dashboard origin, for example `http://127.0.0.1:5175` for local development and the HTTPS dashboard origin for deployment. Preserve any existing allowed origins, using comma-separated values without trailing slashes. Admin CORS is independent of the existing public website CORS. Follow the backend README's **Admin dashboard APIs** section for database migration, first-admin provisioning and enabling authentication.
4. Run `npm run dev`, then open `http://127.0.0.1:5175`. This connects to the live backend unless overridden, so login and record changes affect real data. A production backend override and the dashboard itself must use HTTPS. Do not put database, email, JWT, GA4 or bootstrap secrets in frontend variables.

The first-time registration button explains private backend provisioning. The existing registration API requires a bootstrap secret and is intended for a trusted private client, not the browser; it is not public self-registration. Account provisioning does not sign the user in. After the first account is provisioned, sign in with its username and password, then enter the code emailed by the backend.

## Deploy to GitHub Pages

In the dashboard repository, select **Settings > Pages > Build and deployment > Source: GitHub Actions**. The deployment workflow runs on pushes to `main` or `master` and can also be started manually from the Actions tab. It builds the app with the repository path, tests it and publishes `dist`.

The expected URL for this repository is `https://vishalharne.github.io/OmRajeDashboard/`. Set the optional GitHub Actions variable `VITE_API_BASE_URL` to override the default backend origin; it is public build configuration. In Render, add `https://vishalharne.github.io` to `ADMIN_CORS_ALLOWED_ORIGINS`, preserving existing origins. Do not include the repository path or a trailing slash. GitHub Pages hosts the frontend publicly; authentication and data access are enforced by the backend.

## Dashboard behavior

- The backend verifies the password and sends an OTP; the browser receives a token only after successful OTP verification. Tokens are held in memory, not browser storage. Refreshing the page signs the browser out; the backend token remains valid until expiry unless explicitly revoked through **Sign out**.
- Grievances are selected first. Both tabs default to yesterday through today in Asia/Kolkata, inclusive. No records are requested until **Get grievances** or **Get applications** is pressed. Pagination uses the backend and shows 20 records per page.
- Grievance details include a status update and optional remarks. The backend controls authorization and supported statuses. Changes require confirmation.
- **Export Excel** downloads all records for the currently selected date range, not just the visible page. **Generate report** on the Grievances tab downloads a PDF summary and individual messages in the same range. Filenames contain an India-time timestamp; your browser controls the download folder. Exports contain personal information and should be stored securely.
- Exports retrieve multiple backend pages. If the record count or page contents change during retrieval, the export stops with an error so it can be retried; the API does not provide a transactional snapshot.
- Only database-backed submissions are returned; legacy email-only submissions are not included. Candidate resume filenames refer to existing stored metadata, not necessarily every resume emailed during submission. No resume download is provided.
- `VITE_API_BASE_URL` is public build configuration. The backend URL and admin APIs must actually be deployed and reachable before real authentication can work; this project does not deploy or alter the backend.

## Validation

`npm run build` type-checks and builds the frontend; `npm test` runs isolated API and existing GA4 adapter tests using mocks. These tests do not send email or modify production data. End-to-end verification with a real account requires a safely configured backend, SMTP, database and CORS.

## Analytics

The previously developed local GA4 adapter remains in `server` but is not mounted or accessible from the dashboard while that feature is hidden. Re-enabling it later requires a separate security review and its original local-only access precautions; do not expose GA4 credentials in the frontend.
