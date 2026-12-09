# Second Era Beta 6.5.8 — Marketplace email integration

Incremental release for the existing Beta 6.5.7 deployment. It keeps all earlier files, including Beta 6.5.5 beta2.js, Found banking, photo library and Timex decoder. No production data was touched.

## One-time installation

1. Open your existing Supabase project's SQL Editor and run `beta6_5_8_marketplace_mail.sql`. This creates a separate, private, server-only table for encrypted OAuth credentials. It does not change the existing business data or storage policies.
2. Add the files under `api/`, `lib/`, and `public/` to those same folders in your existing GitHub repository. Replace only `public/index.html`. Do not replace the whole repository with this ZIP.
3. In the existing Vercel project, add the environment variable `MARKETPLACE_MAIL_REDIRECT_URI` with your actual production app address, followed by `/api/marketplace-mail` (HTTPS).
4. Choose **only the provider that receives your Marketplace emails**:

### Gmail
- In Google Cloud Console (https://console.cloud.google.com/), select/create a project; enable Gmail API. Configure the OAuth consent screen (for private testing, add your Gmail address as a test user).
- Create an OAuth client of type **Web application**. Add the exact redirect URI from step 3 to Authorized redirect URIs.
- Set Vercel server-only environment variables `MARKETPLACE_GMAIL_CLIENT_ID` and `MARKETPLACE_GMAIL_CLIENT_SECRET`. The app requests only Gmail read-only scope plus offline token access. Google may require verification for broader production use; external OAuth apps in Testing can have refresh tokens expiring after seven days. Reconnect if authorization expires. Do not add write/send scopes.
- Official guidance: https://developers.google.com/workspace/gmail/api/auth/web-server

### Outlook / Hotmail
- In Microsoft Entra admin center (https://entra.microsoft.com/), register an application supporting personal Microsoft accounts (or organizational and personal accounts if applicable).
- Add a **Web** redirect URI identical to step 3 and a client secret. Under Microsoft Graph delegated API permissions add **Mail.Read** (not Mail.ReadWrite or Mail.Send); grant consent as required for your account. The app requests Mail.Read and offline_access.
- Set Vercel server-only `MARKETPLACE_OUTLOOK_CLIENT_ID` and `MARKETPLACE_OUTLOOK_CLIENT_SECRET`.
- Official permissions: https://learn.microsoft.com/graph/permissions-reference

The endpoint reuses existing Vercel variables SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SERVICE_ROLE_KEY, SECOND_ERA_OWNER_EMAIL and SECOND_ERA_TOKEN_ENCRYPTION_KEY. Never put secrets in config.js, GitHub or chat. Only the signed-in configured app owner can authorize/read the mailbox. OAuth providers may grant the integration permission to read the whole mailbox, but its code requests only Facebook-related messages and stores parsed transaction metadata, not raw email bodies or attachments. Outlook search compatibility and provider consent must be verified live.

5. Deploy the single consolidated update once all configuration is ready. In Second Era open **Accounts → Marketplace emails → Connect Gmail/Outlook**. Consent to read-only access; then open **Orders → Marketplace email inbox → Check now**. Select 1, 7, 14, or 30 days. Use the shortest range if scan limit appears (120 messages per check). The app checks every five minutes while open, when no editor is active. It does not promise app-closed polling.

## How it works
- New offers and unrecognized notification formats appear in a review queue. An offer is never treated as a sale.
- Review a confirmed sale, select the watch and confirm the explicit seller gross, expected net, sale date and order ID. The existing order, watch and ledger structures receive one atomic change; net profit is expected net less watch purchase/parts cost. A prior sale can be linked instead of recorded again.
- Confirmed/authenticated messages with an exact existing order reference may update shipment/delivery and payout notice automatically; other matches are reviewed.
- Automatic new-sale recording defaults OFF. Only enable it after validating actual message templates: a verified sender, explicit sale date, unique listed title, explicit new order ID, precise seller gross and net, and no plausible unreferenced existing sale are required. Outlook currently stays review-only because sender authentication is not evaluated there. Real email wording may not match the conservative fixture patterns; unknown events remain in the queue.
- Payout emails never raise bank cash or mark the sale paid. Found reconciliation remains authoritative. Refund/cancellation opens the existing reversal review, never automatically transfers money or reverses a sale.
- Disconnect forgets the saved mailbox credential; imported events remain. You can also revoke consent in your Google or Microsoft account. No mailbox send, delete, read-state or banking writes are implemented.
- No exact live template samples have been provided. The first scan is your acceptance test; don't enable automatic booking until the review data is accurate.

## Validation
`node tests/marketplace-mail.cjs` — parser, duplicate prevention, manual/opt-in recording, order matching, gross/net/profit, payout guard, ambiguous and unverified sender rejection.
`node tests/marketplace-mail-api.cjs` — mocked Gmail/Graph OAuth, CSRF/replay, encrypted refresh tokens, read-only fetch, duplicate sync, revision guard and disconnect.
`node --check` — new script syntax checks.
Browser test included; attempted on assembled latest app, but Chromium launcher lacks its executable in this environment. No live mailbox, provider or production database was accessed.
