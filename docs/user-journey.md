# Proposed user journey

This journey is a design proposal. Emotional states and timing have not been measured.

| Stage    | User action                                        | System responsibility                               | Recovery / trust requirement                                      |
| -------- | -------------------------------------------------- | --------------------------------------------------- | ----------------------------------------------------------------- |
| Notice   | Identify a facility issue                          | Explain scope and reporting route                   | Provide approved emergency alternatives before launch             |
| Capture  | Photograph, upload, or skip photo                  | Preview and validate image                          | Photo remains optional; explain invalid file recovery             |
| Describe | Enter or correct suggested details                 | Ask consent before AI; retain editable suggestions  | Manual reporting remains available if AI fails                    |
| Locate   | Choose configured location or describe another     | Validate location on server                         | Do not invent campus locations; permit correction of QR selection |
| Compare  | Review potential duplicate                         | Show only safe published matches                    | Allow support or a distinct report; no automatic merging          |
| Submit   | Review, optionally share contact details, submit   | Persist before acknowledging; handle retries safely | Preserve non-sensitive work on transient failures                 |
| Retain   | Copy private tracking link                         | Explain that the token grants access                | No public token exposure or sensitive browser storage             |
| Review   | Staff verifies and assigns                         | Enforce roles and status transitions                | Record who changed what and when                                  |
| Repair   | Maintenance submits work and evidence              | Distinguish completion claim from confirmation      | Moderation controls public evidence                               |
| Verify   | Reporter confirms, partially confirms, or disputes | Capture feedback for review                         | Do not automatically reopen based on a public flag                |

Measure the time from first report interaction to confirmed persistence. Also measure unsuccessful attempts, abandonment, and recovery after a lost connection. A short submission with a wrong location is not a successful outcome.
