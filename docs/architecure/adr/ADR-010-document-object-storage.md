# ADR-010: Object Storage for Documents and Derived Artifacts

- **Status:** Proposed
- **Date:** 2026-12-06
- **Decision owners:** Platform architecture and security
- **Related ADRs:** ADR-002, ADR-004, ADR-009, ADR-011

## Context

The platform is expected to store and process large numbers of customer documents, call recordings, transcripts, exports, and AI-generated artifacts. These binary objects should not be stored directly in PostgreSQL.

The system needs scalable storage, controlled access, lifecycle management, and tenant-aware metadata.

## Decision

Use **S3-compatible object storage** for document binaries and derived artifacts. Store metadata, ownership, lifecycle state, checksums, and object references in PostgreSQL.

Use private buckets/containers by default. Access should be mediated by the backend using short-lived signed URLs or streaming through an authorized service, according to the sensitivity and access pattern.

## Alternatives considered

### Store files in PostgreSQL
Provides transactional coupling but is not appropriate for large binary objects at the expected volume and can complicate backup/restore and database performance.

### Local/shared filesystem
Can work for a single-node deployment but creates availability, scaling, backup, and deployment coupling.

### Object storage
Separates binary storage from relational metadata and supports lifecycle and access controls.

## Consequences

### Positive
- Scales independently from relational database storage.
- Supports large uploads/downloads and lifecycle policies.
- Keeps PostgreSQL focused on metadata and transactional records.
- Enables future storage-provider flexibility behind an abstraction.

### Negative / trade-offs
- Database and object storage operations are not one atomic transaction.
- Signed URL expiry and authorization must be handled carefully.
- Object lifecycle, orphan cleanup, and retention need explicit workflows.

## Implementation guidance

- Store object keys, not public URLs, in PostgreSQL.
- Namespace object keys by environment and tenant using opaque identifiers.
- Verify tenant ownership and permissions before issuing a signed URL.
- Use checksums, file-size limits, content-type validation, and malware scanning where required.
- Treat client-provided MIME types and filenames as untrusted.
- Use encryption in transit and at rest.
- Define retention, deletion, legal hold, and backup policies.
- Use upload state machines or cleanup jobs for incomplete uploads and orphaned objects.
- Do not expose buckets publicly by default.
- Avoid embedding secrets or personal data in object keys.

## Open questions before acceptance

- Which provider will be used: AWS S3, another managed provider, or self-hosted S3-compatible storage?
- What are the retention and deletion requirements for recordings, transcripts, and evaluations?
- Is client-direct multipart upload required in the first release?
- What malware scanning and data-loss prevention controls are required?

## Validation

- Tests prove a tenant cannot access another tenant's objects.
- Expired and tampered signed URLs are rejected.
- Upload size/type restrictions and malware-scanning outcomes are enforced.
- Orphan cleanup and deletion workflows are tested.
