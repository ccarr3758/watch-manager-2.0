# Beta 6.5.10 — Watch lot intake

Cumulative incremental update based on Beta 6.5.9. In Add a watch, select Add a lot of watches, enter count (2–100), combined purchase price, optional shipping/tax/source and date, then enter each watch's known details or leave unknowns blank. Review and save once. The total is split equally to the cent, with remainders distributed across watches. Each record shares a lot ID and keeps its own allocated purchase price, shipping and tax, so sales and capital metrics use only that watch's share. No duplicate expense or cash withdrawal is created. Existing bank expense reconciliation supports linking a complete lot by exact aggregate amount, not individual allocations. Lot wizard changes are unsaved until confirmation; leaving the wizard prompts before discarding. Existing individual intake draft remains separate.

If already on 6.5.9, replace public/index.html and public/beta2.js only. The other files retain earlier cumulative updates. No new SQL or environment changes. Previous marketplace email SQL/setup only if not applied. No production deployment performed.

Offline tests: node tests/watch-lot.cjs; node tests/electric-dynabeat.cjs; node tests/marketplace-mail.cjs; node tests/marketplace-mail-api.cjs. All passed. Browser/device validation and live Supabase save remain untested.
