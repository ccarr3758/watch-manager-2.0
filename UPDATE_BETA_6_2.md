# Second Era Beta 6.2 — Direct Found connection (first live validation)

## Install

1. Run beta6_2_found.sql in the existing Supabase SQL Editor. This is additive; existing Plaid connections, inventory, sales and bank reconciliation remain untouched.
2. You can keep the existing PLAID_WEBHOOK_URL in Vercel. The new connector derives its callback URL from it. If that variable is unavailable, configure FOUND_NATIVE_REDIRECT_URI = https://watch-manager-20.vercel.app/api/found-native-callback (substitute the actual production hostname if different). No additional API key or Gemini credentials are needed.
3. Upload these six runtime files to your existing repository in one commit, preserving folders:
   - public/index.html
   - public/beta2.js
   - api/integrations.js
   - api/found-native-callback.js (new)
   - lib/found-native.js (new folder/file)
   - vercel.json
   Do not overwrite config.js, any other API or public files, or your database. SQL, this guide, and tests are optional repository files, not runtime.
4. Wait for the usual production deployment. Hard refresh the app. Open Accounts > Found Bank > Connect directly to Found. Sign in on the official Found site and authorize read-only access. On returning to Second Era, choose the correct business and refresh live balances.
5. Confirm the returned balance and pocket values against your Found app. Inspect the direct transaction preview for the recent payout. The first authenticated response is essential to validate the provider-specific money units, field names, and transaction IDs.
6. If desired, enable five-minute automatic direct checks while the app is open. The setting defaults to off because Found's public guide does not state request limits or pricing. The existing Plaid background sync remains enabled; it does not overwrite direct snapshots.

## What this does and does not do

- Direct Found MCP server (https://my.found.com/api/mcp), using Found's published OAuth configuration and official read-only tools. No AI/LLM request needed.
- OAuth state is one-time, short-lived, hash-verified, and tied to your authenticated Second Era workspace. Uses PKCE S256 and server-encrypted tokens. No bank passwords or tokens stored in the browser. No payment, transfer, feedback or assistant tools called.
- Direct data is presented separately in Accounts, Finances and Overview, with retrieval timestamps and individual pocket values; a transaction preview is available in Accounts. Only explicitly identified cents/dollars fields are currency-formatted; ambiguous units remain as supplied. No guessed totals.
- Existing Plaid data continues powering the existing financial metrics/reconciliation until direct provider amounts, pending/posted states, pagination and cross-provider transaction IDs are verified. The direct view never books transactions or duplicates ledger entries. This is an intentionally non-destructive first live connection stage, not a full Plaid replacement.
- Found advertises authorization-code OAuth (not refresh-token grant); reauthorization may be needed when an access token expires. Direct app-closed sync is not implemented; existing Plaid webhook still works.
- Found public documentation does not state MCP pricing or request limits. The client will not call the paid Plaid refresh/balance endpoints.

## Validation

Public official MCP endpoint returned HTTP 401 with the protected resource metadata URL. Metadata advertised https://my.found.com as issuer; OAuth authorize/token/register endpoints; S256 code challenge; public client authentication; scope mcp_access. No authenticated provider data was accessed and no client registration or bank connection was made during development. The OAuth registration/exchange, schema handling, business selection, direct retrieval and concurrent cloud writes were tested against mocked responses only. Actual Found sign-in, live response shape, billing limits and browser rendering remain unverified. If the connection fails, record the exact message in the direct Found card without exposing credentials.

Automated tests passed: npm test; node tests/found-native.cjs; node tests/parts.cjs; node tests/bank61.cjs; node tests/market-ui-unit.cjs. No deployment performed.
