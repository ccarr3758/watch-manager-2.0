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
