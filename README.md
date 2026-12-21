# Nisha Makeover
Responsive makeup portfolio and appointment demo. The fee menu, photographs (AI-generated), Chandigarh location and available hours are illustrative. Use fictional contact details during review.

## Local development
Use Node 24 and run `npm ci`, `npm run build`, then `npm start`. Open http://localhost:3000. SQLite runs in memory unless SQLITE_FILE points to a writable local file. To enable Studio login locally, set OWNER_HASH to the lowercase SHA-256 hex digest of a random owner key. Never commit the key.

## Workflow
1. Choose a service and a future time in India. Submit the booking and retain the private tracking code.
2. Use Studio login in the footer to review requests. Enter the advance in rupees and the matching Razorpay payment URL created in the merchant dashboard. Only one request for a slot can be approved.
3. Customers check My booking using their code. Check the amount and payment in Razorpay before manually confirming. Cancellation releases the time. Expire the link and manage refunds separately in Razorpay.
4. No automatic payment capture, reconciliation, email or WhatsApp delivery. Never use a real payment link during testing.

## API and deployment
The React/Vite build and Express proxy deploy together on Render with Node 24. Build with npm ci --include=dev && npm run build and start with npm start. Health check /health. Set BOOKING_ORIGIN to the HTTPS origin of the booking Worker. For an owner-only upstream, use its server-side BOOKING_TOKEN only on an authorised service. This proxy forwards only the appointments route. Render fails closed if the origin is missing. Use the hosted Worker and Cloudflare D1 for persistent storage. The local API mirrors that handler with SQLite and an environment-supplied owner digest. The hosted Worker is released separately. Updating the Render code does not migrate D1.

## Tests
Run npm test for 17 isolated Postman assertions via Newman. To rerun separately, import the collection, supply baseUrl and a private ownerKey locally, and use a test instance. The collection creates two cancelled bookings, checks slot conflicts, customer privacy, owner access and manual payment confirmation. No real transaction occurs.

Before commercial use replace sample content, define cancellation and privacy terms, add production monitoring, anti-spam controls and backups, and verify merchant setup.
