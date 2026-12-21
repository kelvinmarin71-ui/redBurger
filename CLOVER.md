# Clover Hosted Checkout

Use the single-merchant North American [Hosted Checkout integration](https://docs.clover.com/dev/docs/hosted-checkout-api). The truck's cart holds all 18 menu items. The server rebuilds line items in cents from the menu and forwards the pickup note on the first line item. Customers enter their card information on Clover. They must acknowledge “No refunds after payment” or “No se hacen reembolsos después del pago” before leaving this site.

## Connect a test merchant

1. Use a Clover sandbox merchant. Enable first name, last name and email under Hosted Checkout customer information. Generate an [Ecommerce API token for Hosted Checkout](https://docs.clover.com/dev/docs/create-ecommerce-api-tokens). Keep the private key in server secrets.
2. Choose an HTTPS deployment that Clover can reach. Set the [Hosted Checkout webhook](https://docs.clover.com/dev/docs/ecomm-hosted-checkout-webhook) to the exact site origin followed by `/api/clover-webhook`. For the existing production alias the URL is `https://foodtruc-tawny.vercel.app/api/clover-webhook`. Generate and save the signing secret. Leave dashboard redirects blank so the [checkout session redirects](https://docs.clover.com/dev/docs/redirecting-customers) take effect. Keep Clover's bot protection enabled.
3. Use the [Vercel project settings](https://vercel.com/natroness-projects/foodtruc/settings/environment-variables) for the matching environment. See [.env.example](.env.example). Never use a `VITE_` prefix for secrets. Deploy again after any environment change.

| Variable | Value |
| --- | --- |
| CLOVER_ENVIRONMENT | `sandbox` by default. Use `production` only for a live merchant. |
| CLOVER_MERCHANT_ID | ID of the truck's Clover location |
| CLOVER_PRIVATE_KEY | Hosted Checkout Ecommerce private key |
| CLOVER_WEBHOOK_SECRET | Signing secret from that merchant's Hosted Checkout webhook settings |
| CLOVER_TAX_ID, CLOVER_TAX_NAME, CLOVER_TAX_PERCENT | Existing Clover tax ID, display name and percentage. Enter 7.45 for 7.45%, for example. Confirm the actual rate with the owner. Use 0 only if there is no tax. |
| SITE_ORIGIN | Exact HTTPS origin without a trailing slash. Production is configured for `https://foodtruc-tawny.vercel.app`. Set the preview domain separately for sandbox tests. |
| BLOB_READ_WRITE_TOKEN | Provided by the project's private Vercel Blob connection in Preview and Production |

The current implementation assumes one tax rate for the entire menu. [Clover requires tax information on each applicable item](https://docs.clover.com/dev/reference/createcheckout). Verify the final total on Clover against the register. If tax rates vary by dish or location, change the mapping in [server/clover.ts](server/clover.ts) before launch.

## Send paid orders to the kitchen

Set these three server variables in [Vercel](https://vercel.com/natroness-projects/foodtruc/settings/environment-variables) and redeploy. The kitchen notice appears in checkout when Clover and email are configured. Without all three email settings, Clover can still process payments independently and no kitchen ticket is created.

| Variable | Value |
| --- | --- |
| RESEND_API_KEY | A [Resend sending key](https://resend.com/api-keys) for the sending domain |
| RESEND_FROM_EMAIL | Sender address on a [verified domain](https://resend.com/domains), without a display name |
| ORDER_NOTIFICATION_EMAIL | One inbox monitored by the owner or kitchen staff |

For sandbox testing, use [Resend's test address](https://resend.com/docs/dashboard/emails/send-test-emails) `delivered@resend.dev` as the recipient. Sandbox emails are labeled “TEST / PRUEBA” and ask staff to skip preparation. Confirm the test event in Resend, then set the production recipient to the real kitchen inbox.

After a verified Clover approval, the server emails a bilingual ticket with the pickup number and name, dish names, quantities, line amounts, subtotal before tax, and notes. The same pickup number appears on the customer's confirmation. Clover handles the customer receipt. The browser cannot choose the kitchen address.

If sending fails, the payment stays confirmed. The webhook retries a transient error once and returns HTTP 503 if sending still fails. A repeated approval can retry the pending ticket with the same [Resend idempotency key](https://resend.com/docs/dashboard/emails/idempotency-keys). Check Vercel logs for the pickup number, Resend for delivery or bounce events, and Clover for paid orders if an email is missing.

## Verify before accepting live orders

- Run `npm run build` and `npm test`. Plain Vite shows the payment screen with online payment unavailable. Tests simulate the external payment service. Use an accessible Vercel deployment with the functions for the [Clover sandbox test](https://docs.clover.com/dev/docs/testing-your-hosted-checkout-integration-macoslinux).
- Check the same domain serves the site and both functions. Check that `GET /api/clover` reports availability and sandbox mode. This only checks the presence and format of settings. Confirm that Clover can POST to the callback without a Vercel login.
- Make a sandbox order with quantities and a pickup note. Verify the subtotal, taxes, customer details, receipt, and line items in the merchant dashboard. Test cancellation and successful payment. Only a signed, matching approval clears the unchanged cart. The return link alone cannot confirm a charge. If verification stalls, check the Clover dashboard and webhook delivery before retrying payment.
- Confirm staff can see paid orders and notes and know how to fulfill them. Kitchen printing and pickup scheduling are outside this integration. Confirm the refund wording and pickup process with the owner.
- For launch, use the live merchant's credentials, tax values, and webhook secret in Production and set `CLOVER_ENVIRONMENT=production`. Deploy again. Do not put live merchant credentials in Preview.

## Payment records

Clover holds the transaction details. The webhook verifies the raw request signature, timestamp, merchant, event type and status. A private blob holds an anonymous approval marker with a seven-day TTL. When kitchen mail is configured, a separate private ticket holds the pickup name, menu lines and notes with a one-day TTL. The server removes the ticket when Resend accepts it. The ticket excludes the customer's email and card details. The browser keeps a reference, dish quantities and note in session storage during checkout. The customer should use the Clover receipt as proof of payment.
