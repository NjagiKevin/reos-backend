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