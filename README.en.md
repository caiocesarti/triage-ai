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
  <p><strong>Fictional product / Serverless AWS CDK + Amazon Bedrock lab — low-cost Human-in-the-Loop AI triage add-on concept for SMBs</strong></p>
</div>

> **Context & FinOps (Transparency):** Independent conceptual lab built for hands-on learning — inspired by an AWS hackathon challenge (not regionally eligible for Brazil, so built independently to practice AWS CDK, Amazon Bedrock, FinOps, and DevSecOps). All AWS resources were **intentionally torn down (`cdk destroy`)** to maintain zero active cloud spend; continuous validation runs offline via GitHub Actions (`npm ci`, runtime SCA, SAST, `tsc`, Vitest, and `cdk synth` + `cdk-nag`).

---

## 🎯 Overview & Business Thesis (Frugal Architect)

Small and mid-sized teams already running established support tools (such as **Zendesk** or **Gmail/Workspace**) often face **high per-seat pricing for native Enterprise AI add-ons**.

**TriageAI** explores a **pay-per-use serverless add-on / middleware architecture** built around **Human-in-the-Loop** review (avoiding autonomous bots prone to hallucinations):

- **Proposed workflow:** ingests tickets via an authenticated webhook (`source: ZENDESK | GMAIL | API`), classifies urgency, sentiment, and churn risk with **Amazon Bedrock (`amazon.nova-lite-v1:0`)**, drafts a reply grounded in the company's FAQ/PDF knowledge base, and requires human approval before dispatch.
- **FinOps thesis (low cost by design):** 100% pay-per-use AWS CDK stack (`API Gateway`, `Lambda`, `DynamoDB PAY_PER_REQUEST`, `S3`, `SQS`, `Bedrock Nova Lite`) — **no idle 24/7 compute, no NAT Gateway, and no always-on vector cluster** (using *In-Context Grounding* for lean SMB knowledge bases). Cloud cost scales with ticket volume rather than per-agent seat licenses.

---

## 🏗️ Architecture (100% Aligned with CDK Code)

```mermaid
flowchart TB
    classDef actor fill:#111827,stroke:#10B981,stroke-width:2px,color:#10B981,stroke-dasharray:5 5;
    classDef client fill:#1E293B,stroke:#38BDF8,stroke-width:2px,color:#F8FAFC,font-weight:bold;
    classDef sec fill:#DD344C,stroke:#232F3E,stroke-width:2px,color:#FFFFFF,font-weight:bold;
    classDef appint fill:#E7157B,stroke:#232F3E,stroke-width:2px,color:#FFFFFF,font-weight:bold;
    classDef compute fill:#ED7100,stroke:#232F3E,stroke-width:2px,color:#FFFFFF,font-weight:bold;
    classDef database fill:#3B48CC,stroke:#232F3E,stroke-width:2px,color:#FFFFFF,font-weight:bold;
    classDef storage fill:#3F8624,stroke:#232F3E,stroke-width:2px,color:#FFFFFF,font-weight:bold;
    classDef mgmt fill:#7D2181,stroke:#232F3E,stroke-width:2px,color:#FFFFFF,font-weight:bold;
    classDef ai fill:#01A88D,stroke:#232F3E,stroke-width:2px,color:#FFFFFF,font-weight:bold;

    Webhook["External Systems<br/>B2B Webhook"]:::actor
    Operator["Support Operator"]:::actor
    Frontend["Next.js 16 App Router<br/>Client outside CDK"]:::client

    subgraph AWS_SA["AWS Cloud · sa-east-1 (São Paulo)"]
        direction TB

        Cognito["Amazon Cognito<br/>triageai-user-pool<br/>TriageAiAuthStack"]:::sec
        APIGW["Amazon API Gateway<br/>REST API · stage: prod<br/>10 req/s · burst 20"]:::appint
        S3[("Amazon S3<br/>DocumentBucket<br/>BLOCK_ALL · SSL · 30d")]:::storage
        SQS["Amazon SQS<br/>triageai-faq-processing<br/>Visibility 6m · SSL"]:::appint
        DLQ["Amazon SQS DLQ<br/>maxReceiveCount: 3<br/>Retention 14d · SSL"]:::appint

        subgraph Lambdas["AWS Lambda · triageai-* (nodejs22.x · TypeScript · esbuild)"]
            direction LR
            L_Ingest["email-ingest<br/>256 MB · 30s"]:::compute
            L_Api["api<br/>256 MB · 60s<br/>CRUD + Presigned POST"]:::compute
            L_Classify["classify-and-suggest<br/>512 MB · 60s"]:::compute
            L_Faq["faq-processor<br/>512 MB · 5 min"]:::compute
        end

        Secrets["AWS Secrets Manager<br/>triageai/webhook-token"]:::sec
        DDB[("Amazon DynamoDB<br/>triageai-main<br/>Single-Table · PAY_PER_REQUEST")]:::database
        CW["Amazon CloudWatch Logs<br/>/aws/lambda/triageai-*<br/>4 LogGroups · 7d"]:::mgmt
    end

    subgraph AWS_US["AWS Cloud · us-east-1 (Cross-Region)"]
        Bedrock["Amazon Bedrock Runtime<br/>amazon.nova-lite-v1:0<br/>Converse API"]:::ai
    end

    Webhook -->|"POST /emails/ingest<br/>Bearer Token"| APIGW
    Operator --> Frontend
    Frontend <-->|"POST /api/auth/login<br/>InitiateAuth (JWT)"| Cognito
    Frontend -->|"HTTPS + Cognito JWT"| APIGW
    Frontend -->|"Direct Presigned POST<br/>uploads/*.pdf (≤ 10 MB)"| S3

    Cognito -.->|"Cognito Authorizer<br/>(dashboard routes)"| APIGW

    APIGW -->|"POST /emails/ingest<br/>(no Cognito)"| L_Ingest
    APIGW -->|"/emails/* · /faq/*<br/>(Cognito)"| L_Api
    APIGW -->|"POST /emails/{id}/classify<br/>(Cognito)"| L_Classify
    L_Api -.->|"POST /emails/{id}/classify<br/>(simulate · CLASSIFY_API_URL)"| APIGW

    S3 -->|"ObjectCreated<br/>uploads/*.pdf"| SQS
    SQS -.->|"3 failures"| DLQ
    SQS -->|"Event Source<br/>batchSize: 1 · partial batch"| L_Faq
    L_Faq -->|"HeadObject + GetObject<br/>%PDF- + unpdf"| S3

    L_Ingest -->|"GetSecretValue<br/>timingSafeEqual"| Secrets
    L_Ingest -->|"PutItem<br/>TICKET# (pending)"| DDB
    L_Api <-->|"Query / Put<br/>Update / Delete"| DDB
    L_Classify <-->|"Query (Ticket + ≤ 50 FAQs)<br/>UpdateItem"| DDB
    L_Faq -->|"PutItem<br/>FAQ# (draft)"| DDB

    Lambdas -.->|"Logs (7d)"| CW

    L_Classify <-->|"Converse API<br/>(IAM: AiStack)"| Bedrock
    L_Faq <-->|"Converse API<br/>(IAM: AiStack)"| Bedrock

    style AWS_SA fill:none,stroke:#FF9900,stroke-width:2px,stroke-dasharray:6 4,color:#FF9900
    style AWS_US fill:none,stroke:#01A88D,stroke-width:2px,stroke-dasharray:6 4,color:#01A88D
    style Lambdas fill:none,stroke:#ED7100,stroke-width:1.5px,color:#ED7100
```

### Provisioned Components

| Stack / Module | Actual Resources | Engineering Decision |
|---|---|---|
| `TriageAiAuthStack` | Cognito `UserPool` + `UserPoolClient` | `selfSignUpEnabled: false`, email sign-in, `preventUserExistenceErrors: true` |
| `TriageAiDataStack` | DynamoDB (`triageai-main`), S3 (`DocumentBucket`), SQS (`faq-processing` + DLQ) | Single-Table (`TENANT#` / `TICKET#` / `FAQ#`), `PAY_PER_REQUEST`, private S3 (`BLOCK_ALL`, `enforceSSL`, 30d lifecycle), SQS with `enforceSSL` and DLQ |
| `TriageAiApiStack` | API Gateway REST API (`prod`) + 4 Lambdas (`nodejs22.x`) + Secrets Manager + 4 CloudWatch LogGroups (7d) | Cognito Authorizer on dashboard routes, Secrets Manager on webhook, throttling (`10 req/s`, burst `20`), `SQSBatchResponse` in `faq-processor` |
| `TriageAiAiStack` | Scoped IAM Policy for Amazon Bedrock (`classify-and-suggest` + `faq-processor`) | Centralizes `bedrock:InvokeModel` restricted strictly to `amazon.nova-lite-v1:0` and `inference-profile/us.amazon.nova-lite-v1:0` (`us-east-1`) |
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
| **Triage & Dispatch (Add-on)** | Webhook stores `pending` and classification (`/classify`) is triggered on demand in the UI; `/approve` saves `approved` and logs `[DISPATCH][STUB]` | Automatic ingestion-triggered triage (SQS/EventBridge/Streams) + real outbound connectors (Zendesk API, Amazon SES, or Gmail API) |
| **Conceptual UI (`frontend/`)** | Landing page ([page.tsx](frontend/app/page.tsx)) and integration toggles (`localStorage`) are conceptual mockups for this fictional product (no real billing, SES, or OAuth) | Real per-tenant OAuth/webhook flows and removal of conceptual lab copy |
| **Multi-tenancy** | `api` reads Cognito `claims.sub`; other Lambdas and S3 keys operate under `"default"` | Unified `TENANT#<orgId>` partitioning across all Lambdas, webhook credentials, and S3 prefixes |
| **Frontend Session** | `triageai_session` cookie uses `httpOnly: false`; `/api/auth/me` skips JWT signature check | Server-side BFF with `httpOnly`, `SameSite=Strict` cookies and Cognito JWT verification |
| **Edge & Webhooks** | Stage-level REST API throttling and Secrets Manager Bearer token | AWS WAF, per-route Usage Plans, and HMAC SHA-256 partner webhook signature validation |
| **PDF Security** | Size (10 MB), MIME, and `%PDF-` magic-byte checks | Amazon GuardDuty Malware Protection for S3 + EventBridge quarantine + strict page/memory caps |
| **Operations & Scale** | Automated offline CI, in-context grounding (50-FAQ cap), and `DESTROY` FinOps policy | OIDC-based CD, integration/contract tests, DynamoDB PITR, token/DLQ telemetry, and vector RAG on demand |
