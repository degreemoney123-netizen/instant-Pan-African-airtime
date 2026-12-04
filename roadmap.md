# Checkout repair
- [x] Align and test order payloads against the existing orders table.
- [x] Log insert failures and display actionable checkout errors.
- [x] Verify guest and signed-in order creation; trigger deployment of the changes.
- [x] Repair signed-in Vercel checkout without private database credentials.
- [x] Verify guest checkout on Vercel and signed-in checkout in preview, including verified order ownership.
- [ ] Confirm repaired signed-in checkout on live Vercel (waits for the saved update to deploy).

# Admin analytics security
- [x] Assign the admin role to the verified degreemoney123@gmail.com account.
- [x] Enforce admin-only platform analytics and owner-only vendor data in the backend.
- [x] Replace the public demo dashboard with the protected real-data admin view.
- [x] Test admin and regular-vendor access, then deploy the completed change.

# Buyer and visitor access
- [ ] Audit public checkout, order tracking, receipts, profiles, wallet history, and vendor/admin endpoints.
- [ ] Enforce guest order creation and matching-order access without exposing other customers' records.
- [ ] Restrict wallets to vendors/admins and personal records; keep admin analytics admin-only.
- [ ] Test visitor, buyer, vendor, and admin backend access.

# Vercel deployment
- [ ] Trigger the Vercel deployment, confirm acceptance, and verify the live site serves the update.
