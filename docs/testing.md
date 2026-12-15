# Verification and acceptance testing

Tests must distinguish isolated logic, local database integration, browser interaction, and real provider integration. A mocked provider response is never evidence of a successful Cloudinary or Gemini request. Test fixtures belong only in dedicated test environments.

## Commands

From the repository root:

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
```

`npm test` runs the backend Vitest source suite; the configuration excludes compiled `dist` tests to avoid duplicate execution. `npm run test:e2e` runs the frontend Playwright suite against the production frontend build and a disposable test API/MongoDB replica set. Browser projects cover desktop and mobile viewports. Windows uses installed Microsoft Edge; other platforms use Playwright Chromium (`npx playwright install chromium`; CI uses `--with-deps`). Consult the checked-in test files for exact scope and infrastructure. Do not point destructive test setup at a production database. MongoDB memory-server launches a real disposable MongoDB process and may download its binary; it is not an Atlas integration test. Test-only staff credentials and location fixtures are created only by the isolated E2E helper.

## Acceptance matrix

The source backend suite currently defines nine domain tests and 25 API tests. Domain coverage includes schema validation, lifecycle rules, encryption/token behavior, Kannada-aware lexical matching, actual image decoding/re-encoding, and AI-output schema rejection. API tests use a real disposable MongoDB replica set for persistence, idempotency, encrypted contact separation, moderation (including stale updates), support, role restrictions, assignments, repair/confirmation, aggregates, QR directory validation, logout, and session revocation. Missing-provider tests assert truthful errors; they do not mock successful provider responses or verify live cloud integrations.

The browser suite defines five journeys in desktop and mobile projects: homepage/Kannada layout, anonymous manual submission with private tracking, QR location preselection, staff metrics/login/logout, and network-failure recovery. Photo upload, real Gemini suggestions, screen-reader operation, and native-device camera behavior still need separate live/manual verification. Consult the release results below before assuming any defined test passed.

This is the verification checklist from the product brief, not a blanket claim that every row has passed. Record automated coverage and manual outcomes in the release record.

| Area             | Required scenario                                               | Suitable evidence                                                  |
| ---------------- | --------------------------------------------------------------- | ------------------------------------------------------------------ |
| Reporting        | Anonymous report persists with and without photo                | Database integration + browser journey                             |
| Optional contact | Contact stored separately and absent from public DTO            | Integration negative assertions                                    |
| Validation       | Invalid title/category/location/contact rejected with recovery  | Schema/API tests + browser error presentation                      |
| Upload           | Real image accepted; spoofed/oversize file rejected             | Content-decoder tests + Cloudinary staging run                     |
| AI               | Consent required; invalid output/timeouts allow manual entry    | Service unit tests + browser fallback + real provider staging test |
| Similarity       | Relevant active published matches suggested; no forced merge    | Database integration + user choice flow                            |
| Idempotency      | Retry does not produce duplicate report                         | Concurrent request integration                                     |
| Tracking         | Valid token works; invalid token fails; no public token leakage | API assertions + browser link handling                             |
| Staff auth       | Unauthenticated access blocked; login/logout/expiry enforced    | Session integration                                                |
| Roles            | Maintenance sees only assigned work and cannot moderate         | API negative authorization tests                                   |
| Moderation       | Only approved text/media is published                           | Integration and protected-media retrieval tests                    |
| Assignment       | Valid staff/department assignment persists                      | Database integration                                               |
| Lifecycle        | Allowed transitions persist; invalid transitions rejected       | State-machine unit + API integration                               |
| FixProof         | Evidence submitted; reporter confirmation distinct from closure | End-to-end database workflow                                       |
| Persistence flag | Public flag creates review signal without automatic reopen      | Integration negative assertion                                     |
| Support          | Concurrent and repeated support handled consistently            | Unique-index/transaction integration                               |
| SmartSpot        | Verified QR location preselects; invalid IDs recover            | Browser + API validation                                           |
| Languages        | English/Kannada navigation, errors and recovery                 | Translation key parity + native-speaker testing                    |
| Mobile           | Bottom navigation, camera input, touch targets                  | Real device + browser viewport checks                              |
| Analytics        | Metrics change only with stored records                         | Database fixture and aggregation assertions                        |
| Privacy          | Public responses omit contact, hashes, private staff notes      | DTO allowlist tests                                                |
| Media privacy    | Unmoderated images cannot be fetched publicly                   | Real Cloudinary negative retrieval                                 |
| Network failure  | Useful retry, no false success, no contact persistence          | Browser network failure test                                       |

## Manual accessibility checks

Test semantic landmarks/headings, labels and instructions, focus visibility/order, keyboard-only controls, screen-reader announcements, contrast, 200% zoom, 320 CSS-pixel layout, reduced motion, and error recovery. Test Kannada glyph rendering and long labels. Record browser/OS/assistive technology versions. Automated audits supplement but do not replace these checks. No WCAG conformance claim should be made without a documented review.

## Implementation verification — 3 December 2026

| Check | Result | Scope and limitations |
| --- | --- | --- |
| `npm run lint` | Passed | Repository ESLint checks |
| `npm run typecheck` | Passed | Frontend and backend TypeScript checks |
| `npm test` | 34 passed | Nine domain tests and 25 API tests; real isolated MongoDB replica set, not Atlas |
| `npm run build` | Passed | Next.js 16.5 frontend production build and backend TypeScript build |
| Dependency audit during final installation | Zero vulnerabilities reported | 479 packages audited at that run; a point-in-time advisory check, not a security certification |
| Browser journeys | Zero verified | Initial attempt failed before journeys because next-intl configuration was missing. The plugin/request configuration was fixed and the application rebuilt. The rerun was not executed because tool approval was declined by the user. |
| Live Atlas / Cloudinary / Gemini | Not verified | No live-service credentials supplied; local MongoDB tests are separate evidence |
| Deployed frontend/API | Not verified | Deployment configuration is provided; no live deployment claimed |
| Mobile screenshots, native camera, screen reader, WCAG conformance | Not verified | Browser journeys did not complete and manual review has not been conducted |
| Native Kannada quality and campus usability | Not verified | Native-speaker review and real participants required |

The successful checks above are the final implementation run reported by the development session. Earlier intermediate failures were repaired where stated. The browser configuration repair has only build/type evidence; its runtime behavior remains unverified until an authorized rerun succeeds. No complete cloud-backed photo → AI → repair verification journey is claimed.

## Release record template

Commit: ____ Date: ____ Reviewer: ____ Environment: ____

| Check                  | Command / procedure                          | Result       | Evidence / limitation    |
| ---------------------- | -------------------------------------------- | ------------ | ------------------------ |
| Lint                   | `npm run lint`                               | Not recorded |                          |
| Types                  | `npm run typecheck`                          | Not recorded |                          |
| Backend suite          | `npm test`                                   | Not recorded |                          |
| Production build       | `npm run build`                              | Not recorded |                          |
| Browser suite          | `npm run test:e2e`                           | Not recorded |                          |
| Atlas persistence      | Full workflow in staging                     | Not recorded | Credentials required     |
| Cloudinary             | Upload, restricted fetch, approval, deletion | Not recorded | Credentials required     |
| Gemini                 | Consented real image and failure recovery    | Not recorded | Credentials required     |
| Native Kannada review  | Review interface and recovery text           | Not recorded | Native reviewer required |
| Campus usability study | See usability-testing.md                     | Not recorded | Participants required    |

Record actual failures and skipped checks. Do not replace “not run” with “passed” because code compiles or a mocked test succeeds.

## Enhancement verification on 15 December 2026

The starting branch passed typecheck, lint, both builds and 36 backend tests. Ten of twelve browser tests passed. Both failures came from the network-error assertion matching the Next.js route announcer as well as the form alert. The updated assertion checks the alert inside main.

A clean staged copy on Windows with Node 24.16.0, npm 11.13.0, disposable MongoDB 7.0.24 and Microsoft Edge passed npm ci, npm run typecheck, npm run lint, npm test (37 tests), npm run build and npm run test:e2e (24 tests across desktop and emulated mobile). npm reported zero known vulnerabilities in that install. Generated Playwright reports and test output are excluded from source linting.

Browser tests simulate speech events, optional photo services and search pagination. The manual reporting and private tracking journey uses the test API and database. These checks do not establish live speech accuracy, hosted session persistence, provider availability, native translation quality, physical phone compatibility or WCAG conformance. Follow the [usability protocol](usability-testing.md) and [deployment checks](deployment.md) before rollout.
