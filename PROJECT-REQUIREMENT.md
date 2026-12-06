Hi ,

Thank you for applying for the AI-Native Full-Stack Software Engineer role at Rockfort IT Infosoft. You are on our shortlist for Round 1, a practical assignment. Candidates shortlisted from Round 1 will be invited to Round 2, a technical interview.

DEADLINE: Submit by Monday, 7 December 2026, by 6:00 PM IST.

Build the project below. We want to see your thinking skills, logical understanding, engineering decisions and ability to build reliable AI-powered applications, not just a list of features. The better and more creative your solution, the better your chances of reaching the interview round.

Backend: Node.js, Python/FastAPI, PHP/Laravel or Go.

Frontend: React.js or Next.js with TypeScript.

Database: PostgreSQL or MySQL.

Vector database: pgvector, Qdrant or equivalent.

AI: OpenAI, Anthropic, Gemini or any suitable local LLM.

AI orchestration: LangGraph, LangChain, custom orchestration or equivalent.

AI tools are allowed, but you must understand how your code and its logic work. In Round 2, we will ask you to explain it.

Use fake data only. Do not copy code, designs, logos or text from any real product.

PROJECT: AI CUSTOMER SUPPORT QUALITY & COMPLIANCE PLATFORM

Businesses handle thousands of customer support conversations through phone calls, emails and live chat. Manually reviewing every conversation for response accuracy, service quality, policy compliance and customer satisfaction is expensive and time-consuming.

Build a multi-tenant AI-powered quality assurance platform that automatically analyzes customer support conversations, verifies responses against company policies, generates explainable quality evaluations and enables supervisors to review AI decisions and monitor AI reliability.

Must have:

Authentication and Authorization: Implement five roles: Super Admin, Organization Admin, Quality Manager, Reviewer and Support Agent. Enforce permissions at the API level and ensure complete data isolation between organizations.

Dashboard: Display total conversations, evaluated conversations, pending reviews, average quality score, potential policy violations, human-reviewed evaluations, AI accuracy metrics, token consumption, estimated AI costs and average evaluation latency.

Conversation Management: Allow uploading or importing simulated customer support conversations in JSON, CSV and TXT formats. Support phone call transcripts, emails and chat conversations. Preserve speaker identity, timestamps, conversation channels and assigned support agents.

Knowledge Base and RAG: Allow organizations to upload internal support policies, FAQs, product documentation and refund guidelines. Extract content, generate embeddings and support semantic retrieval for evidence-based conversation evaluations.

Configurable Evaluation Criteria: Allow administrators to define evaluation criteria, descriptions, scoring weights, pass/fail thresholds and mandatory compliance checks. Example criteria include response accuracy, policy compliance, communication quality, problem resolution and knowledge grounding.

AI Evaluation Engine: Automatically evaluate conversations against configured criteria using structured AI outputs. Return individual criterion scores, explanations, relevant conversation excerpts, supporting document citations and an overall quality score. Calculate weighted scores using deterministic application logic.

Fact Verification and Compliance: Verify claims made by support agents against authorized company documentation. Distinguish verified information, unsupported claims, contradictory information and potential policy violations. The system must clearly indicate when available evidence is insufficient.

Human Review Workflow: Allow quality managers and reviewers to inspect AI evaluations, correct individual scores, add feedback and approve or reject AI-generated findings. Preserve original AI results alongside human-reviewed results.

Prompt Management and Versioning: Allow administrators to create, edit, test and publish evaluation prompts. Preserve prompt versions, evaluation criteria versions and AI model identifiers for historical evaluations.

Model Comparison Playground: Allow reviewers to evaluate the same conversation using different models or prompt versions. Compare structured results, quality scores, processing latency, token consumption and estimated costs side by side. Support a minimum of two evaluation configurations.

Evaluation Dataset Management: Allow reviewers to create reference datasets containing conversations, expected scores, expected compliance findings and supporting evidence. These datasets must remain separate from ordinary production evaluations.

AI Regression Testing: Run reference datasets against different prompt or model configurations. Calculate meaningful evaluation metrics, such as classification accuracy, precision, recall, score deviation and agreement with human-reviewed results. Prevent automatic promotion of configurations that fail configured quality thresholds.

Asynchronous Processing: Process conversation evaluations through background workers. Support batch evaluation, retries, cancellation, failed-job recovery and duplicate processing prevention.

AI Observability: Record evaluation execution identifiers, AI provider, model, prompt version, latency, token consumption, estimated costs, error details and processing stages. Provide an interface to inspect individual evaluation executions.

Analytics and Reporting: Provide reports for quality trends, recurring complaints, common compliance issues, human review disagreement, AI evaluation costs and model performance. Support filtering by date, conversation channel, evaluation criteria and model configuration.

AI Reliability and Security: Implement timeout handling, rate-limit handling, retry policies, structured output validation and graceful failure responses. Protect against prompt injection inside conversation transcripts, unauthorized document retrieval and cross-organization data leakage.

AI Evaluation: Create at least 20 reference test scenarios covering accurate evaluations, incorrect support information, policy violations, missing evidence, prompt injection, structured output failures and scoring consistency. Document expected results, actual results, evaluation metrics, response latency and estimated costs.

Seeder: At least 3 organizations, 20 users, 20 knowledge base documents, 100 customer support conversations, 5 evaluation criteria configurations, 3 prompt versions and 30 completed evaluations.

Automated Tests: Cover organization isolation, role permissions, deterministic score calculation, prompt versioning, evaluation criteria versioning, human review, background processing, AI response validation and regression testing.

Important engineering scenario: An organization introduces a new AI model that reduces evaluation costs but incorrectly classifies several conversations as policy-compliant.

The platform must detect this quality regression using reference datasets, compare the new model against the existing configuration and prevent automatic promotion when required evaluation thresholds are not met.

Demonstrate this scenario in your evaluation results or screen recording.

Bonus: Langfuse or OpenTelemetry integration, MCP integration, configurable evaluation pipelines, multi-model consensus, automatic evaluation sampling, hybrid search, model fallback, scheduled regression testing, AI quality alerts and CI/CD.

WHAT TO SUBMIT (reply to this message)

One public GitHub repository with meaningful commits made as you worked, not one final upload.

README with setup in under 10 commands, test logins, architecture overview and a short "Decisions" section explaining what you chose, what you skipped and why.

.env.example only; no real API keys, passwords or credentials committed.

Docker configuration for local development.

Seeders that create all demo data, including synthetic customer support conversations and policy documents.

Architecture diagram showing conversation ingestion, retrieval, AI evaluation, human review and regression testing.

AI evaluation datasets, documented results, model comparison results and automated tests.

A 5–10 minute screen recording demonstrating the application, AI evaluation pipeline, source verification, model comparison, regression testing, architecture and technical decisions.

Upload the screen recording to Google Drive and share a publicly accessible link with "Anyone with the link" viewer permissions.

Paid AI subscriptions and paid cloud infrastructure are not required. Local models or available free-tier AI services may be used. Mock AI responses may be used in automated tests.

Partial but working and well-explained beats complete but broken.

If you have any questions, feel free to ask by replying to this message.

Thanks,
Rockfort IT Infosoft


.venv/bin/python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8001