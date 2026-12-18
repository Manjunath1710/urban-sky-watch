# Urban Sky Watch — Firebase & Vercel Deployment Guide

## 1. Firebase Backend Configuration (`urban-sky-watch-final`)

- **Project ID**: `urban-sky-watch-final`
- **Firestore Database**: `(default)` in `asia-south1`
- **Security Rules**: `firestore.rules` (enforces `request.auth.token.admin == true` custom claims for moderation, strict author ownership on drafts/pending records, and public read-only access to `status == 'approved'` observations)
- **Indexes**: `firestore.indexes.json`
- **CLI Config**: `.firebaserc` & `firebase.json`

### Required Firebase Console Steps (Authentication)

1. Open **Firebase Console** -> `urban-sky-watch-final` -> **Authentication** -> **Get started**.
2. Under **Sign-in method**, enable:
   - **Email/Password**
   - **Google** (select a Project support email and save)
3. Under **Authentication -> Settings -> Authorized domains**, ensure the following are listed:
   - `localhost`
   - `127.0.0.1`
   - `urban-sky-watch-final.firebaseapp.com`
   - Your production Vercel domain (e.g., `your-app.vercel.app` and any custom domain) once deployed.

## 2. Administrator Custom Claim Provisioning

Admin privileges are strictly enforced via Firebase Auth Custom Claims (`{ admin: true }`), never via client-side roles.

1. Ensure the administrator user has signed in or been created in Firebase Authentication under `urban-sky-watch-final`.
2. Download a local Service Account JSON key from **Firebase Console -> Project Settings -> Service accounts -> Generate new private key** (store it **outside** the repository, never commit it).
3. Run the one-time provisioning script in PowerShell:

```powershell
$env:GOOGLE_APPLICATION_CREDENTIALS = "C:\secure\urban-sky-watch-final-adminsdk.json"
node scripts/set-admin-claim.mjs --uid=<ADMIN_UID> --email=<ADMIN_EMAIL> --project=urban-sky-watch-final
```

4. On `/admin` in the web app, click **Re-check Admin Credentials** (or sign out and back in) to refresh the ID token.

## 3. Vercel Deployment Configuration

`vercel.json` is pre-configured with Vite build settings and SPA fallback rewrites (`/(.*) -> /index.html`) so direct navigation to `/map`, `/community`, `/sky`, `/dashboard`, `/observe`, `/admin`, `/login`, and `/register` works without 404s.

### Environment Variables to Set in Vercel Project Settings

Add these exact keys (matching `.env.local`) in **Vercel -> Project Settings -> Environment Variables** for Production, Preview, and Development:

- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN` (`urban-sky-watch-final.firebaseapp.com`)
- `VITE_FIREBASE_PROJECT_ID` (`urban-sky-watch-final`)
- `VITE_FIREBASE_STORAGE_BUCKET` (`urban-sky-watch-final.firebasestorage.app`)
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_FIREBASE_MEASUREMENT_ID` (optional; leave empty if Analytics is not enabled)

### Deploying to Vercel

1. Push the repository to GitHub (`.gitignore` excludes `.env*` and service-account JSON keys; verify `git status` does not include `.env.local`).
2. Import the repository in **Vercel** (Framework Preset: `Vite`, Build Command: `npm run build`, Output Directory: `dist`).
3. Configure the environment variables listed above and deploy.
4. Copy the assigned `*.vercel.app` domain into **Firebase Console -> Authentication -> Settings -> Authorized domains**.
5. Verify Google Sign-In, Email/Password auth, observation submission, admin moderation, Community sync, and Map markers on the live Vercel URL.
