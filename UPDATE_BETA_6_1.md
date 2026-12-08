# Second Era Beta 6.1 — Parts Workshop and Found

This is a coordinated update for the existing Second Era GitHub/Vercel project, including the Beta 6 parts improvements. It does not replace your config, database, or existing inventory. Back up your workspace before updating.

## Install in this order

1. In the existing Supabase project, open SQL Editor and run the complete contents of beta6_1_bank.sql once. These additive changes preserve existing bank tokens and workspace records.
2. In Vercel's project environment variables, add PLAID_WEBHOOK_URL for Production. Set its value to your actual production app URL plus /api/found-webhook (HTTPS). Leave your existing Plaid, Supabase and Gemini secrets unchanged. If you skip this step, app-open bank polling works but background bank notifications will not be registered.
3. Extract the ZIP and replace/upload these runtime files in the GitHub repository, preserving directory paths, preferably together in one commit:
   - public/index.html
   - public/beta2.js
   - public/heritage.css
   - public/parts.js
   - public/bank.js (new)
   - api/integrations.js
   - api/found-webhook.js (new)
   - vercel.json
   Do not replace legacy root-level duplicates or config.js. The SQL and tests are not runtime files.
4. Wait for the usual Vercel build. Check that Production points at the new commit and hard-refresh the app.
5. Open Accounts > Found Bank and use the refresh button once to check the registered connection and register the existing Plaid Item for background notifications. There is normally no need to reconnect Found. Inspect the displayed background status and individual pocket balances.

## Parts Wizard

- Top-right Wizard now includes the parts intake paths alongside watch intake. The dedicated Parts tab and photo-first cards remain.
- Donor intake can begin from a loose movement or an eligible unsold watch. Select a source, verify movement type/caliber and donor identity, then use click-through component cards to identify what is usable or damaged. Keep an intact movement as a unit or break it down; do not inventory the same movement twice.
- Keep usable case, crystal, crown, dial, hands, etc., separately when harvesting a watch. Recovered parts retain source dial code, model reference and caliber where available.
- Balance damage permanently excludes the balance/main plate; both structural plates are conservatively excluded in that case. Other recovered components must be physically verified before saving.
- Individual train wheels: center/second, third, fourth/seconds, escape; separate pallet fork and barrel assembly, or individually selected barrel parts. Date wheel and day wheel are independent optional items, OFF by default.
- Exact caliber remains required for complete movement matching. Workshop-approved cross-caliber mechanical/automatic train wheel matches are presented as leads, not guaranteed fit. Verify component dimensions and fit; other parts do not inherit this rule.
- Original cost is allocated once to stock; the donor and repair history remain. Stock must not be duplicated or booked again as an expense.

## Found improvements

- Read-only cached bank refresh at sign-in and every five minutes while the app is open, plus manual refresh. Signed Plaid transaction notifications can update the cloud workspace even when the app is closed, after webhook registration.
- No paid on-demand balance/transaction refresh endpoints and no transfer endpoints. The bank/provider controls when a new balance or transaction becomes available, so a successful check does not guarantee an immediate change.
- Settings show each pocket and its reported balance, automatic classification from clear names, optional overrides, last checked and last observed change, and background status. Current-balance fallback is identified on individual pockets.
- Combined payout reconciliation uses exact cents and uniquely matching same-platform outstanding sale group; it leaves ambiguous deposits for review and does not double-count sales. Pending deposits are not settled until posted. The $96.35 two-watch case is included in tests using example individual amounts, not your private bank data.

## Validation

Offline suites passed: npm test; node tests/parts.cjs; node tests/market-ui-unit.cjs; node tests/bank61.cjs. These cover existing watch flow, exact M32 replacement, donor recovery, optional calendar components, cost transfer, payout ambiguity, signed webhook verification and replay/concurrency protections. No real bank or production database calls were made. Full browser/mobile rendering was not tested because Chromium was unavailable.

Suggested isolated test: harvest a diver with an unusable dial/hands and retain its intact movement, case, crystal and crown. Then harvest a damaged-balance mechanical donor; confirm discarded balance/plates, individual wheels, and calendar wheels unchecked until manually selected. Confirm the donor code remains on each recovered record. After exiting test mode, check the real Found balance and payout only when the bank has supplied the posted transaction.

No live deployment was performed.
