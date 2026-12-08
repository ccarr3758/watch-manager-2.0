# Second Era — Beta 5.5 Google Lens market research

Install over Beta 5.4 (or 5.3) by replacing the three runtime files in their existing directories in one commit:
- public/index.html
- public/beta2.js
- api/integrations.js

Keep existing Supabase configuration and data, existing GEMINI_API_KEY, and Google project billing disabled. No new SQL or eBay connection. Before deploying the patch, add server-only SERPAPI_API_KEY in Vercel Settings → Environment Variables. Get it from https://serpapi.com/manage-api-key after creating a free account. Do not put the key in source code or browser storage.

## Acceptance
1. Accounts → Google Lens Market Research → Refresh available models. Choose a model supported by the billing-disabled project.
2. Test Market Research Connection. This checks actual Gemini text and image generation and the SerpApi free account and quota, not a real Lens search. Older saved verification needs retesting.
3. Open a watch with a saved photo and choose Find comparables. The app sends a resized copy (under 500 KB) to SerpApi Image API, then performs one Google Lens visual_matches search. Gemini receives the watch image and priced candidate records, not a Search grounding request. Provider match photos appear alongside asking prices and links when available.
4. Check matches and prices manually. Listing availability and conditions are not independently verified. Estimated condition ranges and quick-sale amounts are not observed prices or guaranteed sales. Saved research opens at Cleaned & Serviced; no automatic change of asking price. Reopening saved research uses no searches; explicit Refresh runs a new search.
5. The server refuses paid SerpApi plans, unknown quota, and exhausted free quota before image upload. It does not auto-retry or fall back. The provider is authoritative for account-wide usage; parallel client requests can race the quota check. Keep the SerpApi account on its free plan and Gemini billing disabled. The app does not verify Gemini billing status.

Tests: node tests/integration.cjs and node tests/market-ui-unit.cjs. Mocked providers only. No live key, browser acceptance, or deployment performed. Listing AI and Found integration unchanged. The three runtime files are the patch; tests are supplied for reference.

Official docs: https://serpapi.com/image-api, https://serpapi.com/google-lens-visual-matches-api, https://serpapi.com/account-api

---

Historical release notes below are superseded for market research setup.

# Beta 3 upgrade — inventory acceptance release

Deploy this project to the existing Vercel project, preserving its environment variables and Supabase data. Existing connected Gemini and Found accounts do not need reconnecting. No new SQL migration or eBay connection is required. Export a backup before deployment; do not import it into a populated workspace. Reversed sales are hidden by default, but retained for audit. Found automatically files unambiguous internal transfers, eligible expense-pocket spending, and uniquely matched marketplace payouts; uncertain or possible duplicate expenses stay in review. Existing manual classifications are retained.

# Second Era — Beta 2

This is a separate upgrade of the Supabase-connected Beta 1 project. It retains the same configured public Supabase project, workspace table, login, revision guard, real-time/polling sync and existing business records. No sample records are installed. The new settings, parts, listing and banking fields are additive to the workspace JSON; no reset or destructive migration is needed.

## Deploy the upgrade

1. In the existing app, export a backup from Accounts before replacing the deployed files. Keep it private.
2. Extract this ZIP. Deploy **the whole project root**, including `public`, `api` and `vercel.json`, over the same Vercel project using the same deployment method as Beta 1. Do not deploy only `index.html` or only the public directory.
3. Keep the existing Supabase project and normal account. The public URL and publishable key are already in `public/config.js`. Do not run a destructive reset, create a second workspace, or import an old backup.
4. Reload the app on desktop and phone. If the installed home-screen shortcut retains its old icon after the deployment, remove the shortcut and add it from the updated app. Do **not** delete business data.
5. Go to Orders and reverse the existing test sale: the 1975 Timex Mercury, $45 gross / $41 pending net. Choose **Test sale / recording error**, confirm its previous stage **Testing**, and review the amounts. The app retains the audit record and restores the watch. This correction is not performed automatically or remotely by this release.

The default legacy $500 goal has been migrated to $1,700 monthly. Previously customized goals other than $500 are preserved; you can change the target in Finances.

## Connect Gemini first

Create an API key in Google AI Studio at https://aistudio.google.com/apikey. Keep the key private. In the existing Vercel project's **Settings → Environment Variables**, set:

| Name | Value |
|---|---|
| SUPABASE_URL | The same URL as public/config.js |
| SUPABASE_PUBLISHABLE_KEY | The same public publishable key as public/config.js |
| SECOND_ERA_OWNER_EMAIL | The exact email used to sign into this private app |
| GEMINI_API_KEY | New Google AI Studio authorization API key (sensitive) |
| GEMINI_MODEL | Optional model override; defaults to gemini-3.5-flash-lite |

Scope these to the desired deployment environment (Production for the live app). Redeploy after changing environment variables. Accounts → Gemini AI → **Test connection** sends a small authenticated test request. In the listing wizard use **Generate with Gemini**: the selected finished photograph and verified data are sent to Gemini to generate a draft in your approved house style. Review and edit before manually posting. The factual draft remains available if Gemini is unavailable. Never paste a real key into chat, browser app fields, source files, or a publicly shared repo.

## Connect Found read-only

Found documents that its pockets can be linked through third parties using Plaid (https://found.com/help/banking/how-do-i-connect-found-to-another-app). This build implements Plaid Link and read-only Transactions API calls, subject to your own eligibility/approval for Plaid production access and Found's supported data. A direct Found consumer login or bank API key is **not** accepted by Second Era itself. The integration is not live until your production credentials and permissions are configured.

1. Create/access your account at https://dashboard.plaid.com/ and obtain approved production Transactions access. Verify the provider pricing and terms before enabling. Do not use sandbox credentials for your real business records.
2. Run the additive `beta2_integrations.sql` in your **existing** Supabase project's SQL Editor. This creates a server-only token table; it does not change any watch records or the current workspace. Do not run it if you do not want banking setup yet.
3. In Vercel's same project, add these additional variables:

| Name | Value |
|---|---|
| PLAID_CLIENT_ID | Approved Plaid production client ID |
| PLAID_SECRET | Approved Plaid production secret (sensitive) |
| PLAID_ENV | production |
| SUPABASE_SERVICE_ROLE_KEY | Server-only Supabase service role key (sensitive; never frontend) |
| SECOND_ERA_TOKEN_ENCRYPTION_KEY | A securely generated random 32-byte key encoded in base64 (sensitive; retain the same key for later deployments) |
| PLAID_REDIRECT_URI | If required for OAuth, the exact HTTPS live app root URL registered in Plaid Dashboard |

Generate the encryption key locally with `openssl rand -base64 32`, or `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`; paste it only into the sensitive environment variable. The bearer-authenticated integration function additionally checks the owner email before doing any provider operations. Bank access tokens are encrypted in a server-only Supabase table, and Gemini keys never enter the frontend.

4. Redeploy. Accounts → Connect Found opens the official Plaid Link flow. Select Found and the appropriate business pockets. Authorize read-only transaction access through that flow. Confirm available balances and transaction dates are correct.
5. In Finances, mark your dedicated expense account. Categorize or reconcile imported purchases and match actual posted deposit(s) to recorded outstanding marketplace sales. Imported transactions are not automatically counted as overhead without classification. Manual and bank data are reconciled locally; bank records are never changed. Pending transfers remain separate until received. Avoid considering an unreconciled bank deposit plus an outstanding payout to be two different sources of money.

Only the Transactions product is requested. The app makes no transfer, payment, card charge or account-edit requests. The stored bank snapshot is the last successful read, not a guaranteed real-time balance. The initial read covers up to 180 days, subject to provider availability. Previously imported older history is retained. Refresh manually or keep the app open for periodic reads. If Plaid denies production access, use manual ledger reconciliation; do not substitute simulated data.

## Beta 2 built features

- Heritage-themed desktop/mobile layout; new overview metrics, monthly profit goal, capital, work pipeline and quick actions.
- Redesigned finance reporting, period filters, sales/COGS/overhead/net profit, available and expected funds, marketplace breakdown, six-month chart, export and ledger corrections.
- Sale reversal with exact pre-sale stage for newly recorded sales; explicit stage selection for older records, audit trail, no cash change for pending test sales. Received refunds and unrecovered costs are separately recorded.
- Parts/donor stock manager, component allocation to builds and bench sessions, donor disassembly. Compatibility and fit remain user-confirmed.
- Intake estimates separate from actual costs; case-seat measurement and fit notes for crystals, adjustable buy targets, known M24/M25/M27 suggestions, intake work plan and review shortcuts.
- Streamlined restoration task decisions without redundant inspection; timing history and configurable workshop limits; listing readiness guard, manual marketplace-specific drafts, editable AI copy and CSV output.
- Drag-and-drop wizard photo inputs and multiple upload previews, preserved originals during sharpening, wider desktop modals and compact two-column choices.
- Credential autofill mitigation: login form unmounted after successful authentication, inventory search has unique name and clear action, and no Gemini password/key field in the authenticated app.
- Existing private Supabase sync retained, isolated in-memory test mode, dated backups.
- Actual retro Second Era logo used as app icon; alternate logo can be substituted if this is not your approved final artwork.

## Verification and remaining limits

Run `node tests/regression.cjs` and `node tests/integration.cjs`. Tests are offline simulated workflow / provider tests; they do not authenticate against your real Supabase, Gemini or Found. They cover watch acquisition and estimates, bench and timing, listing, sale and reversal, component stock, payout/expense arithmetic, compatibility with the current workspace schema, provider authentication, encrypted token storage and read-only endpoint restriction. JavaScript syntax checks passed. Live desktop/mobile rendering, CSS fitting at your exact screen size, actual provider credential verification and concurrent device edits still need acceptance testing on the deployed version. The current environment did not have a functioning Chromium binary, so no visual browser test is claimed.

Photos still live within the compressed workspace JSON; private object storage migration is deferred rather than risking disruption to existing photos. The nominal crystal-seat candidate is not a catalog-verified replacement size. Multi-quantity reservation and more granular movement-specific compatibility checking, automatic marketplace connections, and automatic published listings are not included. There is no fake integration or fabricated bank balance. Backups import only into empty workspaces; export before upgrading. The UI is compact, but very long drafts or narrow phone screens remain scrollable for accessibility.

## Beta 4
Compact finance activity, expandable financial reports, account mapping moved to Settings. Only public/beta2.js and public/heritage.css need replacing for an existing Beta 3 install. Refresh Found to reprocess imported entries. No new integrations or database changes.

## Beta 5 — photo-first watch detail & market research

The current Supabase workspace remains the sole data store. No database migration is required: each watch carries optional `marketResearch` (current estimates/evidence) and `marketHistory` (up to 12 previous valuations). All existing watches, original photos, orders, expenses and bank connections remain compatible. No sample records are installed.

- Large genuine-photo gallery, finished image first, all extra photos retained and shown, next/previous controls, swipe and tap to zoom. Edit exposes existing upload, sharpening, checklist and record fields. Restoration, Timing and Listing remain separate wizards.
- Five condition tiers, defaulting to Cleaned & Serviced every time the watch opens. All tiers store range, asking, and quick-sale price. Selecting a tier is temporary; only the explicit Use price confirmation changes the actual asking price. Each estimate shows profit after anticipated fees/shipping and estimated restoration, before general overhead.
- Dashboard/Finances projected sales and profit use the Cleaned & Serviced asking price ONLY. Watches missing a valid serviced valuation are excluded and coverage is shown; an arbitrary target price is never silently treated as a serviced estimate. Sold/disassembled/donor watches are excluded. Use manual valuation to enter researched numbers without an AI request.
- Market research uses the saved primary genuine finished/intake/movement image and identity fields. One authenticated Gemini grounded request returns all tiers. Provider search evidence is required for comparable title and price; fabricated or ungrounded results fail closed. Source links may be Google grounding redirects, not direct marketplace URLs. Sold status is AI-reported evidence until manually confirmed by opening the source. Active listings are not completed sales. Google search does not supply reliable listing image URLs; no images are invented. Rejecting a comparable invalidates the associated projection until re-researched or manually replaced.
- The negative profit display now uses signed currency (e.g. −$14.85) and rounded-zero neutral, positive green, negative red in both themes.

### Gemini market configuration (Beta 5.1)

Use the existing server-side `GEMINI_API_KEY`. The owner confirmed the project has billing disabled; no additional environment variable or separate key is needed. The market endpoint remains pinned to `gemini-2.5-flash-lite` with Google Search grounding and never falls back to another model. Keep billing disabled in Google AI Studio: the application cannot independently verify Google billing status. If quota or provider access fails, existing research is preserved and manual valuations remain available.

Beta 5.1 adds native finger-tracking scroll snapping to both photo galleries, including momentum and an enlarged viewer with photo navigation. Existing zoom buttons are preserved; pinching remains browser-native. No database migrations.

### Mobile update

Replace `public/index.html`, `public/beta2.js`, `public/heritage.css`, and `api/integrations.js` in your existing GitHub repository, preserving paths. The mobile patch ZIP includes these files, package metadata, README and tests; existing config and SQL are unchanged. The full Vercel ZIP is a complete deployable project. Do not import an old workspace backup, rerun SQL or change Supabase settings for Beta 5.

### Verification

Run `npm test` to execute offline regressions and mocked integrations. No production Supabase, Google, or Found calls are made by the tests. Real Google grounding depends on free-project availability and the quality of indexed marketplace evidence; manually check source listings before relying on their sale status or prices.

The mocked Chromium browser acceptance check passed at 390 × 844 and 1280 × 900: original-photo priority, navigation and zoom, hidden editor, default serviced tier, quick-sale selection and explicit price application, independent projections, and signed profit styling. Optional repeat: with Playwright installed locally and a local copy of the Tailwind CDN script, run `TAILWIND_JS=/path/to/tailwind.js node tests/browser.cjs` (optionally set `CHROMIUM_PATH`). It blocks all nonlocal requests and uses only temporary fixtures. Actual Safari/iPhone, real Gemini and authenticated Supabase acceptance still require a live test.

## Beta 5.2 — market research diagnostics
Apply the three runtime files in this update (public/index.html, public/beta2.js and api/integrations.js) in a single commit to the existing project. No schema or environment changes. Keep the existing Gemini project billing disabled.

Accounts → Gemini Market Research → Test Market Research Connection sends one small synthetic image plus a Google Search request to the exact market model. The normal Gemini test uses the listing model and no Search, so its success does not demonstrate grounded research access. A successful market test requires actual grounding metadata. Failure shows Google's HTTP status and classified diagnostic; Vercel logs contain the same safe structured information. Raw provider messages, credentials, prompts and images are never logged. Existing valuations are not altered by either test. If a free-tier quota or permission error persists, retain manual valuation until it is resolved; never enable billing as a workaround.

Local tests: npm test and node tests/market-ui-unit.cjs. The optional tests/market-ui.cjs requires a functioning Chromium and Playwright; this environment lacks the Chromium executable, so browser rendering was not verified. Real Gemini credentials were not used and the underlying live Google error remains unknown until running the new test.

## Beta 5.3 — verified market model selection
The original Gemini listing model and key remain unchanged. Replace the three runtime files in the existing project together: public/index.html, public/beta2.js and api/integrations.js. No database migration, environment change, or billing change.

Accounts → Gemini Market Research → Refresh available models. The server lists Gemini generateContent models using the existing server-side GEMINI_API_KEY (pagination supported). Only exact Gemini 2.5 Flash and 2.5 Flash-Lite IDs are eligible candidates because Google historically documented free-tier API Search for these models. Newer or other listed models are disabled; listing is not proof of project eligibility or pricing. Google's December 2026 retirement/access restrictions may mean neither candidate works even if listed. The app never automatically tries another model and cannot prevent provider-side alias routing or independently verify billing. Keep billing disabled. If no eligible model verifies, use manual valuations; do not activate billing to work around this.

Select an eligible model and tap Test Market Research Connection. The test sends a synthetic image and a grounded Search request. A successful reply must contain grounding queries and source links. The tested model and a server-signed proof bound to the owner, model and configured key are saved through the existing revision-guarded Supabase workspace. Research uses that specific selection only. A changed key or model requires retesting. Failed tests preserve the prior saved selection and all valuations. Subsequent provider rejections or missing sources fail closed. No API credentials are exposed to the browser or logs.

Local mock regression and UI-unit tests: npm test; node tests/market-ui-unit.cjs. Browser rendering and actual API-key eligibility require live acceptance; no Chromium executable is available here. This update cannot restore a model Google has withdrawn.

Reference: https://ai.google.dev/gemini-api/docs/pricing and Google AI Developers Forum, October 28 2026: https://discuss.ai.google.dev/t/google-search-grounding/191945/2
