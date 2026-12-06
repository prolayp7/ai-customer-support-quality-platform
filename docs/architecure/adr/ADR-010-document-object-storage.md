# ADR-010: Object Storage for Documents and Derived Artifacts

- **Status:** Proposed
- **Date:** 2026-12-06 (updated)
- **Related:** ADR-002, ADR-004, ADR-009, ADR-011

## Context
The platform stores documents, recordings, transcripts, exports, and AI artifacts. Binary objects should not live in PostgreSQL. Database-per-tenant does not automatically isolate object storage.

## Decision
Use S3-compatible object storage for binary objects. Store object metadata, ownership, lifecycle state, checksums, and object references in the relevant tenant database. Keep provider/account configuration in the control plane only where necessary.

Buckets/containers are private by default. Use opaque tenant namespaces; use separate buckets/accounts/keys for tenants when compliance or isolation requirements justify it. Backend authorization is mandatory before issuing short-lived signed URLs or streaming objects.

## Implementation guidance
- Store object keys, not public URLs, in tenant DBs.
- Verify tenant membership and object ownership before issuing signed URLs.
- Constrain signed URL method, object, and expiry.
- Validate file size/type/checksum; scan uploads where required.
- Encrypt in transit and at rest.
- Define retention, deletion, legal hold, and backup policies.
- Coordinate tenant deletion/export across database metadata and objects.
- Avoid personal data in object keys and do not expose buckets publicly.

## Open questions
- Storage provider/account strategy?
- Do regulated tenants need separate buckets, accounts, keys, or regions?
- Retention/deletion rules for recordings and transcripts?
- Client-direct multipart uploads in initial release?

## Validation
Test cross-tenant object access, expired/tampered URLs, upload validation, orphan cleanup, tenant export, and deletion.
