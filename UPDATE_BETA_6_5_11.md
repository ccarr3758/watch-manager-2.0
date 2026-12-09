# Beta 6.5.11 — Guided watch lot intake

Replaces the form-style bulk intake with the existing per-watch wizard. Lot setup is split into count, price, and optional purchase details. Each watch uses the standard identification method (dial-code decoding, photo/Gemini, manual), movement, category, condition, crystal assessment, restoration estimate and photo steps. The individual purchase price step is skipped; its exact-cent share is prefilled. Progress shows Watch X of N. Blank names can be left unidentified. Each individual review advances to the next watch, and final lot review saves all watches together once. Back navigates between individual reviews and setup, keeping entered details. Lot drafts remain in memory until saved; closing prompts before discard and leaving the page warns. The standalone intake cloud draft is not modified by the lot workflow.

From Beta 6.5.10, replace public/index.html only. Cumulative incremental package also includes Beta 6.5.9 movement and marketplace email updates, and Beta 6.5.10 bank lot matching. No new SQL or environment configuration. No production deployment.

Offline guided path regression (code/manual/photo, Electric/Dynabeat/donor, review back, cost allocation, individual profit) and existing movement, email parser and mocked API tests passed. Browser rendering and live Supabase save unverified: Chromium executable unavailable.
