# Checkout repair
- [x] Align and test order payloads against the existing orders table.
- [x] Log insert failures and display actionable checkout errors.
- [x] Verify guest and signed-in order creation; trigger deployment of the changes.
- [x] Repair signed-in Vercel checkout without private database credentials.
- [x] Verify guest checkout on Vercel and signed-in checkout in preview, including verified order ownership.
- [ ] Confirm repaired signed-in checkout on live Vercel (waits for the saved update to deploy).