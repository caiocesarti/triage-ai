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
  <p><strong>Copiloto de IA para triagem de suporte com aprovação humana (Human-in-the-Loop) — protótipo Serverless em AWS CDK + Amazon Bedrock</strong></p>
</div>

> **Status do Ambiente (FinOps):** Protótipo / laboratório arquitetural em AWS CDK (TypeScript) e Next.js. Todos os recursos na AWS foram **intencionalmente destruídos (`cdk destroy`)** para custo ativo zero; a validação contínua ocorre via GitHub Actions offline (`npm ci`, SCA runtime, SAST, `tsc`, Vitest e `cdk synth` + `cdk-nag`).

---

## 🎯 Visão Geral

Equipes enxutas de suporte lidam com caixas de entrada cheias de dúvidas repetitivas sem priorização de urgência ou risco de churn. Em vez de bots autônomos propensos a alucinação, o **TriageAI** atua como **copiloto Human-in-the-Loop**: recebe tickets via webhook autenticado, classifica urgência, sentimento e risco de cancelamento com **Amazon Bedrock (`amazon.nova-lite-v1:0`)**, gera um rascunho ancorado na base de FAQ/PDFs da empresa e exige revisão e aprovação humana no painel antes de qualquer envio.

---

## 🏗️ Arquitetura (100% Fiel ao CDK)

```mermaid
flowchart TD
    classDef aws fill:#FF9900,stroke:#232F3E,stroke-width:2px,color:#FFFFFF,font-weight:bold;
    classDef compute fill:#D18B14,stroke:#232F3E,stroke-width:2px,color:#FFFFFF;
    classDef database fill:#3334B9,stroke:#232F3E,stroke-width:2px,color:#FFFFFF;
    classDef ai fill:#01A6A4,stroke:#232F3E,stroke-width:2px,color:#FFFFFF;
    classDef frontend fill:#E7157B,stroke:#232F3E,stroke-width:2px,color:#FFFFFF;
    classDef sec fill:#DF3312,stroke:#232F3E,stroke-width:2px,color:#FFFFFF;
    classDef actor fill:#111827,stroke:#10B981,stroke-width:2px,color:#10B981,stroke-dasharray:5 5;

    Webhook["Sistemas Externos / Webhook"]:::actor
    Operator["Operador de Suporte"]:::actor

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

### Componentes Provisionados

| Stack / Módulo | Recursos Reais | Decisão Arquitetural |
|---|---|---|
| `TriageAiAuthStack` | Cognito `UserPool` + `UserPoolClient` | `selfSignUpEnabled: false`, login por e-mail, `preventUserExistenceErrors: true` |
| `TriageAiDataStack` | DynamoDB (`triageai-main` + `gsi-status`), S3 (`DocumentBucket`), SQS (`faq-processing` + DLQ) | Single-Table (`TENANT#` / `TICKET#` / `FAQ#`), `PAY_PER_REQUEST`, S3 privado (`BLOCK_ALL`, `enforceSSL`, lifecycle 30d), SQS com `enforceSSL` e DLQ |
| `TriageAiApiStack` | API Gateway REST API + 4 Lambdas + Secrets Manager + 4 CloudWatch LogGroups (7d) | Cognito Authorizer nas rotas do painel, Secrets Manager no webhook, throttling (`10 req/s`, burst `20`) |
| `TriageAiAiStack` | IAM Policy para Amazon Bedrock | Isola `bedrock:InvokeModel` restrito ao modelo `amazon.nova-lite-v1:0` (`us-east-1`) |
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
| **Envio de Respostas** | `POST /emails/{id}/approve` grava `approved` no DynamoDB e loga `[DISPATCH][STUB]` | Conectores reais via Amazon SES, Zendesk API ou Gmail API |
| **Multi-tenancy** | `api` usa Cognito `claims.sub`; demais Lambdas e prefixo S3 operam sobre `"default"` | Isolamento unificado por `TENANT#<orgId>` em todas as Lambdas, credenciais e prefixos S3 |
| **Sessão Frontend** | Cookie `triageai_session` com `httpOnly: false`; `/api/auth/me` sem validação criptográfica de JWT | BFF server-side com cookie `httpOnly`, `SameSite=Strict` e validação JWT Cognito |
| **Borda & Webhooks** | Throttling básico no stage REST API e Bearer token no Secrets Manager | AWS WAF, Usage Plans por rota e validação HMAC SHA-256 nos webhooks de parceiros |
| **Segurança de PDF** | Validação de tamanho (10 MB), MIME e magic bytes `%PDF-` | Amazon GuardDuty Malware Protection for S3 + quarentena EventBridge + limite estrito de páginas |
| **Operação & Escala** | CI automatizado offline, *in-context grounding* (teto 50 FAQs) e `DESTROY` para FinOps | CD via OIDC, testes de integração/contrato, DynamoDB PITR, telemetria de tokens/DLQ e RAG vetorial sob demanda |
