# Second Era — configured automatic Supabase sync

**Your project URL and publishable key are already configured.** You have run the setup SQL and created your login, so proceed directly to step 5 to deploy.

This release keeps the desktop and mobile layouts, guided workshop wizards,
empty initial inventory, and manual Found payout/expense tracking.
It replaces the old local database and manual Push/Pull with an authenticated
private cloud workspace. No eBay or marketplace account connections.

## One-time setup

1. Create or open a project at https://supabase.com/dashboard.
2. Open SQL Editor, paste the contents of `supabase_setup.sql`, and run it.
   It creates two new owner-protected tables. It does not delete or modify
   any legacy `second_era_state` backup. Do not use the old shared-row
   policy for the new tables.
3. In Authentication > Users, create your email/password account (with
   email confirmed by the administrator, or confirm it if using signup).
   Disable public signups in your project's Auth settings if you want an
   invite-only/private application. Use the same account on every device.
4. Copy the project's URL and publishable key (legacy anon public key is
   also supported) from the project's Connect/API Keys settings.
   Edit `public/config.js` and fill in both values.
   Never put a secret/service-role key, password, or database connection
   string in this publicly served file.
5. Deploy this ZIP's extracted folder as a static project on Vercel or
   another static host. On Vercel, the included vercel.json selects
   public/ as the output directory; no npm install or build is required.
   Deploy from a Vercel plan that permits your intended use. For business
   use, do not use the personal/noncommercial Hobby plan.

The app will show the normal sign-in screen. Login once per browser/device;
the Supabase session is restored on subsequent visits unless expired or
signed out. A new account gets an empty workspace automatically. No
sync buttons, manual cloud initialization, or database keys on each
device are required when config.js is configured.

## Day-to-day workflow

- Finish a wizard, save a watch, record a payout, or set the goal normally.
  The operation is written directly to Supabase before success is shown.
- Photos travel with the watch record; they are compressed and stored
  in the authenticated workspace JSON, not in a separate Storage bucket.
- Other signed-in devices get Realtime notifications and re-fetch the
  latest workspace. A 15-second revision poll and focus/reconnect checks
  are a fallback when Realtime is unavailable.
- While an editor is open, remote updates are staged to prevent loss of
  unsaved inputs. Independent watch edits can merge; conflicting edits
  to the same record (or financial balance) require closing and reopening
  the editor on the latest version. The app does not silently overwrite.
- Draft intake inputs autosave privately to a per-device Supabase draft;
  completed records are shared across devices. Drafts are not yet shared
  across devices. Other wizards save when completed.
- Internet access is required. If a save is not confirmed, do not repeat
  the transaction until the status resolves. The app retains open wizard
  inputs in memory, but is not an offline database.

## Existing data / upgrade

Keep the previous version and export its JSON data before replacing it.
If this release opens on the same browser/origin and recognizes a prior
local workspace, it offers one-time migration when the cloud workspace is
first created. It removes the old local business copy only after the
migration succeeds. Otherwise, sign in to the new empty cloud workspace
and use Accounts > Import old backup. An existing cloud workspace cannot
be overwritten using this import. Export data remains available for
portability only. There is no local business database in this release.

If the old manual Supabase backup table exists, first recover/export its
records using the old version if needed. Its policies should be reviewed
and it should be restricted or retired after safely verifying migration.
This release does not automatically read that unprotected shared row.

## Notes

Found remains a manual ledger, not a live banking API integration. Gemini
is optional and its key is a per-browser setting; it is not synced.
Business data is kept in cloud memory and Supabase only after migration,
while authentication session/project configuration and a device identifier
are kept in browser storage. Large photo-heavy collections may eventually
benefit from normalized tables and a private Storage bucket rather than
a single JSON workspace row.

The client depends on Supabase JS v2, Tailwind and Lucide from CDNs. The
JavaScript was syntax-checked and tested against a simulated Supabase
backend, including auto-save, remote refresh, revision conflicts, drafts,
and session/workspace restoration. Live connection and deployment still
require your actual project credentials, database setup and hosting.
