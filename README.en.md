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

> **Environment Status (FinOps):** Functional prototype / architectural lab built with AWS CDK (TypeScript) and Next.js. All AWS resources were **intentionally torn down (`cdk destroy`)** to maintain zero active cloud spend; continuous validation runs offline via GitHub Actions (`npm ci`, runtime SCA, SAST, `tsc`, Vitest, and `cdk synth` + `cdk-nag`).

---

## 🎯 Overview

Small support teams deal with overflowing inboxes filled with repetitive questions and no systematic urgency or churn-risk triage. Instead of autonomous bots prone to hallucinations, **TriageAI** acts as a **Human-in-the-Loop copilot**: it ingests tickets through an authenticated webhook, classifies urgency, sentiment, and churn risk with **Amazon Bedrock (`amazon.nova-lite-v1:0`)**, drafts a reply grounded in the company's FAQ/PDF knowledge base, and requires human review and approval before any outbound dispatch.

---

## 🏗️ Architecture (100% Aligned with CDK Code)

```mermaid
flowchart TD
    classDef aws fill:#FF9900,stroke:#232F3E,stroke-width:2px,color:#FFFFFF,font-weight:bold;
    classDef compute fill:#D18B14,stroke:#232F3E,stroke-width:2px,color:#FFFFFF;
    classDef database fill:#3334B9,stroke:#232F3E,stroke-width:2px,color:#FFFFFF;
    classDef ai fill:#01A6A4,stroke:#232F3E,stroke-width:2px,color:#FFFFFF;
    classDef frontend fill:#E7157B,stroke:#232F3E,stroke-width:2px,color:#FFFFFF;
    classDef sec fill:#DF3312,stroke:#232F3E,stroke-width:2px,color:#FFFFFF;
    classDef actor fill:#111827,stroke:#10B981,stroke-width:2px,color:#10B981,stroke-dasharray:5 5;

    Webhook["External Systems / Webhook"]:::actor
    Operator["Support Operator"]:::actor

    Frontend["Next.js 16 (App Router)"]:::frontend
    Cognito["Amazon Cognito<br/>User Pool (sa-east-1)"]:::sec
    Secrets["AWS Secrets Manager<br/>triageai/webhook-token"]:::sec
    APIGW["Amazon API Gateway<br/>REST API + Throttling"]:::aws

    subgraph Lambdas["AWS Lambda (Node.js 20 · TypeScript)"]
        L_Ingest["email-ingest"]:::compute
        L_Classify["classify-and-suggest"]:::compute
        L_Api["api"]:::compute
        L_Faq["faq-processor"]:::compute
    end

    DDB[("Amazon DynamoDB<br/>Single-Table + gsi-status")]:::database
    S3[("Amazon S3<br/>DocumentBucket")]:::aws
    SQS["Amazon SQS<br/>Queue + DLQ (enforceSSL)"]:::aws
    Bedrock["Amazon Bedrock<br/>amazon.nova-lite-v1:0 (us-east-1)"]:::ai

    Webhook -->|"POST /emails/ingest + Bearer"| APIGW
    Operator --> Frontend
    Frontend <-->|"Login / JWT"| Cognito
    Frontend -->|"Cognito JWT"| APIGW
    Frontend -->|"Presigned POST (PDF)"| S3

    APIGW -->|"/emails/ingest"| L_Ingest
    APIGW -->|"/emails/{id}/classify"| L_Classify
    APIGW -->|"/emails, /faq, /faq/upload-url"| L_Api

    L_Ingest -->|"GetSecretValue"| Secrets
    L_Ingest -->|"PutItem"| DDB
    L_Classify <-->|"Query / UpdateItem"| DDB
    L_Classify <-->|"Converse API"| Bedrock
    L_Api <-->|"CRUD"| DDB
    L_Api -.->|"createPresignedPost"| S3

    S3 -->|"ObjectCreated (uploads/*.pdf)"| SQS
    SQS -->|"BatchSize 1"| L_Faq
    L_Faq -->|"GetObject + unpdf"| S3
    L_Faq <-->|"Converse API"| Bedrock
    L_Faq -->|"PutItem (status=draft)"| DDB
```

### Provisioned Components

| Stack / Module | Actual Resources | Engineering Decision |
|---|---|---|
| `TriageAiAuthStack` | Cognito `UserPool` + `UserPoolClient` | `selfSignUpEnabled: false`, email sign-in, `preventUserExistenceErrors: true` |
| `TriageAiDataStack` | DynamoDB (`triageai-main` + `gsi-status`), S3 (`DocumentBucket`), SQS (`faq-processing` + DLQ) | Single-Table (`TENANT#` / `TICKET#` / `FAQ#`), `PAY_PER_REQUEST`, private S3 (`BLOCK_ALL`, `enforceSSL`, 30d lifecycle), SQS with `enforceSSL` and DLQ |
| `TriageAiApiStack` | API Gateway REST API + 4 Lambdas + Secrets Manager + 4 CloudWatch LogGroups (7d) | Cognito Authorizer on dashboard routes, Secrets Manager on webhook, throttling (`10 req/s`, burst `20`) |
| `TriageAiAiStack` | Scoped IAM Policy for Amazon Bedrock | Restricts `bedrock:InvokeModel` strictly to `amazon.nova-lite-v1:0` (`us-east-1`) |
| `frontend/` | Next.js 16, React 19, Tailwind CSS, TypeScript | Inbox, ticket review & approval view, FAQ CRUD / PDF upload, and integrations playground |

> **Frugal AI Decision (*In-Context Grounding*):** Rather than paying fixed costs for always-on vector clusters (e.g., OpenSearch Serverless), `classify-and-suggest` queries active FAQs via `QueryCommand` (capped at 50 items / 15,000 chars) and injects them directly into the Nova Lite prompt — zero idle spend for SMB-sized knowledge bases, with a decoupled seam for vector RAG at scale.

---

## 🔒 DevSecOps & FinOps Controls

| Layer | Control Implemented in Code | Where to Inspect |
|---|---|---|
| **IaC & IAM** | `cdk-nag` (`AwsSolutionsChecks`) with resource-scoped acknowledgements; action-level DynamoDB grants; S3 scoped to `uploads/*`; Bedrock scoped to `amazon.nova-lite-v1:0` | [infra/bin/triageai.ts](infra/bin/triageai.ts), [infra/lib/api-stack.ts](infra/lib/api-stack.ts) |
| **Webhook Auth** | Secret stored in AWS Secrets Manager verified with constant-time comparison (`crypto.timingSafeEqual`) | [backend/lambdas/email-ingest/index.ts](backend/lambdas/email-ingest/index.ts) |
| **Upload & PDF** | S3 Presigned POST (`1 byte..10 MB`, `application/pdf`, 5-min TTL) + size, MIME, and `%PDF-` magic-byte checks prior to `unpdf` | [backend/lambdas/api/index.ts](backend/lambdas/api/index.ts), [backend/lambdas/faq-processor/index.ts](backend/lambdas/faq-processor/index.ts) |
| **LLM Guardrails** | Explicit `maxTokens` (`1024`/`4096`), input truncation, XML delimiters (`<email>`, `<document>`) with tag escaping, and no raw model body logging | [backend/lambdas/classify-and-suggest/index.ts](backend/lambdas/classify-and-suggest/index.ts) |
| **Hardened CI** | SHA-pinned Actions, `permissions: {}` + `contents: read`, `persist-credentials: false`, deterministic `npm ci`, runtime SCA, SAST (`eslint-plugin-security`), `tsc`, Vitest, and offline `cdk synth` | [.github/workflows/ci.yml](.github/workflows/ci.yml) |
| **FinOps** | `RemovalPolicy.DESTROY` across DynamoDB, S3 (`autoDeleteObjects`), Cognito, Secrets Manager, and CloudWatch LogGroups (7-day retention) | [infra/lib/data-stack.ts](infra/lib/data-stack.ts), [infra/lib/api-stack.ts](infra/lib/api-stack.ts) |

---

## 🧪 Local Inspection (No AWS Account Required)

```text
.
├── .github/workflows/ci.yml    # DevSecOps CI gate (runtime SCA, SAST, tsc, Vitest, offline cdk synth)
├── backend/lambdas/            # api, classify-and-suggest, email-ingest (+ Vitest suite), faq-processor
├── frontend/                   # Next.js 16 App Router + .env.example
├── infra/                      # AWS CDK (AuthStack, DataStack, ApiStack, AiStack + cdk-nag)
├── eslint.config.mjs           # ESLint 9 + typescript-eslint + eslint-plugin-security
└── package.json                # Root script orchestrator
```

```bash
npm run install:all            # Install dependencies across root and all 6 subprojects
npm test                       # Run email-ingest Vitest unit suite (8 test cases)
npm run security:sast          # Run eslint-plugin-security SAST (backend, infra, frontend)
npm run synth                  # Run offline CDK synth + cdk-nag (zero AWS deployment)

# Optional: start the Next.js UI locally for visual inspection
cp frontend/.env.example frontend/.env.local
npm run dev
```

---

## 📋 Current Status, Limitations & Production Roadmap

**Testing:** this lab prioritized serverless architecture, IaC, and DevSecOps controls — **no** extensive unit, E2E, or load test suites were executed. A demonstrative unit test suite exists in [backend/lambdas/email-ingest/index.test.ts](backend/lambdas/email-ingest/index.test.ts) (`Vitest` + `aws-sdk-client-mock`, 8 cases).

| Dimension | Current Prototype State | Production Evolution (Day 2) |
|---|---|---|
| **Outbound Dispatch** | `POST /emails/{id}/approve` persists `approved` in DynamoDB and logs `[DISPATCH][STUB]` | Real outbound connectors via Amazon SES, Zendesk API, or Gmail API |
| **Multi-tenancy** | `api` reads Cognito `claims.sub`; other Lambdas and S3 keys operate under `"default"` | Unified `TENANT#<orgId>` partitioning across all Lambdas, webhook credentials, and S3 prefixes |
| **Frontend Session** | `triageai_session` cookie uses `httpOnly: false`; `/api/auth/me` skips JWT signature check | Server-side BFF with `httpOnly`, `SameSite=Strict` cookies and Cognito JWT verification |
| **Edge & Webhooks** | Stage-level REST API throttling and Secrets Manager Bearer token | AWS WAF, per-route Usage Plans, and HMAC SHA-256 partner webhook signature validation |
| **PDF Security** | Size (10 MB), MIME, and `%PDF-` magic-byte checks | Amazon GuardDuty Malware Protection for S3 + EventBridge quarantine + strict page/memory caps |
| **Operations & Scale** | Automated offline CI, in-context grounding (50-FAQ cap), and `DESTROY` FinOps policy | OIDC-based CD, integration/contract tests, DynamoDB PITR, token/DLQ telemetry, and vector RAG on demand |
