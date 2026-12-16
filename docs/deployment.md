# Deployment and operations

CampusFix is configured for a Next.js frontend on Vercel, an Express backend on Render, MongoDB Atlas, Cloudinary, and optional Gemini assistance. Creating these files does not deploy services or verify external credentials. Use separate development, test, staging, and production databases and service credentials.

## Local setup

Install Node.js 22 or later and npm. From the repository root:

```sh
npm ci
```

Windows PowerShell:

```powershell
if (-not (Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
if (-not (Test-Path frontend/.env.local)) { Copy-Item frontend/.env.example frontend/.env.local }
```

macOS/Linux:

```sh
cp -n backend/.env.example backend/.env
cp -n frontend/.env.example frontend/.env.local
```

Edit the copied files locally. Never commit them. Generate independent secrets using a cryptographically secure generator; for example, `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. `SESSION_SECRET` and `TRACKING_SECRET` each need at least 32 characters; `CONTACT_ENCRYPTION_KEY` must contain exactly 64 hexadecimal characters. Generate a different value for each. Keep `TRACKING_SECRET` stable during normal session-secret rotation: it derives the private token for idempotent report retries. A compromised tracking key requires a deliberate credential migration/recovery policy. Do not reuse production secrets in tests. See the [README provisioning instructions](../README.md#configuration-and-provisioning) for creating the first super administrator without a default password.

Run `npm run dev:api` and `npm run dev:web` in separate terminals. The frontend runs at `http://localhost:3000`; the default API base is `http://localhost:5000/api/v1`. Database configuration is required for persisted reporting and staff sessions. Optional integrations may be left unconfigured; manual reporting must remain available when AI is unavailable, while photo upload requires configured storage.

### Local reporting connection checks

Open http://localhost:3000/en/report for the full site. If Next.js starts on 3001, public reporting also works there when the API runs in development with FRONTEND_URL=http://localhost:3000. Staff sign-in requires the configured origin. Production accepts only the configured origin. Check http://localhost:5000/health and http://localhost:5000/api/v1/locations if the dropdown cannot load. Restart the API after changing configuration.

Choose a listed location and optionally add a room, floor or landmark. For an unlisted place, choose Other and enter a description. The directory can be retried without submitting the form.

## MongoDB Atlas

Create a dedicated Atlas project and cluster, then a database user restricted to the CampusFix database. Atlas account credentials and database credentials are different. Configure network access for the backend's outbound network and your approved development IP. Copy the application's connection string from Connect → Drivers, insert the database user's credentials with URI encoding where required, and specify the application database. Store it as `MONGODB_URI`. Use a replica set capable of transactions and retain the connection's TLS defaults. Do not use a production URI for automated tests. [Atlas connection guidance](https://www.mongodb.com/docs/atlas/troubleshoot-connection/)

Configure backups, restoration drills, monitoring, and least-privilege operator access before launch. Index initialization and application provisioning must complete before opening the service to users. The location and department directories start empty: authorized staff must enter verified campus data.

## Cloudinary

Create a dedicated product environment and obtain its cloud name, API key, and API secret from the Cloudinary console. Set the three `CLOUDINARY_*` backend variables. Keep credentials off the client. Configure usage alerts and access policy. The application must upload unmoderated content as authenticated assets and authorize access before returning protected media. Default public uploads do not provide this protection. [Cloudinary access controls](https://cloudinary.com/documentation/control_access_to_media)

Use permitted test photographs to verify upload, metadata removal, protected retrieval, moderation, and deletion in staging. Review images for faces, identity cards, screens, names, and other sensitive information before public approval. Redact externally or with an approved workflow; do not interpret approval as automatic redaction.

## Gemini

Create an API key in Google AI Studio for the approved project, then configure `GEMINI_API_KEY` and an available supported multimodal `GEMINI_MODEL` on the backend. Review provider data processing terms with the university before enabling it. Set provider quotas and billing alerts. AI consent must precede transmission of an image; reporter contact details must never be included. [Google AI Studio setup](https://aistudio.google.com/docs/get-started)

Verify structured output and model availability using a permitted test image. Intentionally test timeout, invalid output, and quota failure. These conditions must offer manual reporting rather than block submission. Never treat model-generated urgency or visual descriptions as verified facts.

## Render backend

Import the repository as a Node web service, or use the root `render.yaml`. Keep the repository root as the build directory so the npm workspace lockfile is available. Build with `npm ci --include=dev && npm run build -w backend` and start with `npm run start -w backend`. Supply all required backend variables through Render's environment settings; use production values for `NODE_ENV` and the exact frontend origin without a trailing slash. Render supplies `PORT`. The Blueprint sets `TRUST_PROXY=1` for the expected single reverse proxy; verify the actual proxy topology before changing it. Use `/health` for health checks: it returns 200 only while MongoDB is connected, otherwise 503. [Render deployment guidance](https://render.com/docs/troubleshooting-deploys)

Environment changes apply according to the chosen save/deploy option. Do not store secrets in the Blueprint or repository. [Render environment variables](https://render.com/docs/configure-environment-variables)

## Vercel frontend

Import the same repository and set Root Directory to `frontend`, framework Next.js. Retain access to workspace source outside the root if required by the package manager. Set the API base URL for the intended environment, then deploy. Public frontend variables are browser-visible and must never contain secrets. Set production and preview origins deliberately; do not allow arbitrary preview origins to access production staff sessions. [Vercel project settings](https://vercel.com/docs/project-configuration/project-settings), [environment variables](https://vercel.com/docs/environment-variables)

Use same-site custom domains such as `campusfix.example.edu` and `api.campusfix.example.edu`, or an approved same-origin proxy arrangement, for reliable session cookies. Unrelated `vercel.app` and `onrender.com` hosts can encounter browser third-party-cookie restrictions. Cookie, proxy, CORS, and CSRF settings must match the actual deployment; test them in the target browsers before launch.

## Release verification

Run from the repository root:

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
```

Browser tests require a Playwright-compatible browser installation and their configured test services. See the actual test configuration and [testing.md](testing.md) for what was executed. A successful build does not establish a successful external-service integration.

In staging, run the full report → moderation → assignment → repair evidence → reporter confirmation journey. Check public DTOs, protected media, session logout, rate limits, invalid transitions, concurrent support, retry idempotency, Kannada, and mobile/assistive use. Confirm database writes and real analytics changes. Make a backup before migration or release; never run destructive cleanup against production without approval.

## Operational ownership

The institution must approve the service owner, moderation policy, authorized staff, verified locations/departments, emergency guidance, privacy notice, retention periods, AI processing, and native Kannada copy. Assign responsibility for incident response, access review, dependency updates, provider spending, backup restoration, and deletion requests. No official university approval is claimed by this repository.

`npm run retention -w backend` is a dry-run inventory only. It counts eligible contact records on old terminal reports and unattached media older than 24 hours; it deletes nothing. The management retention setting does not schedule automatic deletion. Approved cleanup must cover both database records and Cloudinary objects, with an audit and backup policy.

## Voice and database upgrade checks

Use npm ci with a current Node 22 LTS patch or Node 24. Preserve existing environment files. The lockfile includes Mongoose 9, MongoDB driver 7 and connect-mongo 6. Stage against a restored backup first. Check replica-set transactions, indexes, staff session persistence across API restarts, logout and expiry before rollout. Retain the previous release and backup for rollback. The test harness uses disposable databases and a separate session store.

Use HTTPS or localhost. The frontend allows same-origin microphone access so client navigation into reporting works. Keep third-party frames blocked. Verify proxy headers, OS permissions, denial and retry on each intended browser. No speech key is needed. CampusFix receives description text and does not upload or store microphone audio itself. Review the browser provider's processing terms with campus privacy staff. Avoid recording the URL fragment, request bodies, idempotency keys or clipboard contents in monitoring. Anyone receiving a private link can act as the reporter.

For isolated tests with a preinstalled MongoDB executable, set MONGOMS_SYSTEM_BINARY to its absolute path and MONGOMS_VERSION to the matching version before npm ci and verification. Otherwise allow the test package to download its binary. Never supply a production database for tests.
