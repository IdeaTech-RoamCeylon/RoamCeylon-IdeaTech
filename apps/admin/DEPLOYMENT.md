# Deploying RoamCeylon Admin on Vercel

This guide explains how to deploy the `apps/admin` Next.js 16 application to [Vercel](https://vercel.com).

---

## Method 1: Deploy via Vercel Web Dashboard (Recommended for Monorepos)

### 1. Import Repository
1. Log in to [Vercel](https://vercel.com).
2. Click **"Add New..."** > **"Project"**.
3. Select your Git provider (GitHub / GitLab / Bitbucket) and import `RoamCeylon-IdeaTech`.

### 2. Configure Monorepo Project Settings
On the project configuration screen:
- **Project Name**: `roamceylon-admin` (or your preferred name)
- **Framework Preset**: **Next.js** (auto-detected)
- **Root Directory**: Click **Edit** and choose `apps/admin`
- Ensure **"Include source files outside of the Root Directory in the Build Step"** remains **checked** (allows Turborepo / root workspace dependencies to resolve).

### 3. Build & Output Settings
When `apps/admin` is selected as the Root Directory, Vercel will automatically configure:
- **Build Command**: `next build` (or leave default; Vercel handles Next.js builds)
- **Output Directory**: `.next` (default)
- **Install Command**: `npm install` (default)

### 4. Configure Environment Variables
Expand the **Environment Variables** section and configure the following:

| Variable | Recommended Production Value | Description |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_API_URL` | `https://api.yourdomain.com` | Production URL of the analytics/ML backend. Must be `https://` to avoid browser mixed-content blocks. |
| `NEXT_PUBLIC_ADMIN_API_URL` | `https://admin-api.yourdomain.com` | Production URL of the verification backend. Must be `https://`. |
| `ADMIN_API_KEY` | `<secret>` | Server-only API key matching `ADMIN_API_KEY` / `NHOST_ADMIN_SECRET` on `RoamCeylonAdmin/backend`. |
| `NHOST_SUBDOMAIN` | `<subdomain>` | Server-only Nhost project subdomain for admin authentication. |
| `NHOST_REGION` | `ap-southeast-1` | Server-only Nhost project region. |
| `NHOST_JWT_SECRET` | `{"type":"HS256","key":"<secret>"}` | Server-only JWT secret matching Nhost Auth to verify session cookies. |
| `NEXT_PUBLIC_ANALYTICS_DEBUG` | `false` | Disables developer HUD overlays in production. |
| `ML_RECOMMENDATIONS_ALLOWLIST`| `admin` | User IDs with permanent access to ML recommendation testing. |
| `ML_RECOMMENDATIONS_ROLLOUT_PCT` | `0` | Percentage rollout (0–100) of ML recommendation cards. |

> **Important:** Since your Vercel admin panel is served over HTTPS (`https://*.vercel.app`), your backend endpoints **must** also be served over HTTPS. Browsers will block any HTTP requests as Mixed Content.

### 5. Deploy
Click **Deploy**. Vercel will install dependencies, build the Next.js app, and assign you a production URL (e.g. `https://roamceylon-admin.vercel.app`).

---

## Method 2: Deploy via Vercel CLI

If you have the [Vercel CLI](https://vercel.com/docs/cli) installed:

1. Navigate to the monorepo root:
   ```bash
   cd /path/to/RoamCeylon-IdeaTech
   ```
2. Run deployment targeting `apps/admin`:
   ```bash
   npx vercel --cwd apps/admin
   ```
   Or deploy to production:
   ```bash
   npx vercel --prod --cwd apps/admin
   ```
3. Follow the CLI prompts to link to your Vercel team/project.

---

## Backend CORS Configuration

Ensure your backends (`apps/backend` and `RoamCeylonAdmin/backend`) allow your Vercel domain in their CORS origins:
```ts
// Example NestJS / Express CORS configuration:
cors: {
  origin: [
    'https://roamceylon-admin.vercel.app',
    'https://yourcustomdomain.com',
    'http://localhost:3000'
  ],
  credentials: true,
}
```
