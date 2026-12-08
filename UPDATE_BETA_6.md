# Second Era Beta 6 — Parts Workshop

This is a small coordinated update to the deployed Beta 5.5 source (Git commit e43fbcb). Do not overwrite root-level legacy duplicates. Do not replace config.js or the database. No environment variables or SQL changes are required.

## Install
Replace these files inside **public/** in the GitHub repository, in one commit:
- index.html
- beta2.js
- heritage.css
- parts.js (new file; required)

The ZIP paths already point to the public directory. The release notes and tests are optional reference files, not runtime files. Commit once, then allow Vercel to build as usual. No deployment has been performed.

## Changes
- Dedicated Parts tab after Inventory, same watch card layout and real uploaded photographs; drag/drop, multiple photos, primary photo choice, native swipe gallery and enlarged photo view.
- Individual part intake, resumable lot sorting, complete assemblies, loose components, condition and location, exact Timex movement type and caliber. Unidentified entries are never automatic replacement matches.
- Lots allocate cost from one original acquisition at cent-level accuracy; remaining unallocated cost stays visible as inventory reserve. Expected count refers to original incoming items, not individual harvested components. Group identical items by quantity; separately photograph distinct dials.
- Exact-caliber movement matching on watch details and parts cards. Open a watch and record its movement need; confirmed physical installation consumes one unit and transfers cost, clears timing approval, and opens donor recovery. No family interchangeability.
- Damaged balance permanently excludes balance and plate components. Because the precise main-plate designation varies, both structural plates are conservatively excluded. Remaining components must be physically verified. Factory-number checklists from supplied M24, M25, M31 and M32 exploded views, page x.2. Other calibers use clearly labeled inspection checklists and editable verified component names; no invented factory part numbers. Additional service-mechanical catalog coverage can be added later.
- Donor recovery retains watch/repair history and allocates original donor cost once; removed movement recovery is zero additional cost. Unused intake can be reversed; installation reversal requires unchanged record and no completed harvest. Bank-linked entries cannot be reversed here.
- Build leads list complete assemblies that need a case, and identified dials with exact-caliber movement candidates. Fit must be verified; no automatic case compatibility claims.
- Existing and new provider-tagged AI estimates display 90% of the raw valuation rounded to nearest $5, on all five tiers. Original raw valuations, comparables and manual asking prices are unchanged. Manual valuations remain unadjusted.
- Supabase remains authoritative; no separate durable local business store. Completed lot intake rows and lot reserve are cloud saved; an unfinished individual step is not saved until confirmed.
- Unchanged Gemini/SerpApi provider settings and Found read-only behavior.

## Validation performed
- Existing regression and mock integration suites, market UI unit tests, new Parts model and wizard handler tests: pass.
- JS syntax and ZIP integrity: pass.
- Full live browser/visual validation is blocked by the unavailable Chromium binary in this environment; photo upload, mobile layout, and live multi-device/cloud behavior must still be accepted after deployment. No external provider calls or production data writes were made.

## Suggested acceptance test
1. In Accounts, enter isolated test mode. Open Parts, add one serviced M32 (Automatic), cost $3, upload a photo.
2. Open/create a Timex M32 watch, record damaged balance need in watch details, verify the exact M32 match appears. M31/M33 should not appear.
3. Confirm installation only in the isolated test record. Check part stock decreases and watch cost increases by $3.
4. Confirm and recover only physically present donor components. Balance/main plate must remain excluded. Exit test mode to discard all test changes.
