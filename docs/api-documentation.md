# CampusFix API

Base URL: `http://localhost:5000/api/v1` in local development. Use HTTPS in deployed environments. Public reporting does not require an account. Staff endpoints require a valid server session and role-specific authorization.

This reference follows `backend/src/app.ts` and `backend/src/validators/contracts.ts`. Successful behavior requires the configured database and, where applicable, media/AI services. The [Postman collection](CampusFix.postman_collection.json) contains request examples for every API route. Its values are test examples, not university data or successful-response claims. See the test record for verified coverage.

## Public endpoints

| Method | Path                         | Purpose                                                                                   |
| ------ | ---------------------------- | ----------------------------------------------------------------------------------------- |
| POST   | `/reports/analyse`           | Consented image analysis with editable structured suggestions; manual fallback on failure |
| POST   | `/reports`                   | Persist an anonymous report and return public reference/private tracking capability       |
| POST   | `/reports/similar`           | Find potential active, moderated duplicates without automatically merging                 |
| GET    | `/issues`                    | Paginated approved public issue discovery                                                 |
| GET    | `/issues/:publicId`          | Safe public issue detail                                                                  |
| POST   | `/issues/:publicId/support`  | Privacy-conscious browser support with repeated-support protection                        |
| POST   | `/issues/:publicId/persists` | Submit a review signal that a published problem persists                                  |
| POST   | `/tracking/lookup`           | Retrieve reporter-specific status using a private capability in the body                  |
| POST   | `/tracking/feedback`         | Record repair confirmation, partial resolution, or persistence feedback                   |
| GET    | `/locations`                 | Configured, verified location directory                                                   |
| GET    | `/categories`                | Supported issue categories                                                                |
| GET    | `/stats/public`              | Real aggregate public statistics                                                          |
| GET    | `/capabilities`              | `{media:boolean, ai:boolean}` configuration flags, not provider health guarantees         |
| POST   | `/media`                     | Multipart `photo`; returns upload ownership credentials                                   |
| POST   | `/tracking/photo`            | Private image bytes after validating report/token/media ownership                         |
| POST   | `/feedback`                  | General product feedback                                                                  |

Private tracking credentials must never be placed in query parameters or public issue responses. Public reference IDs do not grant reporter access. Never include private token values or optional contact information in shared Postman environments, screenshots, or logs.

## Management endpoints

| Method | Path                           | Purpose                                                      |
| ------ | ------------------------------ | ------------------------------------------------------------ |
| POST   | `/admin/auth/login`            | Authenticate staff and create a server session               |
| POST   | `/admin/auth/logout`           | Revoke the current session                                   |
| GET    | `/admin/auth/me`               | Inspect authenticated staff identity                         |
| GET    | `/admin/issues`                | Authorized issue queue; maintenance limited to assigned work |
| GET    | `/admin/issues/:id`            | Authorized private issue detail                              |
| PATCH  | `/admin/issues/:id/moderation` | Review publication and safe public content                   |
| PATCH  | `/admin/issues/:id/status`     | Apply a validated lifecycle transition                       |
| PATCH  | `/admin/issues/:id/assignment` | Assign department and authorized staff                       |
| PATCH  | `/admin/issues/:id/priority`   | Approve final priority                                       |
| POST   | `/admin/issues/:id/resolution` | Submit repair description and optional evidence              |
| GET    | `/admin/analytics`             | Real database-driven operational metrics                     |
| GET    | `/admin/feedback`              | Review reporter and public feedback signals                  |

Additional implemented management routes:

| Method      | Path                               | Access and response                                                  |
| ----------- | ---------------------------------- | -------------------------------------------------------------------- |
| GET         | `/admin/auth/csrf`                 | Pre-login; initializes cookie session and returns `{csrfToken}`      |
| GET         | `/admin/issues/:id/contact`        | Managers; audits access, returns decrypted `{contact}` or null       |
| GET         | `/admin/issues/:id/media/:mediaId` | Authorized issue access; JPEG bytes                                  |
| POST        | `/admin/issues/:id/media`          | Authorized issue access; multipart repair `photo`                    |
| GET / POST  | `/admin/departments`               | Staff list / super-admin create                                      |
| PATCH       | `/admin/departments/:id`           | Super admin; name/active changes                                     |
| GET / POST  | `/admin/locations`                 | Staff list / super-admin create                                      |
| PATCH       | `/admin/locations/:id`             | Super admin; name/active changes                                     |
| GET         | `/admin/locations/:id/qr`          | Staff; `{label,url,dataUrl}` for active location                     |
| GET / POST  | `/admin/staff`                     | Managers list / super-admin create                                   |
| PATCH       | `/admin/staff/:id`                 | Super admin; role/department/password/active, revokes prior sessions |
| PATCH       | `/admin/feedback/:id`              | Managers; `{reviewed:boolean}`                                       |
| GET / PATCH | `/admin/settings`                  | Super admin; `{retentionDays:number}` (30–3650)                      |

Maintenance role is `maintenance`; other role values are `management_admin` and `super_admin`. Maintenance access to an issue requires assignment to that staff member. Staff cannot change their own access using the staff-update route. Enforce both role and object-level authorization on the server; a hidden frontend button is not a permission boundary.

## Session and CSRF protocol

1. GET `/admin/auth/csrf` with cookie storage enabled. Save its `csrfToken`.
2. POST `/admin/auth/login` with `Origin` exactly matching `FRONTEND_URL`, `X-CSRF-Token` containing that token, and JSON `{email,password}`.
3. Save the rotated session cookie and replacement `csrfToken` from `{staff,csrfToken}`. Login invalidates the pre-login CSRF token.
4. Include the same Origin and current CSRF header on every staff POST/PATCH, including logout and multipart uploads. GET `/admin/auth/me` can retrieve the current token.

The cookie is `campusfix.sid`, HttpOnly, SameSite=Lax, Secure in production, with configurable expiry. In Postman, keep the cookie jar enabled. Do not export it. Production deployments need a same-site domain arrangement for the staff browser cookie.

## Reporting examples

Category values: `electrical`, `water`, `internet`, `classroom`, `cleanliness`, `washrooms`, `infrastructure`, `library`, `accessibility`, `other`.

POST `/reports` with `Content-Type: application/json` and `Idempotency-Key: <random base64url value, 32–128 characters>`:

```json
{
  "title": "Test facility needs attention",
  "description": "A clearly labeled test report in a dedicated test environment.",
  "category": "other",
  "locationText": "TEST ONLY — manually described location",
  "privacyAccepted": true
}
```

Use an actual configured `locationId` instead of free-text location where available. If both are supplied, the server resolves the configured hierarchy. Title length is 5–120; description 10–3000; manual location 3–200. Optional contact is `{name,email,phone}`; omit empty fields. Optional `suggestedPriority` is `low`, `normal`, `high`, or `urgent` and is not final staff priority.

A new persisted report returns HTTP 201; an existing identical idempotent replay returns 200 (concurrent retry handling may return 201). Response shape:

```json
{
  "publicId": "CF-<12 uppercase hexadecimal characters>",
  "token": "<private bearer capability>"
}
```

Reuse the same key and identical normalized body on network retries. A changed body with the same key returns 409. Keep the key private: it can retrieve the report's capability through an identical retry. Never use a fixed example idempotency key in production.

To attach a photo, first POST multipart `photo` to `/media`. A successful upload returns HTTP 201 with `{mediaId,mediaToken}`. Include both in the report JSON. The server accepts decoded JPEG/PNG/WebP, at most 10 MB and 25 million input pixels; it rejects animation and re-encodes to JPEG with metadata removed. An upload alone does not create a report.

For AI, POST multipart `photo`, `consent=true`, and `locale=en` or `kn` to `/reports/analyse`. The response is `{suggestions:{suggestedTitle,suggestedCategory,suggestedDescription,visibleObservations,suggestedPriority,suggestedDepartment,needsClarification,clarificationQuestion}}`. This endpoint processes the photo separately from report storage. Unavailable configuration/provider output returns a structured error; continue with manual reporting.

POST `/reports/similar` accepts `{title,category,description?,locationId?,locationText?}` and returns `{items:[publicIssue]}`. This never merges or discards a report.

## Discovery and tracking examples

GET `/issues?page=1&category=other&sort=support` supports `q`, `status`, and configured `location` ID filters. It returns `{items,page,total,pages}`, 12 per page. Public issue fields are `publicId,title,description,location,category,status,priority,supportCount,updatedAt,createdAt,closureType,hasPhoto`. No contact data, token hashes, or original unmoderated fields are returned.

Support and persistence requests require `X-Browser-Token`, a locally retained random 32–128-character base64url value. Support returns `{supportCount}`. Persistence accepts optional `{comment}` (up to 1000 characters) and returns HTTP 202 with a review acknowledgement; it does not reopen a report.

POST `/tracking/lookup`:

```json
{
  "publicId": "CF-<your report reference>",
  "token": "<your private tracking token>"
}
```

Response: `{issue,history}`. The private issue contains original report fields, status, department name where assigned, repair details, media IDs, and version; history contains `from,to,note,at,actor`. POST `/tracking/photo` adds `mediaId` to the same credentials and returns JPEG bytes if that image belongs to the report.

POST `/tracking/feedback` adds `result` (`fixed`, `partial`, `persists`), optional `comment` (0–1000), and optional `rating` (integer 1–5). It is accepted only in `Resolution Submitted`. `fixed` transitions to `Confirmed` with reporter-confirmed closure; partial/persistent feedback transitions to `Reopened` for review. Returns `{ok:true}`.

POST `/feedback` accepts `{comment,rating?}` with comment 10–1000 characters and returns HTTP 201 `{ok:true}`. `/stats/public` returns `{total,active,confirmed}` for approved visible reports; confirmed counts reporter-confirmed outcomes only.

## Staff mutation examples

GET `/admin/issues` returns `{items,page,total,pages}`, 20 per page, with optional `status`, `category`, and `q`. GET `/admin/issues/:id` returns `{issue,history,prioritySuggestion}`. Use the internal `issue.id`, not its public reference, in management paths.

Always GET the current issue and supply its `version` for versioned mutations. Do not blindly increment a locally cached version after other staff or priority updates.

```json
{
  "status": "Under Review",
  "note": "The report is being checked.",
  "version": 0
}
```

Status updates require a 3–1500-character note and a valid transition. `Duplicate` additionally requires `duplicateOf` referencing a different existing report. Assignment, resolution, and reporter confirmation have dedicated routes and cannot be bypassed by status PATCH. Maintenance can start Assigned → In Progress and submit repair evidence. Administrative Closed records administrative closure rather than reporter confirmation.

Assignment body: `{departmentId,staffId,version}`. The department and maintenance staff must be active and the staff member must belong to that department. Priority body: `{priority:"normal"}` using the four priority values above. Both return `{ok:true}`.

Moderation body: `{publicVisible,publicTitle,publicDescription,publicLocation,approvePhoto,reviewedForPrivacy:true,version}`. Use the issue's current integer version; stale concurrent updates are rejected. Submitted and Under Review reports cannot be published before verification. Public title/description/location are explicitly reviewed alternatives to private originals. Photo approval is manual and does not redact it automatically. Response: `{issue}`.

Resolution body: `{description,version,mediaId?,mediaToken?}`. Description length is 10–1500. Optional evidence must come from POST `/admin/issues/:id/media`, not public report upload. Work must be In Progress. The server records completion time and responsible staff. Response: `{ok:true}`.

## Directory and operational bodies

- Department POST: `{name}` (2–120); PATCH: `{name?,active?}`. Response `{item}`.
- Location POST: `{name,kind,parent?}`; kind is `area`, `building`, `floor`, `room`. Area has no parent; each other level requires an active parent of the preceding level. PATCH allows `{name?,active?}`; active children must be disabled before a parent. Response `{item}`.
- Staff POST: `{name,email,password,role,departmentId?}`. Password 14–128. PATCH: `{active?,role?,departmentId?,password?}`; changes increment session version. Response `{staff}` with no password hash.
- Feedback GET: `{items,page,total}`, 30 per page; PATCH accepts `{reviewed}` and returns `{ok:true}`.
- Settings GET/PATCH: `{retentionDays}`. This configures the dry-run retention policy, not automatic deletion.
- Analytics GET returns `total`, `byStatus`, `byCategory`, `byLocation`, `byDepartment`, `averageResolutionHours`, `satisfaction`, `satisfactionTrends`, `trends`, `recurring`, `reopenedEvents`, `reopenedIssueRate`, and `delayed`. Empty averages are null, not invented zero measurements. `reopenedEvents` counts transitions; `reopenedIssueRate` is the number of distinct reports with a Reopened transition divided by all reports, or null when there are no reports. `satisfactionTrends` contains monthly `{_id,average,count}` rating aggregates for the latest 24 months with data, ordered chronologically. Delayed means active report older than 14 days, not an approved campus SLA.

The health endpoint is outside the API namespace: GET `/health` returns `{status:"ok"}` (200) when connected to MongoDB, or `{status:"database-unavailable"}` (503).

## Error handling

Use the API's structured error code/message to present a recoverable error: `{error:{code,message,fields?}}`. Validation fields contain `{path,message}`. Typical outcomes are invalid input or rejected upload (400), unauthenticated access (401), forbidden action or CSRF failure (403), unavailable resource (404), conflicting lifecycle/idempotency operation (409), rate limiting (429), and unavailable external service (503). Do not retry validation or authorization failures indefinitely. For rate limiting, honor the server retry guidance.

## Client requirements

- Preserve the report creation idempotency key for retries of the same submission. Do not report success before persistence is acknowledged.
- Send credentials for staff-session requests and the issued CSRF token for required mutations. Keep the cookie jar enabled in API clients.
- Treat image upload completion and report persistence as separate operations. A successful upload is not a submitted report.
- Use the server's paging and filter allowlists; do not pass raw database operators.
- Retain original user-submitted Unicode content. Interface translation must not overwrite report text.
- AI suggestions are untrusted assistance. Users can correct them; staff controls publication, priorities, and closure.

## API client use

Set a local-only `baseUrl` variable to the API root. Use a dedicated test database and permitted photographs. Do not run write requests against production as a smoke test without an approved operational procedure. Session cookies, passwords, private report tokens, and encryption keys must not be exported into a shared collection.
