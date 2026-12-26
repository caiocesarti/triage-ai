<div align="right">
  <a href="./README.md">🇧🇷 Português</a> | 🇺🇸 <strong>English</strong>
</div>

<div align="center">
  <img src="frontend/public/logo.webp" alt="TriageAI Logo" width="110" />
  <h1>TriageAI</h1>
  <p>
    <a href="https://github.com/caiocesarti/triage-ai/actions/workflows/ci.yml">
      <img src="https://github.com/caiocesarti/triage-ai/actions/workflows/ci.yml/badge.svg" alt="DevSecOps CI" />
    </a>
  </p>
  <p><strong>AI copilot for customer support triage with human approval (Human-in-the-Loop) — Serverless prototype in AWS CDK + Amazon Bedrock</strong></p>
</div>

> **Environment Status (FinOps):** This repository is a **functional prototype / architectural lab** built with AWS CDK (TypeScript) and Next.js. All AWS resources were **intentionally torn down (`cdk destroy`)** to keep active cloud spend at zero — the goal of this repository is to showcase serverless architecture decisions, Infrastructure as Code, practical DevSecOps controls, and transparent engineering trade-offs.

---

## 🎯 Problem & Approach

Small support teams frequently face overflowing inboxes filled with repetitive tickets and no systematic prioritization for urgency or churn risk. Rather than deploying autonomous bots prone to hallucinations or prompt injection, **TriageAI** applies a **Human-in-the-Loop** copilot workflow:

1. **Webhook Ingestion (`POST /emails/ingest`):** accepts normalized ticket payloads authenticated with a Bearer token stored in **AWS Secrets Manager**.
2. **Knowledge Base (FAQ + PDF):** supports manual FAQ entries or direct browser PDF uploads to **Amazon S3** via *Presigned POST*, asynchronously extracted through **Amazon SQS** + Lambda (`unpdf` + Bedrock) strictly as **drafts (`draft`)** awaiting human review.
3. **Classification & Draft Generation (`POST /emails/{emailId}/classify`):** queries active FAQs from **Amazon DynamoDB** and calls **Amazon Bedrock (`amazon.nova-lite-v1:0`)** to return structured JSON (urgency, category, sentiment, customer name, churn risk, recommended action, and suggested reply).
4. **Human Approval (`POST /emails/{emailId}/approve`):** an operator reviews, edits, and approves the reply in the Next.js dashboard protected by **Amazon Cognito**.

---

## 🏗️ Architecture (Aligned with Actual CDK Code)

```mermaid
graph TD
    classDef aws fill:#FF9900,stroke:#232F3E,stroke-width:2px,color:white,font-weight:bold;
    classDef compute fill:#D18B14,stroke:#232F3E,stroke-width:2px,color:white;
    classDef database fill:#3334B9,stroke:#232F3E,stroke-width:2px,color:white;
    classDef ai fill:#01A6A4,stroke:#232F3E,stroke-width:2px,color:white;
    classDef frontend fill:#E7157B,stroke:#232F3E,stroke-width:2px,color:white;
    classDef sec fill:#DF3312,stroke:#232F3E,stroke-width:2px,color:white;
    classDef actor fill:#111827,stroke:#10B981,stroke-width:2px,color:#10B981,stroke-dasharray: 5 5;

    Webhook[External Systems / Webhook] ::: actor
    Operator[Support Operator] ::: actor

    Frontend[Next.js 16 App Router] ::: frontend
    Cognito[Amazon Cognito\nUser Pool · sa-east-1] ::: sec
    Secrets[AWS Secrets Manager\ntriageai/webhook-token] ::: sec
    APIGW[Amazon API Gateway\nREST API + Throttling] ::: aws

    subgraph Lambdas ["AWS Lambda (Node.js 20 · TypeScript)"]
        L_Ingest[email-ingest] ::: compute
        L_Classify[classify-and-suggest] ::: compute
        L_Api[api] ::: compute
        L_Faq[faq-processor] ::: compute
    end

    DDB[(Amazon DynamoDB\nSingle-Table + GSI)] ::: database
    S3[(Amazon S3\nDocumentBucket)] ::: aws
    SQS[Amazon SQS\nQueue + DLQ] ::: aws
    Bedrock[Amazon Bedrock\namazon.nova-lite-v1:0 · us-east-1] ::: ai

    Webhook -->|POST /emails/ingest + Bearer| APIGW
    Operator --> Frontend
    Frontend <-->|Login / JWT| Cognito
    Frontend -->|Cognito JWT| APIGW
    Frontend -->|Presigned POST PDF| S3

    APIGW -->|/emails/ingest| L_Ingest
    APIGW -->|/emails/:id/classify| L_Classify
    APIGW -->|/emails, /faq, /faq/upload-url| L_Api

    L_Ingest -->|GetSecretValue| Secrets
    L_Ingest -->|PutItem| DDB
    L_Classify <-->|Query / UpdateItem| DDB
    L_Classify <-->|Converse API| Bedrock
    L_Api <-->|CRUD| DDB
    L_Api -.->|createPresignedPost| S3

    S3 -->|ObjectCreated uploads/*.pdf| SQS
    SQS -->|BatchSize 1| L_Faq
    L_Faq -->|GetObject + unpdf| S3
    L_Faq <-->|Converse API| Bedrock
    L_Faq -->|PutItem status=draft| DDB
```

### Stack & CDK Layout (`infra/`)

| Layer / Stack | Services / Tech | Key Engineering Decision |
|---|---|---|
| `TriageAiAuthStack` | Amazon Cognito (`UserPool`, `UserPoolClient`) | `selfSignUpEnabled: false`, email sign-in, `preventUserExistenceErrors: true` |
| `TriageAiDataStack` | DynamoDB (`triageai-main` + `gsi-status`), S3 (`DocumentBucket`), SQS (`faq-processing` + DLQ) | Single-Table Design (`PK=TENANT#<id>`, `SK=TICKET#...` / `FAQ#...`), `PAY_PER_REQUEST`, private S3 with `enforceSSL`, SQS with `enforceSSL` and DLQ |
| `TriageAiApiStack` | API Gateway REST API + 4 Lambdas (`NodejsFunction`) + Secrets Manager + LogGroups | Cognito Authorizer on dashboard routes, Secrets Manager for webhook auth, baseline throttling (`10 req/s`, burst `20`) |
| `TriageAiAiStack` | Scoped IAM Policy for Amazon Bedrock | Isolates `bedrock:InvokeModel` strictly to `amazon.nova-lite-v1:0` (`us-east-1`) |
| `frontend/` | Next.js 16 (App Router), React 19, Tailwind CSS, TypeScript | Inbox dashboard, ticket review screen, FAQ/PDF upload management, and integrations showcase |

### Architectural Decision: Frugal AI (*In-Context Grounding*)

Instead of provisioning an always-on managed vector cluster (such as OpenSearch Serverless) for an SMB-focused prototype with dozens of FAQs, `classify-and-suggest` fetches active FAQs via DynamoDB `QueryCommand` (capped at 50 items / 15,000 characters) and injects them directly into the **Amazon Nova Lite** prompt. This avoids idle fixed infrastructure costs and simplifies sync mechanics while keeping the architecture decoupled for a future vector RAG upgrade.

---

## 🔒 DevSecOps & FinOps Controls Implemented

- **IaC Compliance (`cdk-nag`):** `AwsSolutionsChecks` enabled in [infra/bin/triageai.ts](infra/bin/triageai.ts) with resource-scoped, justified acknowledgements (no blanket stack-wide `IAM4`/`IAM5` suppressions).
- **Least Privilege IAM:** action-level DynamoDB grants (`PutItem`, `GetItem`, `Query`, `UpdateItem`, `DeleteItem`), S3 permissions scoped to the `uploads/*` prefix (both `api` write and `faq-processor` read), and Bedrock restricted to `bedrock:InvokeModel` on `amazon.nova-lite-v1:0`.
- **Secure PDF Upload Pipeline:** S3 `BlockPublicAccess.BLOCK_ALL`, `S3_MANAGED`, `enforceSSL: true`, and 30-day lifecycle expiration; direct browser upload via *Presigned POST* enforcing `content-length-range` (`1 byte` to `10 MB`), `Content-Type: application/pdf`, and 5-minute TTL; `ContentLength`, `ContentType`, and `%PDF-` binary magic-byte validation in `faq-processor`.
- **Webhook & LLM Guardrails:** webhook secret stored in Secrets Manager and verified using `crypto.timingSafeEqual`; explicit `maxTokens` (`1024` / `4096`), strict input truncation (`subject`, `body`, PDF text, FAQ context), and XML delimiters (`<email>`, `<document>`) with tag escaping and anti-prompt-injection instructions.
- **SCA, SAST & Automated CI:** `npm run security:sca` audits all monorepo `package-lock.json` files, `npm run security:sast` runs ESLint + `eslint-plugin-security` across backend, infra, and frontend, and [.github/workflows/ci.yml](.github/workflows/ci.yml) enforces the full validation gate on every push/PR (SHA-pinned Actions, `permissions: {}` + `contents: read`, `persist-credentials: false`, deterministic `npm ci`, runtime SCA, SAST, `tsc --noEmit`, Vitest, and offline `cdk synth` with `cdk-nag`).
- **FinOps Hygiene:** `RemovalPolicy.DESTROY` across DynamoDB, S3 (`autoDeleteObjects: true`), Cognito, Secrets Manager, and CloudWatch Log Groups (7-day retention) to ensure clean `cdk destroy` teardown with zero orphaned resources.

---

## 📁 Repository Structure

```text
.
├── .github/workflows/ci.yml    # DevSecOps CI workflow (SCA, SAST, tsc, Vitest & offline cdk synth)
├── backend/lambdas/
│   ├── api/                    # Dashboard CRUD, human approval, and S3 Presigned POST
│   ├── classify-and-suggest/   # Bedrock classification and FAQ-grounded draft generation
│   ├── email-ingest/           # Webhook ingestion (Secrets Manager + Vitest unit test)
│   └── faq-processor/          # SQS consumer extracting PDF text (unpdf) into FAQ drafts
├── frontend/                   # Next.js 16 (App Router) UI + .env.example
├── infra/                      # AWS CDK (AuthStack, DataStack, ApiStack, AiStack + cdk-nag)
├── eslint.config.mjs           # SAST ruleset (ESLint 9 + typescript-eslint + eslint-plugin-security)
└── package.json                # Root script orchestrator (install, synth, test, security:sca, security:sast)
```

---

## 🧪 Local Inspection (No AWS Account Required)

> All commands below run locally **without provisioning any AWS resources**.

```bash
# 1. Install dependencies for root and all subprojects
npm run install:all

# 2. Run the prototype unit test suite for email-ingest (Vitest + aws-sdk-client-mock)
npm test

# 3. Run DevSecOps checks (multi-package SCA + ESLint SAST)
npm run security:all

# 4. Synthesize CDK templates and run cdk-nag locally (no deployment)
npm run synth

# 5. (Optional) Start the Next.js frontend locally for UI inspection
cp frontend/.env.example frontend/.env.local
npm run dev
```

---

## 📋 Current Status, Known Limitations & Production Roadmap

In the interest of full transparency regarding the current state of this prototype:

### Testing Status
- The primary focus of this lab was **serverless architecture, IaC, and DevSecOps controls** — **no** extensive unit, automated integration, or load test suites were executed across the full stack.
- A **demonstrative unit test suite** exists in [backend/lambdas/email-ingest/index.test.ts](backend/lambdas/email-ingest/index.test.ts) (`Vitest` + `aws-sdk-client-mock`), validating 8 cases on the ingestion Lambda (CORS, `401` auth rejections, required fields & email validation, payload truncation, DynamoDB persistence, and `500` error handling).

### Known Prototype Limitations
1. **Outbound dispatch (stub):** `POST /emails/{emailId}/approve` persists the `approved` status in DynamoDB and logs `[DISPATCH][STUB]`. Real outbound connectors (Amazon SES, Zendesk API, Gmail API) are not implemented.
2. **Partial multi-tenancy:** `api` derives `tenantId` from Cognito `claims.sub`, whereas `email-ingest`, `classify-and-suggest`, and `faq-processor` operate on a single `"default"` prototype tenant (and S3 upload keys `uploads/<uuid>.pdf` are not tenant-prefixed).
3. **Frontend session cookie:** `triageai_session` uses `httpOnly: false` for prototype simplicity, and `/api/auth/me` does not verify JWT signature/expiration server-side.
4. **Demo/simulator routes after auth hardening:** following the addition of Secrets Manager auth on `/emails/ingest` and Cognito Authorizer on `/emails/{id}/classify`, helper demo endpoints (`/api/ingest`, `/api/emails/[emailId]/classify`, and `POST /emails/simulate`) require credential forwarding or direct internal invocation to run end-to-end.

### What Production (Day 2) Would Add
- **Edge & partner security:** AWS WAF on API Gateway, per-route usage plans/throttling, and HMAC SHA-256 webhook signature verification for external partners (e.g., Zendesk).
- **Strict session & tenant isolation:** server-side BFF with `httpOnly` session cookies and Cognito JWT verification, unified `TENANT#<orgId>` partitioning across all Lambdas, and tenant-scoped S3 key prefixes.
- **Attachment & PDF hardening:** Amazon GuardDuty Malware Protection for S3 with EventBridge quarantine prior to extraction, plus strict page/memory limits against *PDF bombs*.
- **Reliability, CD & Observability:** automated AWS deployment pipeline (CD) using GitHub OIDC with isolated environments plus automated integration/contract tests; DynamoDB PITR; automated secret rotation; structured telemetry with Bedrock token/cost tracking; and CloudWatch alarms on the SQS DLQ.
- **Knowledge Base scaling:** migration to vector RAG (e.g., Amazon Bedrock Knowledge Bases or S3 Vectors) once per-tenant document volume exceeds the practical trade-off of in-context grounding.
