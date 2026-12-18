# Chatly owner dashboard

The dashboard uses Express and the existing MongoDB database. No additional paid API or subscription is required. Keep it disabled until the owner has provisioned both factors.

## Owner setup

For mobile access, run `node server/owner-setup.cjs verified-email` from the repository root on the owner laptop. Substitute the verified account email. Open the printed loopback link privately within one hour. Save the password, scan the QR and verify the code locally. Copy the displayed settings into Render Environment. Restart the updated app and open Settings > Admin dashboard. The server checks the verified email on every request. Closing the panel removes the in-memory token. The optional standalone web console has a separate login and is disabled unless ADMIN_WEB_ENABLED=true.

### Optional web-only configuration

1. From the server folder, run `node src/services/adminAuth.js` locally in a private terminal. This prints a new random password, a password hash and a TOTP secret. Save the password privately. Never send the output in chat, commit it, or run this command in build logs.
2. Add the ADMIN_TOTP value manually as a time-based key in an authenticator app (SHA-1, 6 digits, 30 seconds). Keep a secure offline backup.
3. In Render, set ADMIN_WEB_ENABLED=true, ADMIN_HASH and ADMIN_TOTP as secret environment values and ADMIN_ENABLED to true. Do not put any of these in Expo. Keep HTTPS enabled. For local testing use a separate database, server/.env and loopback HTTP.
4. Deploy the backend including the admin directory. Open /admin/ on the API domain. Use the generated owner password and a fresh code. Only one admin session is active, for up to one hour. A restart signs the owner out. Rotating both settings and restarting recovers access.
5. Publish the updated mobile client separately to enable long press > Report message. Older clients retain account reports. Verify an ordinary sign-in, direct and group chat and a report on test accounts before rollout.

## Interpretation and privacy

- Overview polls once a minute while visible. UTC days count retained non-bot accounts and unique senders, including group senders. Messages exclude system events and include bot replies. Call attempts include missed calls. Full counts and the 30-day aggregate cost database resources, so check database metrics on larger datasets.
- The alerts screen shows the latest 100 signals. Rules use single-process one-minute windows for repeated text, high volume and new account outreach. Link checks flag selected URL patterns. These are clues, not proof. They do not detect all scams. Restarts reset counters. Refresh the list manually.
- Account views include contact details and recent message types and call times. A report stores a copy of the selected text or caption and identifiers. Subsequent chat deletion does not erase report evidence. Files and view-once content are excluded. Document this in the user privacy notice and set a report retention process before launch. Marking a report reviewed keeps it on file.
- Audit and alert events expire after approximately 90 days. Protect database and hosting access. Restrictions survive dashboard deactivation. Restore access first if appropriate. Bans block authenticated requests and socket access. Previously issued tokens may work again after restoration. The dashboard does not recall previously delivered data.
- Set ADMIN_ENABLED=false and restart to disable the dashboard and new message reports. Code rollback point is fc17ea9. Reverting the enforcement code also stops enforcing account restrictions.
