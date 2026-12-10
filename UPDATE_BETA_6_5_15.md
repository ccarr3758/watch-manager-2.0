# Beta 6.5.15 — Clipboard photographs and Receive Watch
Cumulative incremental update based on deployed Beta 6.5.14. Overlay the ZIP on the existing project, keeping unrelated files.

## Clipboard photographs
In Inventory → watch → Edit, or at the as-found photograph step of a new single/lot/receipt wizard, click Paste image from clipboard. Copy the actual photograph (not a link). Click the paste area and press Ctrl+V / Cmd+V, or use Read clipboard image if your browser permits it. Preview, crop if desired, then Attach as found. In the existing watch editor click Save Changes; in a wizard finish the corresponding confirmation. Images use the same cloud-backed photo field, existing photographs remain first and additional as-found photographs append up to six. No external clipboard service or new API. The eBay URL option and manual file upload remain unchanged. Actual extension-to-clipboard transfer requires live verification.

## Receive Watch
A Sourced watch's Restoration button becomes Receive watch. The existing intake questions reopen prefilled for that same record: confirm identity, movement, classification, running status, crystal, condition and photographs; enter actual receipt date. Original purchase date, source, acquisition costs, lot linkage and existing photo/history data remain intact. Confirm receipt changes stage to Bench, records receivedDate and updates the original ID. No new purchase or duplicate watch is booked. Unsaved receipt edits may be discarded; independent new-intake drafts remain untouched. Unknown values can remain unconfirmed. Previously Sourced records are not automatically received. The Restoration picker also routes Sourced records into receipt confirmation.

## Validation / deployment
Offline receiving, duplicate guard, date, cancellation, purchase/lot/history/photo preservation, lot, movement, sales, photo endpoint/client, email parser and mocked OAuth regressions passed. Browser paste-event test included but the local Chromium binary is unavailable; actual clipboard interaction and production cloud save still need a live smoke test. No production changes, schema migration or new environment settings. Deploy one overlay update.
