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

> **Status do Ambiente (FinOps):** Este repositório é um **protótipo / laboratório arquitetural** desenvolvido em AWS CDK (TypeScript) e Next.js. Todos os recursos provisionados na AWS foram **intencionalmente destruídos (`cdk destroy`)** para manter custo ativo zero em nuvem — o objetivo deste repositório é demonstrar decisões de arquitetura serverless, IaC, segurança aplicada (DevSecOps) e trade-offs reais de engenharia.

---

## 🎯 O Problema e a Abordagem

Equipes enxutas de suporte lidam diariamente com caixas de entrada congestionadas por dúvidas repetitivas, sem priorização de urgência ou risco de churn. Em vez de automatizar respostas diretamente ao cliente (alto risco de alucinação ou prompt injection), o **TriageAI** adota o padrão **Human-in-the-Loop**:

1. **Ingestão via Webhook (`POST /emails/ingest`):** recebe tickets normalizados com autenticação via Bearer token armazenado no **AWS Secrets Manager**.
2. **Base de Conhecimento (FAQ + PDF):** permite cadastro manual de FAQs ou upload de PDFs diretamente ao **Amazon S3** via *Presigned POST*, processados de forma assíncrona via **Amazon SQS** + Lambda (`unpdf` + Bedrock) sempre como **rascunhos (`draft`)** para revisão humana.
3. **Classificação e Sugestão (`POST /emails/{emailId}/classify`):** consulta FAQs ativas no **Amazon DynamoDB** e invoca o **Amazon Bedrock (`amazon.nova-lite-v1:0`)** para retornar JSON estruturado (urgência, categoria, sentimento, nome do cliente, risco de churn, ação recomendada e rascunho de resposta).
4. **Aprovação Humana (`POST /emails/{emailId}/approve`):** o operador revisa, edita e aprova a resposta no painel Next.js protegido por **Amazon Cognito**.

---

## 🏗️ Arquitetura (Fiel ao Código CDK)

```mermaid
graph TD
    classDef aws fill:#FF9900,stroke:#232F3E,stroke-width:2px,color:white,font-weight:bold;
    classDef compute fill:#D18B14,stroke:#232F3E,stroke-width:2px,color:white;
    classDef database fill:#3334B9,stroke:#232F3E,stroke-width:2px,color:white;
    classDef ai fill:#01A6A4,stroke:#232F3E,stroke-width:2px,color:white;
    classDef frontend fill:#E7157B,stroke:#232F3E,stroke-width:2px,color:white;
    classDef sec fill:#DF3312,stroke:#232F3E,stroke-width:2px,color:white;
    classDef actor fill:#111827,stroke:#10B981,stroke-width:2px,color:#10B981,stroke-dasharray: 5 5;

    Webhook[Sistemas Externos / Webhook] ::: actor
    Operator[Operador de Suporte] ::: actor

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
    Frontend -->|JWT Cognito| APIGW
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

### Stack & Organização das Stacks CDK (`infra/`)

| Camada / Stack | Tecnologia / Recursos | Decisão Principal |
|---|---|---|
| `TriageAiAuthStack` | Amazon Cognito (`UserPool`, `UserPoolClient`) | `selfSignUpEnabled: false`, login por e-mail, `preventUserExistenceErrors: true` |
| `TriageAiDataStack` | DynamoDB (`triageai-main` + `gsi-status`), S3 (`DocumentBucket`), SQS (`faq-processing` + DLQ) | Single-Table Design (`PK=TENANT#<id>`, `SK=TICKET#...` / `FAQ#...`), `PAY_PER_REQUEST`, S3 privado com `enforceSSL`, SQS com `enforceSSL` e DLQ |
| `TriageAiApiStack` | API Gateway REST API + 4 Lambdas (`NodejsFunction`) + Secrets Manager + LogGroups | Cognito Authorizer nas rotas do painel, Secrets Manager no webhook, throttling básico (`10 req/s`, burst `20`) |
| `TriageAiAiStack` | IAM Policy escopada para Amazon Bedrock | Isola permissão `bedrock:InvokeModel` restrita ao modelo `amazon.nova-lite-v1:0` (`us-east-1`) |
| `frontend/` | Next.js 16 (App Router), React 19, Tailwind CSS, TypeScript | Dashboard de Inbox, detalhe de ticket com revisão humana, gestão de FAQ/upload PDF e tela de integrações |

### Decisão Arquitetural: Frugal AI (*In-Context Grounding*)

Em vez de provisionar um banco vetorial gerenciado (como OpenSearch Serverless) para um protótipo voltado a PMEs com dezenas de FAQs, a Lambda `classify-and-suggest` consulta as FAQs ativas via `QueryCommand` (com limite de 50 itens e teto de 15.000 caracteres) e injeta o contexto diretamente no prompt do **Amazon Nova Lite**. Isso elimina custos fixos ociosos e simplifica o pipeline de sincronização, mantendo o desacoplamento caso uma evolução futura demande RAG vetorial.

---

## 🔒 Controles DevSecOps & FinOps Implementados

- **IaC Compliance (`cdk-nag`):** `AwsSolutionsChecks` ativo em [infra/bin/triageai.ts](infra/bin/triageai.ts), com supressões granulares e justificadas por recurso (sem supressões amplas de `IAM4`/`IAM5`).
- **Least Privilege IAM:** permissões de DynamoDB granulares por ação (`PutItem`, `GetItem`, `Query`, `UpdateItem`, `DeleteItem`), acesso ao S3 restrito ao prefixo `uploads/*` (tanto escrita na `api` quanto leitura no `faq-processor`) e Bedrock restrito a `bedrock:InvokeModel` no modelo `amazon.nova-lite-v1:0`.
- **Upload Seguro de PDFs:** S3 com `BlockPublicAccess.BLOCK_ALL`, `S3_MANAGED`, `enforceSSL: true` e lifecycle de 30 dias; upload direto via *Presigned POST* com `content-length-range` (`1 byte` a `10 MB`), `Content-Type: application/pdf` e expiração de 5 minutos; validação de `ContentLength`, `ContentType` e assinatura binária `%PDF-` na Lambda `faq-processor`.
- **Proteção do Webhook e da IA:** token do webhook gerenciado via Secrets Manager e comparado com `crypto.timingSafeEqual`; `maxTokens` explícitos (`1024` / `4096`), truncamento de entradas (`subject`, `body`, texto de PDF e contexto de FAQ) e delimitadores XML (`<email>`, `<document>`) com instrução anti-prompt-injection e escape de tags.
- **SCA, SAST & CI Automatizado:** `npm run security:sca` audita os `package-lock.json` do monorepo, `npm run security:sast` executa ESLint + `eslint-plugin-security` sobre backend, infra e frontend, e [.github/workflows/ci.yml](.github/workflows/ci.yml) executa o gate completo em cada push/PR (Actions pinadas por SHA, `permissions: {}` + `contents: read`, `persist-credentials: false`, `npm ci`, SCA runtime, SAST, `tsc --noEmit`, Vitest e `cdk synth` offline com `cdk-nag`).
- **FinOps:** `RemovalPolicy.DESTROY` configurado em DynamoDB, S3 (`autoDeleteObjects: true`), Cognito, Secrets Manager e CloudWatch Log Groups (retenção de 7 dias), permitindo `cdk destroy` sem recursos órfãos.

---

## 📁 Estrutura do Repositório

```text
.
├── .github/workflows/ci.yml    # Pipeline CI/DevSecOps (SCA, SAST, tsc, Vitest e cdk synth offline)
├── backend/lambdas/
│   ├── api/                    # CRUD do painel, aprovação e S3 Presigned POST
│   ├── classify-and-suggest/   # Classificação e rascunho de resposta via Bedrock
│   ├── email-ingest/           # Ingestão de webhook (Secrets Manager + teste unitário Vitest)
│   └── faq-processor/          # Consumidor SQS que extrai texto de PDF (unpdf) e gera rascunhos de FAQ
├── frontend/                   # Interface Next.js 16 (App Router) + .env.example
├── infra/                      # AWS CDK (AuthStack, DataStack, ApiStack, AiStack + cdk-nag)
├── eslint.config.mjs           # Configuração SAST (ESLint 9 + typescript-eslint + eslint-plugin-security)
└── package.json                # Orquestrador de scripts (install, synth, test, security:sca, security:sast)
```

---

## 🧪 Como Inspecionar Localmente (Sem Conta AWS)

> Todos os comandos abaixo funcionam **sem criar recursos na AWS**.

```bash
# 1. Instalar dependências da raiz e de todos os subprojetos
npm run install:all

# 2. Rodar o teste unitário demonstrativo da Lambda email-ingest (Vitest + aws-sdk-client-mock)
npm test

# 3. Rodar verificações DevSecOps (SCA em todos os subprojetos + SAST com eslint-plugin-security)
npm run security:all

# 4. Validar a infraestrutura CDK + cdk-nag localmente (apenas síntese de templates, sem deploy)
npm run synth

# 5. (Opcional) Subir a interface Next.js localmente para inspeção visual
cp frontend/.env.example frontend/.env.local
npm run dev
```

---

## 📋 Status Atual, Limitações Conhecidas e Próximos Passos (Produção)

Com transparência total sobre o estágio atual deste protótipo:

### Estado dos Testes
- O foco deste laboratório foi **arquitetura serverless, IaC e controles DevSecOps**, e **não** houve execução de baterias extensivas de testes unitários, integração ponta a ponta automatizada ou testes de carga.
- Existe uma **suíte unitária demonstrativa** em [backend/lambdas/email-ingest/index.test.ts](backend/lambdas/email-ingest/index.test.ts) (`Vitest` + `aws-sdk-client-mock`) validando 8 cenários do handler de ingestão (CORS, rejeição `401` sem/com token inválido, validação de campos e e-mail, truncamento de payload, gravação no DynamoDB e tratamento de erro `500`).

### Limitações Conhecidas do Protótipo
1. **Dispatch de envio (stub):** `POST /emails/{emailId}/approve` persiste a aprovação no DynamoDB e registra um log `[DISPATCH][STUB]`. Integrações reais de saída (Amazon SES, Zendesk API, Gmail API) não estão implementadas.
2. **Isolamento multi-tenant parcial:** `api` deriva o `tenantId` de `claims.sub` (Cognito), enquanto `email-ingest`, `classify-and-suggest` e `faq-processor` ainda utilizam `"default"` como tenant único de protótipo (e a chave S3 `uploads/<uuid>.pdf` não inclui prefixo de tenant).
3. **Sessão no frontend:** o cookie `triageai_session` usa `httpOnly: false` para simplificar o protótipo e `/api/auth/me` não valida a assinatura/expiração do JWT no servidor.
4. **Fluxos de simulação após hardening de autenticação:** após proteger `/emails/ingest` (Secrets Manager) e `/emails/{id}/classify` (Cognito Authorizer), as rotas auxiliares de demonstração (`/api/ingest`, `/api/emails/[emailId]/classify` e `POST /emails/simulate`) precisam de repasse de credenciais ou invocação direta entre serviços para operar de ponta a ponta.

### O que Seria Adicionado em Produção (Day 2)
- **Segurança de borda e parceiros:** AWS WAF associado ao API Gateway, Usage Plans/rate limiting granular por rota e validação de assinatura HMAC SHA-256 nos webhooks externos (ex.: Zendesk).
- **Sessão e multi-tenancy estritos:** BFF server-side com cookies `httpOnly` + validação de JWT Cognito, isolamento consistente por `TENANT#<orgId>` em todas as Lambdas e prefixos S3 por tenant.
- **Segurança de anexos/PDFs:** Amazon GuardDuty Malware Protection for S3 com quarentena via EventBridge antes da extração de texto e limite estrito de páginas/memória para mitigação de *PDF bombs*.
- **Confiabilidade, CD e Observabilidade:** pipeline de deploy contínuo (CD) via OIDC na AWS com ambientes isolados + testes automatizados de integração/contrato; DynamoDB PITR; rotação automática de secrets; logs estruturados com métricas de latência/consumo de tokens do Bedrock e alarmes de CloudWatch na DLQ.
- **Escala de base de conhecimento:** evolução para RAG vetorial (ex.: Amazon Bedrock Knowledge Bases ou S3 Vectors) caso o volume de documentos por tenant ultrapasse o limite prático do *in-context grounding*.
