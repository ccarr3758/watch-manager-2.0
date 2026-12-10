# Beta 6.5.13 — Marketplace mailbox connection reliability
Based on Beta 6.5.12. Replace api/marketplace-mail.js, public/marketplace-mail.js and public/index.html; cumulative incremental ZIP includes prior files.
- Fixed incomplete/malformed status responses being rendered as disconnected. Keep last confirmed connection on errors and distinguish reconnect-required from transient scan failure.
- Existing refresh tokens remain encrypted in server-only Supabase table; refresh each scan, safely persist rotated tokens; no token deletion on failed scans. No new SQL, scopes, credentials or billing.
- Actionable sanitized errors for invalid_grant, invalid client, Gmail API permission, rate limit, storage, and token decryption. Reconnect button for definitive authorization failure; pause automatic scans until corrected.
- Explicit disconnect updates UI immediately; stale status results cannot overwrite newer session.
- Existing sale/review behavior unchanged; automatic confirmed sales remains opt-in.
- Local mocked API tests (including failures and rotation), parser, movement, watch lot and sales layout passed. Browser regression added, but local Chromium binary missing. Live Google/Supabase/Vercel logs not accessed; exact production trigger unverified. No deployment performed.
- After deployment check connection and Check now. If Gmail permission denied, confirm Gmail API enabled in same Google Cloud project and read-only consent. Reconnect only if instructed.
