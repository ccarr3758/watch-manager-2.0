# Second Era — Vercel deployment

This project is the upgraded Second Era Business Manager, packaged as a static Vercel website without a framework or compilation step. Six genuinely guided, branching question-by-question workflows replace the old forms. Inventory, orders, finances, photo studio and account settings are retained. Each wizard offers context-specific next steps. Existing data format and storage key are preserved.

## Deploy from Windows (no GitHub required)

1. Extract the ZIP into a folder.
2. Install Node.js LTS from https://nodejs.org/ if needed.
3. Open the extracted folder in a terminal (Command Prompt, PowerShell, or Windows Terminal).
4. Run:
   ```sh
   npx vercel login
   npx vercel --prod
   ```
5. Select your Vercel account, link to your existing Second Era project if desired (or create one), and retain the project directory as `.`. Vercel will return the production URL.

## Deploy with GitHub

Upload the extracted folder's contents (including `public/index.html` and `vercel.json`) into the root of a GitHub repository. In Vercel, select Add New > Project, import your repository, then Deploy. Select Other if prompted for a framework. No build or install command is required; the output directory is `public`.

## Existing business data

Before moving from a local file or another domain, open its Accounts tab and export the JSON backup. On your new Vercel URL, import that backup once. Browser storage is scoped to the site origin, so opening a new URL does not automatically carry over your old data. The sample watch in a new instance is not real inventory. API keys and settings stored in the old browser origin must be configured separately.

## Important production limitations

This is the same standalone application, not a new cloud-first backend. Data is browser-local by default; the existing Supabase push/pull feature is manual. Marketplace connectors are local toggles, not authenticated integrations. Do not use a publicly writable Supabase table or expose privileged keys. A shared multi-device business deployment with real accounts requires login, owner-scoped RLS, and a secure backend. The app currently loads Tailwind, Lucide, and Google Fonts from external CDNs; internet is required for the original styling and icons. No private user data or API keys are included in this package.
