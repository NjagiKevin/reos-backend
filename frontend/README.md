# Lanai

Lanai runs as one Next.js service backed by Turso. Sign up to create the first organization. For additional organizations, select **New organization** in the sidebar or open **Settings**.

## Run with Docker Compose

From this directory, provide the values in `.env.example` through the deployment environment or a protected environment file. Use a dedicated Lanai Turso database and token, a Resend API key and a verified sender. Keep secrets outside version control and the image. Email OTP defaults to disabled.

```sh
docker compose config --quiet
docker compose up -d --build
docker compose ps
```

The service listens on port 3002. Set LANAI_PORT to change the host binding. Restrict access to the HTTPS proxy and preserve the original Host and X-Forwarded-Proto. GET /api/health checks service configuration only. Verify sign-in, data access and email delivery in staging before switching traffic. Back up Turso before upgrades.

To run a released image, set LANAI_IMAGE to the full GHCR image reference pinned to the commit SHA. Authenticate to the registry for private packages, then run `docker compose pull web` and `docker compose up -d --no-build`.

Operators can review demo requests with `node scripts/demo-requests.cjs` using Turso credentials in the environment. Output contains private contact details.

## Checks and releases

Use Node 24. Run these commands from the repository root.

```sh
npm ci --prefix frontend
npm run build --prefix frontend
npm run typecheck --prefix frontend
(cd frontend && npx playwright install chromium)
node scripts/start-tenancy-qa.cjs
```

Browser tests use isolated databases and a test mailbox. Set QA_OTP=1 for the optional email code flow. Never enable LANAI_TEST_MODE on a deployed service.

GitHub Actions checks pull requests and main branch changes affecting Lanai. A lanai-v* tag or manual release from main runs checks before publishing to GHCR. Deployment is a separate step.
## Vercel and tenant email

Deploy the Next.js project with root directory `frontend` and Node 24. Keep preview deployments on separate test data and mail credentials. Set production Turso credentials, RESEND_API_KEY, EMAIL_FROM on a verified sending domain, and a random CRON_SECRET (at least 32 random bytes). Use a key with permission to read email events if you need delivery confirmation. Sent means provider acceptance. A send-only key cannot confirm delivery.

Vercel runs GET /api/cron/billing with a bearer secret daily during the 05 UTC hour. A persistent Node server runs the same job every five minutes. Use only one production scheduler. Check run logs and delivery history for failures. Each pass processes up to 100 queued messages per organization. For larger batches or same-day retries, use more frequent cron on a compatible plan. Missed rent is created on the next run. Reminders and invoice emails are date-specific and are not backfilled.

Enable **Rent billing** per property. In **Settings → Tenant emails**, select scheduled invoices and automatic receipts, set payment instructions and choose reminder days. Three days before and three days after is a suggested starting point. Zero disables that reminder. Advance reminders create rent invoices early. Check existing unpaid invoices before enabling reminders. Test with an inbox you control before enabling customer mail.

## Company access and records

The company owner invites teammates in Settings. New staff choose Join by invitation and enter their email and one-time code within seven days. For an existing account, the owner assigns access directly. The organization selector distinguishes roles when businesses share a name. Existing workspaces remain separate. Landlords receive a read-only view of the property selected by the company owner.

Only the company owner signs voucher approvals. A typed name is required and a pen or touch drawing is optional. A prior approval without an electronic signature requires owner sign-off before settlement. Already paid vouchers retain their original history.

In Payments, select an outstanding invoice and supply the book receipt number or the original photo. OCR runs locally in the browser using the English assets built by ocr-assets.cjs. Review handwritten or faint text carefully. Finance users can compare the original with saved fields in the receipt book. Only clearance posts a cheque to income and the tenant's balance. The app will refuse clearance if the payment would exceed the remaining balance.

In Lease agreements, choose a tenant, enter the landlord and approved terms, and save a version before printing. Upload the signed copy as a PDF or one image per page. Each upload is retained. Owners, admins and editors can manage those agreements. Receipt and cheque images are accessible only to the owner, admins and accountants. Keep original files within the limits shown on the upload forms.

## Shamim and lease agreements

Shamim answers read-only questions for the selected property. Financial totals use the reporting period shown in chat. Outstanding balances cover all dates. Lease expiry uses the current UTC date and a default 90-day window. Ask about a full tenant name or a unit to see the current term, rent and balance. Document status is available to owners, admins and editors. The chat resets when you change organization, property or period.

Common questions run in the browser. For unrecognized questions the authenticated Next.js route can classify the question with Ollama on the app server's loopback interface. Only the question and fixed topic instructions go to Ollama. Calculations and record lookups stay in the workspace. No cloud key is required. If the model is unavailable, busy or times out, built-in answers still work.

For local Next.js development, start Ollama and install the chosen model with `ollama pull qwen2.5-coder:7b` or `ollama pull qwen3:4b`. Set SHAMIM_MODEL to the matching model name, or off to disable model classification. The default is qwen2.5-coder:7b. Vercel uses built-in answers only. In Docker, loopback means the app container, so a model on the host is not available by default.

The lease register uses each tenant's current dates and the most recent saved agreement. A signed status indicates an uploaded copy, without verification of the signatures. Drafts remain in memory while switching tenants within the same property. Save before leaving the lease screen. Saved versions preserve the parties, dates and rent as recorded. Agreement PDF exports that version. Signed files are downloaded separately.
