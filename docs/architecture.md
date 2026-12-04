# Architecture

CampusFix uses a single repository with independent frontend and backend npm workspaces. It deliberately keeps the public reporting experience separate from staff authentication and authorization.

```mermaid
flowchart LR
  U[Public browser: English / Kannada] --> F[Next.js frontend]
  A[Authorized staff browser] --> F
  F --> E[Express REST API /api/v1]
  E --> M[(MongoDB Atlas)]
  E --> C[Cloudinary authenticated media]
  E --> G[Optional Gemini analysis]
```

## Responsibilities

The frontend owns accessible presentation, bilingual interface messages, editable reporting, image preview/compression, error recovery, and staff interaction. It does not own authorization decisions or external-service secrets.

The Express API validates inputs, creates and queries reports, authenticates staff sessions, enforces roles and assigned-work access, validates lifecycle transitions, moderates publication, and returns explicit DTOs. MongoDB is the source of truth for reports and analytics. No production fallback database or fabricated issue list is appropriate.

Cloudinary stores permitted media, with unmoderated content protected. Gemini is an optional suggestion provider behind backend timeouts, schema validation, consent, and limits. AI failure must not stop manual reporting. Provider output cannot publish, reject, close, or make final safety decisions.

## Data separation

The model separates issues, optional reporter-private records, locations, departments, staff administrators, supports, status history, feedback, media, audit records, and sessions. Indexes enforce unique identifiers and support deduplication. Public IDs identify safe published records; private tracking-token hashes authorize reporter access. Private contact records are not part of public issue DTOs.

## Main contracts

The REST namespace is `/api/v1`. Public discovery returns only moderated published issues. Report creation confirms success only after persistence and returns a public reference plus private tracking capability. Tracking uses a request body rather than token-bearing URLs in API logs. Staff mutations require authentication, authorization, validated input, and CSRF protection. See [api-documentation.md](api-documentation.md) for request shapes.

## Lifecycle

The normal path is Submitted → Under Review → Verified → Assigned → In Progress → Resolution Submitted, followed by Confirmed (reporter confirmation) or Closed (administrative closure). Duplicate, Rejected, and Reopened are explicit branches subject to validation. Original-reporter partial/persistent feedback currently sends the report to Reopened for further review. A public “still exists” flag is only a review signal; it does not itself reopen work.

## Deployment boundaries

Vercel hosts the frontend, Render hosts the API, and Atlas holds the database. Hosting requires real credentials and service configuration. Use separate environment credentials and databases. The proposed architecture is not evidence that a live deployment, backup restore, load test, or provider integration has passed. See [deployment.md](deployment.md) and [testing.md](testing.md).

## Scaling and operational review

Before multiple backend instances, review whether rate-limit counters and AI budgets are shared across instances; process-local controls do not constitute a global quota. Review transaction requirements, index creation, media cleanup, session storage, proxy trust, and database connection limits. Choose capacity based on measured usage rather than invented campus traffic assumptions.
