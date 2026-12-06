# Tenant Database ERD

- **Database template:** `ai_qa_tenant_<tenant_number>`
- **Schema:** `app`
- **Architecture:** One dedicated PostgreSQL database per organization
- **Status:** Proposed logical ERD — validate with product workflows before migrations
- **Last updated:** 2026-12-07
- **Related:** `docs/architecture/HLD.md`, `LLD.md`, `SYSTEM-ARCHITECTURE.md`

## 1. Purpose and ownership

Every organization receives its own tenant database created from the same versioned schema template. The database contains that organization's operational and AI quality data.

Example local database: `ai_qa_tenant_01`.

**Schema:** `app`  
**Schema owner/migration role:** `ai_qa_tenant_01_migrator`  
**Runtime role:** `ai_qa_tenant_01_app`

The same logical schema is migrated into every tenant database. Do not add a `tenant_id` column to every business table solely to separate organizations: the database itself is the primary tenant isolation boundary.

User identity and tenant membership are controlled by the control-plane database. Tenant-local user/profile rows, where needed, reference the global user UUID as an external identifier; no cross-database foreign key exists.

## 2. ERD

```mermaid
erDiagram
    TENANT_USER_PROFILES ||--o{ TEAMS_MEMBERS : belongs
    TEAMS ||--o{ TEAMS_MEMBERS : has
    CUSTOMERS ||--o{ CUSTOMER_CONTACTS : has
    CUSTOMERS ||--o{ INTERACTIONS : initiates
    TENANT_USER_PROFILES ||--o{ INTERACTIONS : assigned_to
    TEAMS ||--o{ INTERACTIONS : handles
    INTERACTIONS ||--o| CALL_DETAILS : call_data
    INTERACTIONS ||--o{ RECORDINGS : has
    INTERACTIONS ||--o{ TRANSCRIPTS : transcribed_as
    TRANSCRIPTS ||--o{ TRANSCRIPT_SEGMENTS : contains
    INTERACTIONS ||--o{ DOCUMENTS : related_to
    DOCUMENTS ||--o{ DOCUMENT_VERSIONS : versions
    KNOWLEDGE_BASES ||--o{ KNOWLEDGE_BASE_SOURCES : contains
    DOCUMENT_VERSIONS ||--o{ KNOWLEDGE_BASE_SOURCES : indexed_from
    DOCUMENT_VERSIONS ||--o{ DOCUMENT_CHUNKS : split_into
    EVALUATION_RUBRICS ||--o{ RUBRIC_VERSIONS : versions
    RUBRIC_VERSIONS ||--o{ RUBRIC_CATEGORIES : contains
    RUBRIC_CATEGORIES ||--o{ RUBRIC_QUESTIONS : contains
    INTERACTIONS ||--o{ EVALUATION_RUNS : evaluated_by
    RUBRIC_VERSIONS ||--o{ EVALUATION_RUNS : applies
    AI_MODEL_CONFIGS ||--o{ EVALUATION_RUNS : uses
    AI_PROMPT_VERSIONS ||--o{ EVALUATION_RUNS : uses
    EVALUATION_RUNS ||--o{ EVALUATION_SCORES : produces
    RUBRIC_QUESTIONS ||--o{ EVALUATION_SCORES : scored_for
    EVALUATION_SCORES ||--o{ EVALUATION_EVIDENCE : supported_by
    TRANSCRIPT_SEGMENTS ||--o{ EVALUATION_EVIDENCE : cited_by
    INTEGRATIONS ||--o{ INTEGRATION_SYNC_RUNS : executes
    TENANT_USER_PROFILES ||--o{ AUDIT_EVENTS : performs
    TENANT_USER_PROFILES ||--o{ NOTIFICATIONS : receives
    PROCESSING_JOBS ||--o{ PROCESSING_JOB_ATTEMPTS : attempts

    TENANT_USER_PROFILES {
        uuid id PK
        uuid platform_user_id UK
        string display_name
        string email_snapshot
        string status
        timestamptz created_at
        timestamptz updated_at
    }

    TEAMS {
        uuid id PK
        string name
        string code UK
        uuid parent_team_id FK
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }

    TEAMS_MEMBERS {
        uuid team_id PK, FK
        uuid user_profile_id PK, FK
        string team_role
        timestamptz joined_at
    }

    CUSTOMERS {
        uuid id PK
        string external_reference
        string customer_number
        string display_name
        string email
        string phone
        string status
        jsonb attributes
        timestamptz created_at
        timestamptz updated_at
    }

    CUSTOMER_CONTACTS {
        uuid id PK
        uuid customer_id FK
        string contact_type
        string value
        boolean is_primary
        boolean is_verified
        timestamptz created_at
    }

    INTERACTIONS {
        uuid id PK
        uuid customer_id FK
        uuid assigned_user_id FK
        uuid team_id FK
        string channel
        string direction
        string external_reference
        string subject
        string status
        timestamptz started_at
        timestamptz ended_at
        timestamptz created_at
    }

    CALL_DETAILS {
        uuid interaction_id PK, FK
        string provider_call_id
        string call_type
        int duration_seconds
        string disposition
        jsonb provider_metadata
    }

    RECORDINGS {
        uuid id PK
        uuid interaction_id FK
        string object_key
        string storage_provider
        string mime_type
        bigint size_bytes
        int duration_seconds
        string checksum
        string status
        timestamptz created_at
    }

    TRANSCRIPTS {
        uuid id PK
        uuid interaction_id FK
        uuid recording_id FK
        string language_code
        string status
        string provider
        string version
        timestamptz created_at
        timestamptz completed_at
    }

    TRANSCRIPT_SEGMENTS {
        uuid id PK
        uuid transcript_id FK
        int sequence_number
        string speaker_label
        text content
        numeric start_seconds
        numeric end_seconds
        numeric confidence
    }

    DOCUMENTS {
        uuid id PK
        uuid interaction_id FK
        string title
        string document_type
        string status
        uuid uploaded_by_user_id
        timestamptz created_at
        timestamptz updated_at
    }

    DOCUMENT_VERSIONS {
        uuid id PK
        uuid document_id FK
        int version_number
        string object_key
        string mime_type
        bigint size_bytes
        string checksum
        string extraction_status
        timestamptz created_at
    }

    KNOWLEDGE_BASES {
        uuid id PK
        string name
        string description
        string status
        uuid created_by_user_id
        timestamptz created_at
        timestamptz updated_at
    }

    KNOWLEDGE_BASE_SOURCES {
        uuid id PK
        uuid knowledge_base_id FK
        uuid document_version_id FK
        string indexing_status
        timestamptz added_at
    }

    DOCUMENT_CHUNKS {
        uuid id PK
        uuid document_version_id FK
        uuid knowledge_base_id FK
        int chunk_index
        text content
        vector embedding
        jsonb metadata
        int token_count
        timestamptz created_at
    }

    EVALUATION_RUBRICS {
        uuid id PK
        string name
        string description
        string status
        uuid created_by_user_id
        timestamptz created_at
        timestamptz updated_at
    }

    RUBRIC_VERSIONS {
        uuid id PK
        uuid rubric_id FK
        int version_number
        string status
        numeric max_score
        jsonb scoring_configuration
        timestamptz published_at
        timestamptz created_at
    }

    RUBRIC_CATEGORIES {
        uuid id PK
        uuid rubric_version_id FK
        string name
        string description
        numeric weight
        int display_order
    }

    RUBRIC_QUESTIONS {
        uuid id PK
        uuid rubric_category_id FK
        string code
        text question_text
        string answer_type
        numeric max_score
        boolean is_required
        int display_order
        jsonb evaluation_criteria
    }

    AI_MODEL_CONFIGS {
        uuid id PK
        string provider
        string model_name
        string purpose
        jsonb parameters
        boolean is_active
        timestamptz created_at
    }

    AI_PROMPT_VERSIONS {
        uuid id PK
        string prompt_key
        int version_number
        text system_prompt
        text user_prompt_template
        string status
        timestamptz created_at
    }

    EVALUATION_RUNS {
        uuid id PK
        uuid interaction_id FK
        uuid rubric_version_id FK
        uuid model_config_id FK
        uuid prompt_version_id FK
        string evaluation_type
        string status
        numeric total_score
        numeric max_score
        numeric confidence
        string provider_response_reference
        timestamptz started_at
        timestamptz completed_at
        timestamptz created_at
    }

    EVALUATION_SCORES {
        uuid id PK
        uuid evaluation_run_id FK
        uuid rubric_question_id FK
        numeric score
        numeric max_score
        string outcome
        text rationale
        timestamptz created_at
    }

    EVALUATION_EVIDENCE {
        uuid id PK
        uuid evaluation_score_id FK
        uuid transcript_segment_id FK
        text evidence_text
        numeric relevance
        jsonb metadata
    }

    INTEGRATIONS {
        uuid id PK
        string provider
        string name
        string status
        string credential_secret_reference
        jsonb configuration
        timestamptz created_at
        timestamptz updated_at
    }

    INTEGRATION_SYNC_RUNS {
        uuid id PK
        uuid integration_id FK
        string operation
        string status
        int records_processed
        int records_failed
        timestamptz started_at
        timestamptz completed_at
        text error_summary
    }

    PROCESSING_JOBS {
        uuid id PK
        string job_type
        string resource_type
        uuid resource_id
        string status
        string idempotency_key UK
        string correlation_id
        int attempt_count
        jsonb input_metadata
        jsonb result_metadata
        timestamptz created_at
        timestamptz completed_at
    }

    PROCESSING_JOB_ATTEMPTS {
        uuid id PK
        uuid processing_job_id FK
        int attempt_number
        string status
        timestamptz started_at
        timestamptz completed_at
        text error_message
    }

    NOTIFICATIONS {
        uuid id PK
        uuid recipient_user_id FK
        string notification_type
        string title
        text body
        jsonb payload
        timestamptz read_at
        timestamptz created_at
    }

    AUDIT_EVENTS {
        uuid id PK
        uuid actor_user_id FK
        string action
        string resource_type
        string resource_id
        string outcome
        string correlation_id
        jsonb metadata
        timestamptz created_at
    }

    ORGANIZATION_SETTINGS {
        uuid id PK
        string organization_name
        string timezone
        string locale
        jsonb settings
        timestamptz updated_at
    }
```

## 3. Domain descriptions

### 3.1 Tenant-local user profiles and teams

`tenant_user_profiles.platform_user_id` is the stable UUID from the control plane. It is not a foreign key because it resides in another database. Enforce uniqueness locally.

The control plane remains authoritative for whether a user is a member of the tenant. The tenant database stores operational profile information and team assignment. Before processing a request, NestJS must validate current membership in the control plane.

Teams and team membership support assignment, reporting, and optional intra-tenant visibility policies. If team-level RBAC is required, add explicit tenant-local roles, permissions, and role assignments after the permission model is finalized.

### 3.2 CRM and customer contacts

- `customers` is the customer/account record for the tenant.
- `customer_contacts` stores one or more contact methods and can support multiple emails/phone numbers.
- Normalize contact data for matching and deduplication.
- Do not assume email or phone is globally unique; uniqueness rules are tenant-specific business decisions.
- `attributes` is for bounded, non-core custom fields. Frequently filtered attributes should become typed columns or indexed projections.

### 3.3 Interactions, calls, recordings, and transcripts

`interactions` is the common parent for support activity across channels (voice, chat, email, and future channels).

- `call_details` is a one-to-zero-or-one extension for voice-specific provider metadata.
- `recordings` allows zero or more media objects per interaction.
- `transcripts` stores transcript processing/version metadata and can reference an interaction and optionally a source recording.
- `transcript_segments` stores ordered speaker/time-aligned text segments.

Do not store audio binaries in PostgreSQL. Store private object keys and metadata only.

### 3.4 Documents and knowledge bases

- `documents` is a logical document record.
- `document_versions` is immutable/versioned file metadata with object-storage keys.
- `knowledge_bases` groups sources for retrieval.
- `knowledge_base_sources` is the many-to-many association between knowledge bases and document versions.
- `document_chunks` stores chunk text, metadata, and optional pgvector embeddings.

If chunks are reused by multiple knowledge bases, avoid duplicating embeddings unnecessarily: model chunks at document-version level and use a separate knowledge-base/chunk association table. The ERD's direct `knowledge_base_id` on `document_chunks` is the simpler initial model; choose one model before migration.

The `vector` column requires the pgvector extension and a chosen embedding dimension/model strategy. Do not hard-code a dimension until the embedding model and migration strategy are selected.

### 3.5 Quality rubrics and evaluations

Rubrics are versioned so a completed evaluation remains reproducible even after a rubric changes.

- `evaluation_rubrics` is the logical rubric.
- `rubric_versions` is an immutable published definition.
- `rubric_categories` groups questions in one version.
- `rubric_questions` defines individual scoring criteria.
- `evaluation_runs` captures one human or AI evaluation of an interaction against a specific rubric version.
- `evaluation_scores` stores per-question results.
- `evaluation_evidence` links a score to transcript segments or other evidence.

Published rubric versions should be immutable. To change a rubric, create a new version. Consider storing a snapshot of the exact scoring configuration/model/prompt used for auditability.

### 3.6 AI model and prompt configuration

- `ai_model_configs` stores tenant-approved model configuration metadata, not provider API keys.
- `ai_prompt_versions` stores versioned prompt templates or references.
- `evaluation_runs` records the model and prompt versions used.

Provider credentials belong in a secret manager. Prompt version rows should be immutable after publication. Consider separating global platform prompt templates from tenant overrides if product requirements call for both.

### 3.7 Integrations

- `integrations` stores tenant integration metadata and a secret reference.
- `integration_sync_runs` records synchronization attempts and outcomes.
- Never store OAuth refresh tokens, API keys, or passwords in plaintext JSON configuration.

### 3.8 Jobs, notifications, and audit

- `processing_jobs` stores durable tenant-visible processing state and idempotency information.
- `processing_job_attempts` records retries.
- The queue/broker is responsible for delivery; the database is the durable business/job state.
- `notifications` stores in-app notifications. Delivery channels may require separate delivery-attempt tables.
- `audit_events` stores tenant-level security/business audit events. Platform administration events remain in the control plane.

## 4. Key cardinality and business rules

1. A customer can have many contacts and many interactions.
2. An interaction may have call details, multiple recordings, multiple transcript versions, and related documents.
3. A transcript has ordered segments; enforce unique `(transcript_id, sequence_number)`.
4. A document has one or more immutable versions; enforce unique `(document_id, version_number)`.
5. A knowledge base has many document-version sources; enforce unique `(knowledge_base_id, document_version_id)`.
6. A rubric has many versions; enforce unique `(rubric_id, version_number)`.
7. A rubric version has categories and questions; display order must be deterministic.
8. An evaluation run references exactly one interaction and one published rubric version.
9. An evaluation run has one score per rubric question; enforce unique `(evaluation_run_id, rubric_question_id)`.
10. Evidence may cite one or more transcript segments for a score.
11. Integration sync runs belong to one integration.
12. Processing job attempts have unique `(processing_job_id, attempt_number)`.

## 5. Recommended indexes and constraints

- Add indexes to all foreign-key columns used in joins.
- `customers`: indexes for normalized email/phone where lookup patterns require them; external references unique only when provider/business semantics guarantee it.
- `interactions`: indexes on `(started_at)`, `(customer_id, started_at)`, `(assigned_user_id, started_at)`, `(team_id, started_at)`, and `(status, created_at)` as supported by actual queries.
- `transcript_segments`: unique `(transcript_id, sequence_number)`; consider full-text search indexes for transcript text.
- `document_versions`: unique `(document_id, version_number)` and checksum lookup where useful.
- `knowledge_base_sources`: unique `(knowledge_base_id, document_version_id)`.
- `document_chunks`: unique `(document_version_id, chunk_index)` for the simple shared-chunk model; use a vector index selected for pgvector/version/distance operator and workload.
- `rubric_versions`: unique `(rubric_id, version_number)`.
- `rubric_questions`: unique `(rubric_category_id, code)`.
- `evaluation_runs`: indexes `(interaction_id, created_at)`, `(status, created_at)`, and `(rubric_version_id, created_at)`.
- `evaluation_scores`: unique `(evaluation_run_id, rubric_question_id)`.
- `processing_jobs`: unique idempotency scope and indexes on `(status, created_at)` and `(resource_type, resource_id)`.
- Time-series/high-volume tables (segments, audit, job attempts) may need retention or partitioning later, based on measured volume.

Use `timestamptz` for event timestamps. Use `numeric` for scores/weights where decimal precision matters. Use `jsonb` only for genuinely flexible metadata, not as a replacement for relational columns used in filtering, joins, constraints, and reporting.

## 6. Data ownership between NestJS and FastAPI

Recommended first-release ownership:

| Data | Authoritative writer |
|---|---|
| Customers, contacts, teams, interactions | NestJS |
| Document metadata and lifecycle | NestJS |
| Binary extraction/transcription artifacts | FastAPI writes artifact/object output through approved service contract; NestJS records authoritative business state |
| Transcript/evaluation business records | Define one writer before implementation; recommended NestJS persistence API initially |
| AI execution traces and provider telemetry | FastAPI / Langfuse / telemetry pipeline |
| Tenant provisioning and placement | NestJS control-plane modules |
| Tenant membership | Control plane |

Do not let NestJS and FastAPI independently write the same rows. If FastAPI receives direct tenant database access later, give it a separate service-specific role and grant only the AI-owned tables it must write.

## 7. Cross-database references

There are no foreign keys from tenant databases to `platform_users` or `tenants` in the control-plane database.

- `tenant_user_profiles.platform_user_id` is a UUID reference to the control-plane identity.
- Job/event envelopes carry `tenant_id` for routing and observability, but tenant business tables do not require a redundant tenant ID for isolation.
- A tenant database is selected only after server-side membership validation.

## 8. Important design decisions to settle before migration

1. **User profile model:** Decide whether every tenant member gets a local `tenant_user_profiles` row or profiles are fetched from the control plane.
2. **Teams and permissions:** Decide whether team hierarchy and team-level access control are required in the first release.
3. **Interaction domain:** Confirm channel taxonomy, direction, assignment, external IDs, and status transitions.
4. **Recording/transcript cardinality:** Confirm multiple recordings/transcript versions per interaction and retention requirements.
5. **Knowledge chunk reuse:** Choose shared document-version chunks versus per-knowledge-base chunks.
6. **Embedding model:** Select provider/model, dimensions, distance metric, and re-embedding strategy before creating vector indexes.
7. **Evaluation workflow:** Confirm manual, AI, and hybrid evaluation, reviewer adjudication, calibration, and score aggregation.
8. **Rubric versioning:** Confirm immutable published versions and draft/publish workflow.
9. **AI configuration scope:** Decide global defaults, tenant overrides, and secret references.
10. **Integration model:** Confirm webhook/event logs, credential rotation, sync cursors, and retry history.
11. **Jobs:** Decide which job states are stored in tenant DB versus a shared operational queue database.
12. **Retention/compliance:** Define transcript, recording, document, audit, and deletion policies.

## 9. Implementation status

This is a proposed logical ERD, not an executed schema. It must be reviewed against concrete product workflows and then translated into the tenant Prisma schema/migrations. If FastAPI owns separate tables, its SQLAlchemy models and migrations must follow the agreed table ownership boundary.
