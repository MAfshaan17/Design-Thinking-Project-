# CampusFix

**See it. Snap it. Improve it.**

This is project is build for Design thinking project.
CampusFix connects campus infrastructure reports with the people responsible for fixing them. Built for the JSS Science and Technology University, Mysuru context, it gives students a simple reporting experience and staff a dedicated workspace to review, assign, and resolve issues.

**Anonymous reporting · English & Kannada · Private tracking · Staff review · Repair feedback**

[Screenshots](#project-screenshots) · [Problem & solution](#problem-and-proposed-solution) · [How it works](#how-campusfix-works) · [Tech stack](#technology-used) · [Run locally](#install-and-run) · [Documentation](#documentation)

This is a campus improvement project; university approval and official deployment are not implied.

## Project screenshots

Actual screenshots of the local application. The homepage shows its real empty state before staff have published reports.

### Public homepage

![CampusFix homepage with a plain reporting guide, campus issue categories, and report tracking](docs/screenshots/home-desktop.png)

### Staff workspace — desktop sign-in

![CampusFix desktop staff sign-in with a navy introduction panel, email and password fields, and password visibility control](docs/screenshots/staff-login-desktop.png)

### Mobile experience

<table>
  <tr>
    <th>Public homepage</th>
    <th>Staff sign-in</th>
  </tr>
  <tr>
    <td valign="top"><img src="docs/screenshots/home-mobile.png" width="300" alt="CampusFix mobile homepage with issue categories, reporting and tracking actions, Campus Pulse, and workflow explanation" /></td>
    <td valign="top"><img src="docs/screenshots/staff-login-mobile.png" width="300" alt="Responsive CampusFix staff login with email, password reveal, and a link back to public reporting" /></td>
  </tr>
</table>

### Location QR code

![Location QR dialog with PNG download, print, and a link to the preselected report form](docs/screenshots/location-qr.png)

## Problem and proposed solution

An everyday campus problem—a leaking tap, a broken light, unreliable Wi-Fi, or damaged classroom equipment—needs a clear path from discovery to repair. When reports are scattered across conversations and informal messages, users can be unsure whom to contact, staff can receive duplicate complaints, and reporters may never learn whether the issue was resolved.

CampusFix proposes one shared reporting and maintenance workflow:

| Problem to address                                          | Proposed solution in CampusFix                                                                    |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Reporting takes effort or requires finding the right person | A mobile-friendly report form with optional photo and contact details; no public account required |
| Staff receive incomplete or repeated reports                | Structured categories and locations, duplicate suggestions, and human review                      |
| Responsibility and progress are unclear                     | Staff assignment, priority, validated status transitions, and a report history                    |
| Reporters cannot follow up easily                           | A private tracking token for checking progress without registering                                |
| A repair is marked complete without reporter feedback       | Resolution evidence and FixProof feedback to confirm the repair or flag a persistent problem      |
| Public visibility risks exposing sensitive information      | Moderation before publication and separate public/private data responses                          |
| Language or screen size creates friction                    | English/Kannada public navigation and responsive layouts                                          |

These are design goals and implemented mechanisms, not measured claims about campus response times. The [research plan](docs/user-research.md) describes how to validate the problem and usability with campus participants.

## How CampusFix works

1. **Notice and report.** Open the website or scan a location's SmartSpot QR code. Choose a category, describe the issue, add its location, and optionally attach a photo. Contact details are optional.
2. **Review suggestions.** With consent and a configured Gemini service, the application can suggest details from a photo. The reporter can edit suggestions or complete the report manually. Potential duplicates help avoid repeated reports.
3. **Save the tracking token.** After the API persists the report, it returns a reference and private tracking capability. The reporter uses this to follow progress.
4. **Staff verify and assign.** Authorized staff review the issue, set its priority, assign maintenance work, and decide whether it is appropriate for public Campus Pulse publication.
5. **Maintenance records progress.** Assigned staff update the workflow and submit repair evidence. The API checks permissions and allowed status transitions.
6. **Close the feedback loop.** The original reporter can confirm that the repair worked or report that the problem persists. Administrative closure and reporter confirmation remain distinct outcomes.

```mermaid
flowchart LR
    A[Notice a campus issue] --> B[Submit report]
    B --> C[Staff review]
    C --> D[Verify and assign]
    D --> E[Maintenance work]
    E --> F[Submit resolution evidence]
    F --> G{Reporter feedback}
    G -->|Fixed| H[Confirmed]
    G -->|Problem persists| I[Reopened for review]
    I --> C
```

The diagram shows the main reporting journey. Duplicate, rejected, and administratively closed reports are additional controlled branches. See the [architecture and lifecycle](docs/architecture.md) for details.

### Who uses it?

| User                     | Main actions                                                                                                               |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| Public reporter          | Submit anonymously, browse moderated reports, support an existing issue, track a personal report, and give repair feedback |
| Management administrator | Review reports, manage assignments and publication, and monitor issue analytics                                            |
| Maintenance staff        | Access assigned work, record progress, and submit resolution evidence                                                      |
| Super administrator      | Manage staff access, campus directories, settings, and administrative operations                                           |

### Feature highlights

- **Speak Your Issue** is optional on the Describe step. Choose English (India) or Kannada independently of the page language. Start the microphone, speak one sentence, then stop and check the appended text. Typing remains available. Browser providers may process audio and may lack Kannada support.
- **Snap & Report:** optional photo-based reporting with editable AI suggestions and a manual fallback.
- **Campus Pulse:** a moderated view of published issues and community support signals.
- **Private tracking:** progress access without creating a public user account.
- **FixProof:** resolution evidence and original-reporter feedback.
- **SmartSpot QR codes:** location-specific codes that open immediately in a dialog, with PNG download and a dedicated print layout. Scanning opens the report form with that location selected.
- **JSS STU directory:** 17 academic departments and 10 named campus places under the Mysuru campus, imported from university sources.
- **Admin campus map:** select a report, see its location in Google Maps, confirm an exact incident pin, and open walking directions. Unconfirmed locations are clearly labelled.
- **Staff portal:** role-based access, issue management, assignments, directories, and database-driven analytics.
- **Bilingual interface:** English and Kannada public navigation with layouts for desktop and mobile.

## Technology used

| Layer                     | Technologies                                                                 | Purpose                                                               |
| ------------------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Frontend                  | Next.js 16, React 19, TypeScript                                             | Application routes, reusable interfaces, and typed client code        |
| Styling & UI              | Tailwind CSS 4, custom CSS, Radix Slot, Lucide icons                         | Responsive visual design and interface primitives                     |
| Forms & translation       | React Hook Form, Zod, next-intl                                              | Form handling, validation, and English/Kannada messages               |
| Analytics UI              | Recharts                                                                     | Charts based on stored issue data                                     |
| Backend                   | Node.js 22+, Express 5, TypeScript                                           | REST endpoints and workflow enforcement                               |
| Database                  | MongoDB, Mongoose                                                            | Reports, users, assignments, directories, sessions, and audit records |
| Authentication & security | Argon2, express-session, connect-mongo, Helmet, CSRF protection, rate limits | Password hashing, server-side staff sessions, and request protection  |
| Media                     | Cloudinary, Multer, Sharp                                                    | Image upload, processing, and protected media delivery                |
| Optional AI               | Google Gemini                                                                | Consented image-based reporting suggestions                           |
| QR codes                  | qrcode                                                                       | Printable SmartSpot location links                                    |
| Testing & quality         | Vitest, Supertest, Playwright, ESLint, Prettier                              | Domain/API tests, browser journeys, and code checks                   |
| Delivery                  | npm workspaces, GitHub Actions; Vercel/Render/Atlas deployment guidance      | Coordinated builds, CI, and documented hosting setup                  |

### System architecture

```mermaid
flowchart TD
    P[Public reporter: English / Kannada] --> F[Next.js frontend]
    S[Authorized staff] --> F
    F -->|REST requests| A[Express API /api/v1]
    A --> D[(MongoDB)]
    A --> M[Cloudinary media]
    A --> G[Optional Gemini suggestions]
```

The backend owns authorization, validation, moderation, and lifecycle decisions. Provider secrets stay on the server. Public responses exclude private contact information and staff-only data.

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

Use a current Node.js 22 LTS patch or Node.js 24 and npm. From this repository directory:

```sh
npm ci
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

Core backend configuration requires `MONGODB_URI`, `SESSION_SECRET` and `TRACKING_SECRET` (the two secrets must each be at least 32 characters), `CONTACT_ENCRYPTION_KEY` (64 hexadecimal characters), and `FRONTEND_URL`. Generate independent 32-byte secrets with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Keep the tracking derivation key stable across ordinary session-secret rotations so submission retries retain their original tracking capability. Follow `backend/.env.example` for all settings. `frontend/.env.example` documents the browser API URL. Only backend configuration may contain provider secrets.

Create a dedicated Atlas database and least-privilege database user. Production and tests must never share a database. Import the source-verified JSS STU directory with `npm run import:campus -w backend`, or use **Sync college directory** as a super administrator. Staff can add further approved locations and departments. There is no built-in default administrator password.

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

Historical baseline, recorded on 3 December 2026: lint, TypeScript checks, both production builds, and all 34 backend tests passed (nine domain and 25 API tests using an isolated real MongoDB replica set). See the [verification record](docs/testing.md#implementation-verification--3-december-2026) for that run and its limitations.

Subsequent targeted local UI checks covered desktop/mobile staff login, password visibility, and mobile homepage overflow, producing the screenshots above. These checks do not represent a full browser-suite pass. Live cloud integrations, a deployed environment, native Kannada quality, and comprehensive accessibility remain unverified. Rerun the commands above when validating later code changes.

On 5 December 2026, the refreshed frontend build and lint passed. Targeted browser checks verified immediate QR display, a valid PNG download, a single-page printed poster, Escape/focus restoration, failed-request feedback, location preselection, and desktop/mobile layout. The screenshots above reflect the updated navy theme.

## Documentation

- [Campus directory, incident maps, and source references](docs/campus-map.md)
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
