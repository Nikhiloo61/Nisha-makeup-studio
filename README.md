# Nisha Makeover
Responsive makeup portfolio and appointment demo. The starting menu, AI-generated photographs, Chandigarh location and available hours are illustrative. Use fictional contact details during review.

## Local development
Use Node 24 and run `npm ci`, `npm run build`, then `npm start`. Open http://localhost:3000. SQLite runs in memory unless SQLITE_FILE points to a writable local file. To enable Studio login locally, configure ADMIN_SALT and ADMIN_DIGEST using the password derivation in dashboard.test.mjs. Keep login details private.

## Shared sign-in
Use #account for both roles. Clients sign in with email. The reserved username admin uses a private password. Admin sessions expire after eight hours or on sign-out. Closing the dashboard keeps the tab signed in. The old #owner link opens the shared screen.

## Workflow
1. Choose a service and a future time in India. Submit the booking and retain the private tracking code.
2. In Admin dashboard → UPI settings, import a standard receive-money QR image or type the UPI ID and account name. Check the preview in the UPI app before saving. The image is decoded locally. Only the ID and payee name are stored. Changes apply to all unpaid approvals on refresh.
3. Approve a request with an advance amount. Signed-in customers and guests with a private code see a QR generated for that amount, a copyable ID and a UPI app link. This direct transfer does not use a merchant checkout.
4. Check the credited amount in the receiving account before manually confirming. Cancellation does not refund money. Manage refunds separately. Old external links must be deactivated with their original provider.

## API and deployment
The React/Vite build and Express proxy deploy together on Render with Node 24. Build with npm ci --include=dev && npm run build and start with npm start. Health check /health. Set BOOKING_ORIGIN to the HTTPS origin of the booking Worker. For an owner-only upstream, use its server-side BOOKING_TOKEN only on an authorised service. This proxy forwards only the appointments route. Render fails closed if the origin is missing. Use the hosted Worker and Cloudflare D1 for persistent storage. The local API mirrors that handler with SQLite and an environment-supplied owner digest. The hosted Worker is released separately. Updating the Render code does not migrate D1.

## Tests
Run npm test for 23 isolated Postman assertions via Newman. To rerun separately, import the collection, supply baseUrl and an active admin session token as ownerKey locally, and use a test instance. The collection creates two cancelled bookings, checks slot conflicts, customer privacy, owner access and manual payment confirmation. No real transaction occurs.

Before commercial use replace sample content, define cancellation and privacy terms, add production monitoring, anti-spam controls and backups, and verify merchant setup.

## Dashboards
Open /#account and sign in as admin. Choose Services to add a photo, name, price and description or edit a listed service. A new quote applies to future bookings. The browser converts each upload into a compressed JPEG. The services table stores changes to the four default offerings and additional services.

Open /#account to register or sign in. Sessions expire after 24 hours and are held in the current browser tab. The customer dashboard lists only bookings submitted from the signed-in account. Guest codes remain separate. Generate a one-time private recovery code in Account settings before losing your password. Codes expire after 30 days. No emails are sent.

Run node dashboard.test.mjs for isolated service and customer tests. The SQL file is for a fresh local database. Use a new SQLite file for local testing if your previous copy predates the account migration.

## Premium studio release
Start locally on Node 24 using npm ci, npm run build and npm start. Run node premium.test.mjs, node dashboard.test.mjs and npm test against disposable data. Use VITE_STUDIO_DEMO=true npm run build for the isolated static demo only. The Vercel build has no production API proxy. Host files from dist. Keep deployment secrets and customer data outside the repository.

The appointment API retains its GET queries. An optional minutes parameter checks appointment length. POST uses an action field. Public studio settings omit coupon secrets. configure, image, business, proof and publish require admin access, as do move, dismiss, reject, balance, refund and complete. Customer functions include preferences, password, recovery and reset. A signed-in booking requires its own session to submit changes, proof or reviews. Guests must retain their random tracking codes. Customer codes and session tokens are private. Admin session tokens go in x-studio-key. Client tokens go in x-customer-session.

Review Settings before accepting appointments. Start times are comma-separated 24-hour IST values. Existing bookings use four hours until changed. Blocks apply to new dates and approvals. Package duration is per person. One add-on can be configured per service. Requests compete until one is approved. Manual payment deadlines are advisory. Verify the receiving account before confirmation. Historical confirmed amounts use existing advance records, with no fabricated payment dates. The calendar and income views use IST. This release supports one current discount campaign. Website content controls the local catalogue guide, contact links and FAQ. Use genuine matching photos with permission. The four existing images are illustrative. The dashboard lists in-app activity only.

## Migration and recovery
Never apply schema.sql to production. The managed Worker uses Drizzle migration 0003_tricky_guardian. The equivalent SQL in migrations/003.sql is for pre-upgrade SQLite copies. The change adds studio_records, booking metadata and a unique transaction reference. Back up all five prior tables, including JPEG fields. Test recovery on a separate database, then publish the Worker before the matching frontend. Roll back Render to dep-dcl78b6q1p3s73ecmr20 (efbfa29) first. Keep the new Worker for duration enforcement. If the Worker must be reverted, suspend new bookings first and republish version 6. Preserve the additional tables, columns and new data. Reconcile new records before restoring any snapshot. Never reset the live database.

## Transactional email
The Render server sends email only after successful client signup or creation of a booking request. Set OWNER_EMAIL and BREVO_API_KEY in Render. Verify the sender in Brevo before enabling email. Set BREVO_FROM_EMAIL separately if the sender differs from the owner. Never place secrets in VITE variables, source code, logs or browser storage. The Vercel practice build does not send mail.

In Admin → Notifications, send one owner test and verify the inbox. Accepted means Brevo returned a message ID, not that an inbox received the message. No automatic replay of ambiguous deliveries. Attempt summaries contain only time, category and status, with up to 30 entries kept in memory per server process. Check provider logs for persistent delivery history. If disabled, guest email collection is hidden and private tracking codes remain available on screen. Existing bookings are never replayed. Signed-in bookings use the account address. A failed provider call never reverses a successful booking. Run node notifications.test.mjs for isolated mock tests.
