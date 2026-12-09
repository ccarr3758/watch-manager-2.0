Beta 6.5.7 — Timex dial-code decoder
Replace public/index.html only in the existing Beta 6.5.6 project.
Retain Beta 6.5.5 beta2.js and all other files, settings and Supabase data.
Supports four/five-digit model references and two/three-digit movements, including padded movement digits.
For ambiguous unspaced nine-digit codes, choose the matching reference/caliber/year. Known example calibers are ranked first, not treated as proof; unknown calibers remain selectable.
The identity screen remains editable. No database change.
Run node tests/dial-decoder.cjs for offline regression tests.
