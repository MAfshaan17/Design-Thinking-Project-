# CampusFix

**See it. Snap it. Improve it.**

CampusFix is a campus infrastructure reporting application intended for JSS Science and Technology University, Mysuru. It supports anonymous public reporting and a separate authorized staff workflow. The institution name identifies the intended setting; this project does not claim official endorsement or invent campus locations, statistics, or research findings.

## Repository

```text
frontend/
  app/
    [locale]/             Home, report, explore/details, track and information routes
    admin/[[...path]]/     Staff login, dashboard, issues, directories and settings
    report/               SmartSpot URL redirect
    globals.css           Responsive visual system and focus/reduced-motion rules
  components/
    admin/                Staff portal
    reporting/            Photo-first report flow
    issues/               Campus Pulse and issue detail
    tracking/             Private tracking and FixProof feedback
    layout/               Bilingual header/footer and mobile navigation
    ui/                   Reusable shadcn-style button and input primitives
  lib/                    Typed API client and DTO types
  i18n/                   next-intl request configuration
  messages/               English and Kannada interface dictionaries
  tests/                  Playwright desktop/mobile journeys
  playwright.config.ts    Isolated frontend/API browser-test servers
backend/
  src/
    config/               Validated environment configuration
    models/               Mongoose collections and indexes
    services/             Media, AI, duplicates, priority and DTO allowlists
    validators/           Request schemas and lifecycle transitions
    utils/                Cryptography and structured errors
    types/                Session typing
    app.ts                Express public/admin APIs and authorization
    server.ts             Database connection and HTTP lifecycle
  scripts/                Secure provisioning, retention dry run, isolated E2E server
  tests/                  Domain and MongoDB integration tests
  vitest.config.ts        Source-test discovery, excluding compiled output
docs/                     Architecture, API/Postman, privacy, deployment and research
.github/workflows/ci.yml  Lint, types, unit/API tests, builds and browser journeys
render.yaml              Backend deployment configuration
package.json             npm workspace commands
```

The root npm workspace coordinates both applications. Production persistence uses MongoDB; image storage uses Cloudinary; optional image suggestions use Gemini. Missing services must produce clear failures or manual fallback, never simulated production success.

## Install and run

Use Node.js 22+ and npm. From this repository directory:

```sh
npm install
```

Windows PowerShell:

```powershell
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env.local
```

macOS/Linux:

```sh
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```

Fill in the copied configuration files, then run these in separate terminals:

```sh
npm run dev:api
npm run dev:web
```

Open `http://localhost:3000`. The default backend API is `http://localhost:5000/api/v1`.

For repeatable installation after the lockfile is present, use `npm ci`. Keep all `.env` files and real credentials out of Git. The complete setup, service credentials, database preparation and hosting steps are in [docs/deployment.md](docs/deployment.md).

## Configuration and provisioning

Core backend configuration requires `MONGODB_URI`, `SESSION_SECRET` and `TRACKING_SECRET` (each at least 32 characters), `CONTACT_ENCRYPTION_KEY` (64 hexadecimal characters), and `FRONTEND_URL`. Generate independent 32-byte secrets with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Keep the tracking derivation key stable across ordinary session-secret rotations so submission retries retain their original tracking capability. Follow `backend/.env.example` for all settings. `frontend/.env.example` documents the browser API URL. Only backend configuration may contain provider secrets.

Create a dedicated Atlas database and least-privilege database user. Production and tests must never share a database. Supply verified locations and departments through the authorized management interface; there is no invented university directory or known default administrator password.

The provisioning script prompts for administrator name/email and reads a temporary `PROVISION_PASSWORD` environment variable (14–128 characters). It creates a super administrator and refuses to overwrite an existing email. Set the password without entering it into shell history.

Windows PowerShell:

```powershell
$campusPassword = Read-Host 'New administrator password' -AsSecureString
$env:PROVISION_PASSWORD = [System.Net.NetworkCredential]::new('', $campusPassword).Password
try { npm run provision -w backend } finally { Remove-Item Env:PROVISION_PASSWORD; Remove-Variable campusPassword }
```

macOS/Linux (Bash):

```bash
read -rsp 'New administrator password: ' PROVISION_PASSWORD
echo
export PROVISION_PASSWORD
npm run provision -w backend
unset PROVISION_PASSWORD
```

Run provisioning only from a trusted operator terminal against the intended database. The workspace command runs in `backend/`, where dotenv reads `backend/.env`. Choose a unique strong password and retain it in an approved password manager. Clear the parent shell variable even if provisioning fails; deletion inside the child process cannot clear its parent shell.

Cloudinary credentials are needed for actual media uploads. Gemini credentials and a supported model are needed for AI suggestions; manual reporting remains the appropriate fallback when AI is not configured or fails. External credentials and university approval are deployment requirements, not included assets.

## Verification

Implemented workflows include anonymous reporting with optional contact/photo, protected media upload, consented Gemini suggestions with manual fallback, duplicate suggestions, moderated Campus Pulse, repeated-support controls, private token tracking, validated staff lifecycle/assignment, resolution evidence and reporter feedback, configurable directories and printable QR codes, role-based staff management, database-driven analytics, general feedback, and English/Kannada public navigation. Integration code requires the corresponding real service credentials; its presence is not a claim of a live provider test.

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
```

The browser suite uses installed Microsoft Edge on Windows and Playwright Chromium elsewhere. On Linux/macOS, install its browser with `npx playwright install chromium` (CI also installs system dependencies). Build the frontend before running the suite. Its helper starts a disposable MongoDB replica set and explicitly test-only staff/location fixtures; these are not production seed data or default administrator credentials.

See [docs/testing.md](docs/testing.md) for the scope of each verification layer and the acceptance matrix. A build or mocked service test does not prove a real external-service integration. Actual test results should be read alongside the final implementation handoff and test output; do not infer passing results from this command list.

Recorded on 3 December 2026: lint, TypeScript checks, both production builds, and all 34 backend tests passed (nine domain and 25 API tests using an isolated real MongoDB replica set). The final installation audit reported zero vulnerabilities across 479 packages. No browser journey was verified: the first attempt stopped on missing next-intl configuration; that was repaired and rebuilt, but approval for the browser rerun was declined. Live cloud integrations, mobile/accessibility behavior, and deployed services remain unverified. See the [full verification record](docs/testing.md#implementation-verification--3-december-2026).

## Documentation

- [Architecture](docs/architecture.md), [API reference](docs/api-documentation.md), and [Postman collection](docs/CampusFix.postman_collection.json)
- [Security and privacy](docs/security-and-privacy.md)
- [Deployment and service setup](docs/deployment.md)
- [Problem statement](docs/problem-statement.md) and [research plan](docs/user-research.md)
- [Empathy map template](docs/empathy-map.md), [provisional personas](docs/personas.md), [journey](docs/user-journey.md), and [ideation](docs/ideation.md)
- [Usability protocol](docs/usability-testing.md) and [verification matrix](docs/testing.md)

## Before real campus use

Configure and verify the real service integrations, provision authorized staff, enter approved campus data, and complete native Kannada review, accessibility testing, a privacy/security review, and real-user usability testing. Set moderation ownership, retention periods, emergency guidance, provider budgets, backups and incident procedures. The sub-30-second reporting journey is an unmeasured target. Anonymous reporting does not guarantee absolute technical anonymity.

Known limits: real Atlas/Cloudinary/Gemini credentials were not supplied; there is no claimed live cloud deployment or provider integration verification. `npm run retention -w backend` only reports eligible records and orphan media; it never deletes data or schedules cleanup. Image moderation requires human review and does not automatically redact faces or private text. Request-rate counters are process-local; review shared enforcement before scaling the API across instances. Native Kannada quality, real-device accessibility, operational response times, and user research remain to be validated by people on campus.

No license for public redistribution has been selected; see [LICENSE](LICENSE).
