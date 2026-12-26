<div align="right">
  🇧🇷 <strong>Português</strong> | <a href="./README.en.md">🇺🇸 English</a>
</div>

<div align="center">
  <img src="frontend/public/logo.webp" alt="TriageAI Logo" width="110" />
  <h1>TriageAI</h1>
  <p>
    <a href="https://github.com/caiocesarti/triage-ai/actions/workflows/ci.yml">
      <img src="https://github.com/caiocesarti/triage-ai/actions/workflows/ci.yml/badge.svg" alt="DevSecOps CI" />
    </a>
  </p>
  <p><strong>Produto fictício / laboratório Serverless em AWS CDK + Amazon Bedrock — conceito de add-on de triagem com IA de baixo custo (Human-in-the-Loop) para PMEs</strong></p>
</div>

> **Contexto & FinOps (Transparência):** Projeto conceitual e independente criado para estudo prático — inspirado em um desafio de hackathon AWS (ao qual o Brasil não era elegível, mas que construí por conta própria para aprofundar AWS CDK, Amazon Bedrock, FinOps e DevSecOps). Todos os recursos na AWS foram **intencionalmente destruídos (`cdk destroy`)** para custo ativo zero; a validação contínua ocorre via GitHub Actions offline (`npm ci`, SCA runtime, SAST, `tsc`, Vitest e `cdk synth` + `cdk-nag`).

---

## 🎯 Visão Geral & Tese de Negócio (Frugal Architect)

Pequenas e médias empresas que já usam ferramentas consolidadas de suporte (como **Zendesk** ou **Gmail/Workspace**) frequentemente esbarram no **custo elevado dos add-ons nativos de IA**, normalmente cobrados por assento/agente em planos Enterprise.

O **TriageAI** propõe explorar, como laboratório arquitetural, um **add-on / middleware serverless *pay-per-use*** focado em **Human-in-the-Loop** (evitando bots autônomos propensos a alucinação):

- **Fluxo proposto:** recebe tickets via webhook autenticado (`source: ZENDESK | GMAIL | API`), classifica urgência, sentimento e risco de churn com **Amazon Bedrock (`amazon.nova-lite-v1:0`)**, gera rascunho ancorado na base de FAQ/PDFs e exige aprovação humana no painel.
- **Tese FinOps (baixo custo por design):** arquitetura 100% *pay-per-use* no CDK (`API Gateway`, `Lambda`, `DynamoDB PAY_PER_REQUEST`, `S3`, `SQS`, `Bedrock Nova Lite`), **sem servidores ociosos 24/7, sem NAT Gateway e sem cluster vetorial fixo** (usando *In-Context Grounding* para bases enxutas). O objetivo é manter o custo variável proporcional ao volume de tickets, e não ao número de licenças/assentos.

---

## 🏗️ Arquitetura (100% Fiel ao CDK)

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

    Webhook["Sistemas Externos<br/>Webhook B2B"]:::actor
    Operator["Operador de Suporte"]:::actor
    Frontend["Next.js 16 App Router<br/>Cliente fora do CDK"]:::client

    subgraph AWS_SA["AWS Cloud · sa-east-1 (São Paulo)"]
        direction TB

        Cognito["Amazon Cognito<br/>triageai-user-pool<br/>TriageAiAuthStack"]:::sec
        APIGW["Amazon API Gateway<br/>REST API · stage: prod<br/>10 req/s · burst 20"]:::appint
        S3[("Amazon S3<br/>DocumentBucket<br/>BLOCK_ALL · SSL · 30d")]:::storage
        SQS["Amazon SQS<br/>triageai-faq-processing<br/>Visibility 6m · SSL"]:::appint
        DLQ["Amazon SQS DLQ<br/>maxReceiveCount: 3<br/>Retenção 14d · SSL"]:::appint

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
    Frontend -->|"Presigned POST direto<br/>uploads/*.pdf (≤ 10 MB)"| S3

    Cognito -.->|"Cognito Authorizer<br/>(rotas do painel)"| APIGW

    APIGW -->|"POST /emails/ingest<br/>(sem Cognito)"| L_Ingest
    APIGW -->|"/emails/* · /faq/*<br/>(Cognito)"| L_Api
    APIGW -->|"POST /emails/{id}/classify<br/>(Cognito)"| L_Classify
    L_Api -.->|"POST /emails/{id}/classify<br/>(simulate · CLASSIFY_API_URL)"| APIGW

    S3 -->|"ObjectCreated<br/>uploads/*.pdf"| SQS
    SQS -.->|"Falha 3x"| DLQ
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

### Componentes Provisionados

| Stack / Módulo | Recursos Reais | Decisão Arquitetural |
|---|---|---|
| `TriageAiAuthStack` | Cognito `UserPool` + `UserPoolClient` | `selfSignUpEnabled: false`, login por e-mail, `preventUserExistenceErrors: true` |
| `TriageAiDataStack` | DynamoDB (`triageai-main`), S3 (`DocumentBucket`), SQS (`faq-processing` + DLQ) | Single-Table (`TENANT#` / `TICKET#` / `FAQ#`), `PAY_PER_REQUEST`, S3 privado (`BLOCK_ALL`, `enforceSSL`, lifecycle 30d), SQS com `enforceSSL` e DLQ |
| `TriageAiApiStack` | API Gateway REST API (`prod`) + 4 Lambdas (`nodejs22.x`) + Secrets Manager + 4 CloudWatch LogGroups (7d) | Cognito Authorizer nas rotas do painel, Secrets Manager no webhook, throttling (`10 req/s`, burst `20`), `SQSBatchResponse` no `faq-processor` |
| `TriageAiAiStack` | IAM Policy para Amazon Bedrock (`classify-and-suggest` + `faq-processor`) | Centraliza `bedrock:InvokeModel` restrito a `amazon.nova-lite-v1:0` e `inference-profile/us.amazon.nova-lite-v1:0` (`us-east-1`) |
| `frontend/` | Next.js 16, React 19, Tailwind CSS, TypeScript | Inbox, detalhe de ticket com aprovação humana, CRUD/upload PDF de FAQ e playground de integrações |

> **Decisão Frugal AI (*In-Context Grounding*):** Em vez de manter clusters vetoriais com custo fixo (ex.: OpenSearch Serverless), `classify-and-suggest` consulta as FAQs ativas via `QueryCommand` (teto de 50 itens / 15.000 chars) e injeta o contexto direto no prompt do Nova Lite — zero custo ocioso para bases enxutas, com ponto de extensão desacoplado para RAG vetorial em escala.

---

## 🔒 Controles DevSecOps & FinOps

| Camada | Controle Implementado no Código | Onde Ver |
|---|---|---|
| **IaC & IAM** | `cdk-nag` (`AwsSolutionsChecks`) com supressões granulares; DynamoDB por ação; S3 restrito a `uploads/*`; Bedrock restrito a `amazon.nova-lite-v1:0` | [infra/bin/triageai.ts](infra/bin/triageai.ts), [infra/lib/api-stack.ts](infra/lib/api-stack.ts) |
| **Webhook Auth** | Token no AWS Secrets Manager validado em tempo constante (`crypto.timingSafeEqual`) | [backend/lambdas/email-ingest/index.ts](backend/lambdas/email-ingest/index.ts) |
| **Upload & PDF** | S3 Presigned POST (`1 byte..10 MB`, `application/pdf`, TTL 5 min) + checagem de tamanho, MIME e magic bytes `%PDF-` antes do `unpdf` | [backend/lambdas/api/index.ts](backend/lambdas/api/index.ts), [backend/lambdas/faq-processor/index.ts](backend/lambdas/faq-processor/index.ts) |
| **LLM Guardrails** | `maxTokens` (`1024`/`4096`), truncamento de entradas, delimitadores XML (`<email>`, `<document>`) com escape de tags e sem logar corpo bruto do modelo | [backend/lambdas/classify-and-suggest/index.ts](backend/lambdas/classify-and-suggest/index.ts) |
| **CI Hardened** | Actions pinadas por SHA, `permissions: {}` + `contents: read`, `persist-credentials: false`, `npm ci`, SCA runtime, SAST (`eslint-plugin-security`), `tsc`, Vitest e `cdk synth` offline | [.github/workflows/ci.yml](.github/workflows/ci.yml) |
| **FinOps** | `RemovalPolicy.DESTROY` em DynamoDB, S3 (`autoDeleteObjects`), Cognito, Secrets Manager e CloudWatch LogGroups (retenção 7 dias) | [infra/lib/data-stack.ts](infra/lib/data-stack.ts), [infra/lib/api-stack.ts](infra/lib/api-stack.ts) |

---

## 🧪 Inspeção Local (Sem Conta AWS)

```text
.
├── .github/workflows/ci.yml    # Gate DevSecOps CI (SCA runtime, SAST, tsc, Vitest, cdk synth)
├── backend/lambdas/            # api, classify-and-suggest, email-ingest (+ teste Vitest), faq-processor
├── frontend/                   # Next.js 16 App Router + .env.example
├── infra/                      # AWS CDK (AuthStack, DataStack, ApiStack, AiStack + cdk-nag)
├── eslint.config.mjs           # ESLint 9 + typescript-eslint + eslint-plugin-security
└── package.json                # Orquestrador de scripts da raiz
```

```bash
npm run install:all            # Instala dependências da raiz e dos 6 subprojetos
npm test                       # Roda a suíte unitária Vitest de email-ingest (8 casos)
npm run security:sast          # SAST com eslint-plugin-security (backend, infra, frontend)
npm run synth                  # Síntese CDK + cdk-nag localmente (sem deploy na AWS)

# Opcional: subir a UI localmente para inspeção visual
cp frontend/.env.example frontend/.env.local
npm run dev
```

---

## 📋 Status Atual, Limitações e Próximos Passos (Produção)

**Testes:** o foco deste laboratório foi arquitetura serverless, IaC e controles DevSecOps — **não** foram executadas baterias extensivas de testes unitários, E2E ou carga. Há uma suíte unitária demonstrativa em [backend/lambdas/email-ingest/index.test.ts](backend/lambdas/email-ingest/index.test.ts) (`Vitest` + `aws-sdk-client-mock`, 8 cenários).

| Dimensão | Estado Atual no Protótipo | Evolução para Produção (Day 2) |
|---|---|---|
| **Triagem & Retorno (Add-on)** | Webhook grava `pending` e classificação (`/classify`) é acionada sob demanda no painel; `/approve` grava `approved` e loga `[DISPATCH][STUB]` | Classificação automática na ingestão (SQS/EventBridge/Streams) + escrita de volta na Zendesk API, Amazon SES ou Gmail API |
| **UI Conceitual (`frontend/`)** | Landing page ([page.tsx](frontend/app/page.tsx)) e toggles de integrações (`localStorage`) são mockups conceituais do produto fictício (sem billing, SES ou OAuth reais) | Fluxos reais de OAuth/webhooks por tenant e painel desacoplado de copy conceitual |
| **Multi-tenancy** | `api` usa Cognito `claims.sub`; demais Lambdas e prefixo S3 operam sobre `"default"` | Isolamento unificado por `TENANT#<orgId>` em todas as Lambdas, credenciais e prefixos S3 |
| **Sessão Frontend** | Cookie `triageai_session` com `httpOnly: false`; `/api/auth/me` sem validação criptográfica de JWT | BFF server-side com cookie `httpOnly`, `SameSite=Strict` e validação JWT Cognito |
| **Borda & Webhooks** | Throttling básico no stage REST API e Bearer token no Secrets Manager | AWS WAF, Usage Plans por rota e validação HMAC SHA-256 nos webhooks de parceiros |
| **Segurança de PDF** | Validação de tamanho (10 MB), MIME e magic bytes `%PDF-` | Amazon GuardDuty Malware Protection for S3 + quarentena EventBridge + limite estrito de páginas |
| **Operação & Escala** | CI automatizado offline, *in-context grounding* (teto 50 FAQs) e `DESTROY` para FinOps | CD via OIDC, testes de integração/contrato, DynamoDB PITR, telemetria de tokens/DLQ e RAG vetorial sob demanda |
