# Security and privacy

This document describes the threat model and operational obligations. It is not a claim of independent security certification, legal compliance, or absolute anonymity. Review implemented controls alongside the source and test evidence before deployment.

## Data boundaries

Public issue responses must use explicit field allowlists and include only approved issue information. A public reference is not a private tracking credential. Optional reporter contact information belongs in a separate restricted collection and must not appear in public endpoints, analytics, AI prompts, audit details, or application logs.

The private tracking token is a bearer capability. Anyone possessing it may access reporter functionality. Store only its cryptographic hash for lookup; do not put the token in query strings, access logs, referrers, or analytics. Treat copies and screenshots of a tracking link as sensitive. Losing the token may prevent recovery of an anonymous report; staff must not disclose access based only on a public reference.

Anonymous-by-default means no public account or identity is required. Network operators, hosting providers, and abuse controls may still process technical information such as IP addresses. Do not promise absolute technical anonymity. Minimize retention and do not treat browser-token support counts as verified unique people.

## Threats and controls to verify

| Threat                                                         | Required boundary                                                                        |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Unmoderated allegations or sensitive photographs become public | Explicit publication moderation and protected original media                             |
| Guessing another report or staff record                        | High-entropy tracking capabilities, hashed lookup, backend object-level authorization    |
| Staff privilege escalation                                     | Server-enforced roles and assigned-issue scope; validate assignments                     |
| Cross-site requests or stolen sessions                         | HttpOnly secure production cookies, CSRF verification, strict origins, expiry and logout |
| Password disclosure                                            | Argon2id hashes and no known default password                                            |
| NoSQL injection or stored HTML                                 | Zod request allowlists, safe query construction, React text rendering                    |
| Malicious upload or EXIF leakage                               | Decode actual image content, byte/pixel limits, safe re-encoding, metadata removal       |
| Duplicate reports or support races                             | Idempotency keys, unique indexes, transactional/atomic writes                            |
| AI prompt injection or hallucinations                          | Treat image/text as untrusted data; validate structured output; retain human decisions   |
| Cost abuse                                                     | Request limits, AI limits, size limits, timeouts, provider budgets                       |
| Overbroad staff contact access                                 | Operational need, role checks, contact encryption, audit access                          |

## Moderation and evidence

Staff must assess both text and photographs. Reject or keep private personal allegations, identifiable bystanders, private records, and content outside the reporting scope. Image approval is not automatic redaction. A maintenance repair submission is an assertion awaiting review/confirmation; it is not equivalent to a reporter-confirmed repair. Public persistence flags are review signals, not automatic reopening commands.

## Secrets and access

Only backend services receive database, session, tracking derivation, encryption, Cloudinary, and Gemini credentials. Store secrets in local ignored files or hosting secret settings. Rotate compromised secrets and invalidate affected sessions. `TRACKING_SECRET` is separate from `SESSION_SECRET`; retain it through routine session rotation so idempotent retries derive the same private token. A compromised tracking key needs a planned capability migration/recovery procedure. Encryption key rotation requires a documented migration so existing contact records remain decryptable until approved deletion. Restrict database and provider console access independently of application roles.

## Retention and deletion

The institution must approve retention periods for optional contact details, closed issues, original/approved media, audit trails, feedback, sessions, and technical abuse data. Cleanup must account for database references and Cloudinary objects; deleting one does not delete the other. Prefer a reviewed dry-run report before applying any destructive retention task. Document backups and their delayed deletion behavior. Do not silently delete active reports or audit records needed to explain decisions.

## Deployment review

Review proxy trust, origin configuration, cookies, encryption key custody, database backup access, logging redaction, service-provider processing terms, and incident procedures. Test public leakage and authorization with negative cases, not just happy paths. Native-speaker review, real-user usability studies, accessibility review, external-service tests, and a security assessment remain deployment obligations unless separately recorded as completed.
