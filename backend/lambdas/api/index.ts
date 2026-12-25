import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  QueryCommand,
  PutCommand,
  UpdateCommand,
  DeleteCommand,
  GetCommand,
} from "@aws-sdk/lib-dynamodb";
import { S3Client } from "@aws-sdk/client-s3";
import { createPresignedPost } from "@aws-sdk/s3-presigned-post";
import type { APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda";
import { randomUUID } from "crypto";

const CLASSIFY_URL = process.env.CLASSIFY_API_URL; // URL do endpoint classify-and-suggest

const client = new DynamoDBClient({});
const ddb = DynamoDBDocumentClient.from(client);
const s3 = new S3Client({});

const TABLE_NAME      = process.env.TABLE_NAME!;
const DOCUMENT_BUCKET = process.env.DOCUMENT_BUCKET!;

/**
 * api — Handler de CRUD do painel do TriageAI.
 *
 * Faz roteamento manual simples baseado em method + path.
 * Rotas:
 *   GET  /emails                       → listar e-mails do tenant
 *   GET  /emails/{emailId}             → detalhe de um e-mail
 *   POST /emails/{emailId}/approve     → aprovar resposta sugerida
 *   GET  /faq                          → listar FAQ (query: status=draft|active|all)
 *   POST /faq                          → cadastrar item de FAQ (manual, status=active)
 *   PUT  /faq/{faqId}                  → editar pergunta e/ou resposta de um item
 *   GET  /faq/upload-url               → gerar presigned URL para upload de PDF
 *   PATCH|POST /faq/{faqId}/activate   → ativar rascunho gerado por PDF
 *   POST /faq/bulk-activate            → ativar vários rascunhos de uma vez
 *   DELETE /faq/{faqId}                → remover item de FAQ
 */
export const handler = async (
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> => {
  const method = event.httpMethod;
  const path = event.path;
  // Prevenção BOLA/IDOR: Usar o 'sub' (ID do usuário no Cognito) como tenantId para isolamento
  // Fallback para 'default' apenas por segurança caso venha sem claims (embora o Authorizer garanta isso)
  const claims = event.requestContext?.authorizer?.claims;
  const tenantId = claims?.sub || "default";

  try {
    // GET /emails
    if (method === "GET" && path === "/emails") {
      return listEmails(tenantId, event);
    }

    // GET /emails/{emailId}
    if (method === "GET" && path.match(/^\/emails\/[^/]+$/)) {
      const emailId = event.pathParameters?.emailId;
      if (!emailId) return jsonResponse(400, { error: "emailId obrigatório" });
      return getEmail(tenantId, emailId);
    }

    // POST /emails/simulate — injeta e-mails de cenário de teste para demonstração
    // DEVE vir ANTES de POST /emails/{emailId}/approve para não ser mascarado
    if (method === "POST" && path === "/emails/simulate") {
      return simulateEmails(tenantId);
    }

    // DELETE /emails/{emailId}
    if (method === "DELETE" && path.match(/^\/emails\/[^/]+$/)) {
      const emailId = event.pathParameters?.emailId;
      if (!emailId) return jsonResponse(400, { error: "emailId obrigatório" });
      return deleteEmail(tenantId, emailId);
    }

    // POST /emails/{emailId}/approve
    if (method === "POST" && path.match(/^\/emails\/[^/]+\/approve$/)) {
      const emailId = event.pathParameters?.emailId;
      if (!emailId) return jsonResponse(400, { error: "emailId obrigatório" });
      return approveEmail(tenantId, emailId, event);
    }

    // GET /faq/upload-url — deve vir ANTES de GET /faq para não ser mascarado
    if (method === "GET" && path === "/faq/upload-url") {
      return getUploadUrl();
    }

    // POST /faq/bulk-activate — ativar múltiplos rascunhos de uma só vez
    if (method === "POST" && path === "/faq/bulk-activate") {
      return bulkActivateFaq(tenantId, event);
    }

    // GET /faq
    if (method === "GET" && path === "/faq") {
      return listFaq(tenantId, event);
    }

    // POST /faq
    if (method === "POST" && path === "/faq") {
      return createFaq(tenantId, event);
    }

    // PUT /faq/{faqId} — editar pergunta e/ou resposta
    if (method === "PUT" && path.match(/^\/faq\/[^/]+$/) && !path.includes("/activate")) {
      const faqId = event.pathParameters?.faqId;
      if (!faqId) return jsonResponse(400, { error: "faqId obrigatório" });
      return updateFaq(tenantId, faqId, event);
    }

    // PATCH ou POST /faq/{faqId}/activate
    if ((method === "PATCH" || method === "POST") && path.match(/^\/faq\/[^/]+\/activate$/)) {
      const faqId = event.pathParameters?.faqId;
      if (!faqId) return jsonResponse(400, { error: "faqId obrigatório" });
      return activateFaq(tenantId, faqId);
    }

    // DELETE /faq/{faqId}
    if (method === "DELETE" && path.match(/^\/faq\/[^/]+$/)) {
      const faqId = event.pathParameters?.faqId;
      if (!faqId) return jsonResponse(400, { error: "faqId obrigatório" });
      return deleteFaq(tenantId, faqId);
    }

    return jsonResponse(404, { error: "Rota não encontrada" });
  } catch (err) {
    console.error("Erro na API:", err);
    return jsonResponse(500, { error: "Erro interno." });
  }
};

/** Lista e-mails do tenant, mais recentes primeiro, com paginação segura (Reliability) */
async function listEmails(tenantId: string, event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  const cursor = event.queryStringParameters?.cursor;
  const limit = Math.min(Math.max(parseInt(event.queryStringParameters?.limit || "50", 10), 1), 100);

  const params: any = {
    TableName: TABLE_NAME,
    KeyConditionExpression: "pk = :pk AND begins_with(sk, :skPrefix)",
    ExpressionAttributeValues: {
      ":pk": `TENANT#${tenantId}`,
      ":skPrefix": "TICKET#",
    },
    ScanIndexForward: false, // Mais recentes primeiro
    Limit: limit,
  };

  if (cursor) {
    try {
      params.ExclusiveStartKey = JSON.parse(Buffer.from(cursor, "base64").toString("utf8"));
    } catch (e) {
      console.warn("Cursor de paginação inválido descartado.");
    }
  }

  const result = await ddb.send(new QueryCommand(params));
  
  const nextCursor = result.LastEvaluatedKey 
    ? Buffer.from(JSON.stringify(result.LastEvaluatedKey)).toString("base64") 
    : null;

  return jsonResponse(200, {
    emails: (result.Items || []).map(formatEmail),
    count: result.Count || 0,
    nextCursor,
  }, event);
}

/** Busca um e-mail específico do tenant */
async function getEmail(tenantId: string, emailId: string): Promise<APIGatewayProxyResult> {
  const result = await ddb.send(
    new QueryCommand({
      TableName: TABLE_NAME,
      KeyConditionExpression: "pk = :pk AND begins_with(sk, :skPrefix)",
      FilterExpression: "id = :id",
      ExpressionAttributeValues: {
        ":pk": `TENANT#${tenantId}`,
        ":skPrefix": "TICKET#",
        ":id": emailId,
      },
    })
  );

  const item = result.Items?.[0];
  if (!item) return jsonResponse(404, { error: "E-mail não encontrado" });
  return jsonResponse(200, formatEmail(item));
}

/** Aprova uma resposta sugerida (stub de dispatch no protótipo) */
async function approveEmail(
  tenantId: string,
  emailId: string,
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  const body = parseBody(event);
  if (!body) {
    return jsonResponse(400, { error: "JSON inválido" });
  }

  const result = await ddb.send(
    new QueryCommand({
      TableName: TABLE_NAME,
      KeyConditionExpression: "pk = :pk AND begins_with(sk, :skPrefix)",
      FilterExpression: "id = :id",
      ExpressionAttributeValues: {
        ":pk": `TENANT#${tenantId}`,
        ":skPrefix": "TICKET#",
        ":id": emailId,
      },
    })
  );

  const item = result.Items?.[0];
  if (!item) return jsonResponse(404, { error: "E-mail não encontrado" });

  const resposta_final = body.resposta_final || item.resposta_sugerida;
  if (!resposta_final) {
    return jsonResponse(400, { error: "resposta_final obrigatória" });
  }

  await ddb.send(
    new UpdateCommand({
      TableName: TABLE_NAME,
      Key: { pk: item.pk, sk: item.sk },
      UpdateExpression: "SET #s = :approved, resposta_final = :resposta, approvedAt = :now",
      ExpressionAttributeNames: { "#s": "status" },
      ExpressionAttributeValues: {
        ":approved": "approved",
        ":resposta": resposta_final,
        ":now": new Date().toISOString(),
      },
    })
  );

  // --- DISPATCHER STUB (Protótipo) ---
  // Em produção, este ponto despacha para o conector de origem (Zendesk API, Gmail API ou EventBridge/SES).
  console.log(`[DISPATCH][STUB] Ticket ${emailId} aprovado para origem=${item.source || "API"}`);

  return jsonResponse(200, {
    emailId,
    status: "approved",
    source: item.source,
    message: "Resposta aprovada com sucesso.",
  });
}

/** Descarta (exclui) um email que está fora do escopo ou que não precisa de resposta */
async function deleteEmail(tenantId: string, emailId: string): Promise<APIGatewayProxyResult> {
  const result = await ddb.send(
    new QueryCommand({
      TableName: TABLE_NAME,
      KeyConditionExpression: "pk = :pk AND begins_with(sk, :skPrefix)",
      FilterExpression: "id = :id",
      ExpressionAttributeValues: {
        ":pk": `TENANT#${tenantId}`,
        ":skPrefix": "TICKET#",
        ":id": emailId,
      },
    })
  );

  const item = result.Items?.[0];
  if (!item) return jsonResponse(404, { error: "E-mail não encontrado" });

  await ddb.send(
    new DeleteCommand({
      TableName: TABLE_NAME,
      Key: {
        pk: item.pk,
        sk: item.sk,
      },
    })
  );

  return jsonResponse(200, { message: "Mensagem descartada com sucesso." });
}

/** Lista itens de FAQ do tenant, com filtro opcional por status e paginação */
async function listFaq(
  tenantId: string,
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  const statusFilter = event.queryStringParameters?.status;
  const cursor = event.queryStringParameters?.cursor;
  const limit = Math.min(Math.max(parseInt(event.queryStringParameters?.limit || "50", 10), 1), 100);

  const params: any = {
    TableName: TABLE_NAME,
    KeyConditionExpression: "pk = :pk AND begins_with(sk, :skPrefix)",
    ExpressionAttributeValues: {
      ":pk": `TENANT#${tenantId}`,
      ":skPrefix": "FAQ#",
    },
    Limit: limit,
  };

  if (statusFilter && statusFilter !== "all") {
    params.FilterExpression = "#s = :statusVal";
    params.ExpressionAttributeNames = { "#s": "status" };
    params.ExpressionAttributeValues[":statusVal"] = statusFilter;
  }

  if (cursor) {
    try {
      params.ExclusiveStartKey = JSON.parse(Buffer.from(cursor, "base64").toString("utf8"));
    } catch (e) {
      console.warn("Cursor de paginação de FAQ inválido.");
    }
  }

  const result = await ddb.send(new QueryCommand(params));

  const nextCursor = result.LastEvaluatedKey 
    ? Buffer.from(JSON.stringify(result.LastEvaluatedKey)).toString("base64") 
    : null;

  return jsonResponse(200, {
    faq: result.Items || [],
    count: result.Count || 0,
    nextCursor,
  }, event);
}

/** Cadastra novo item de FAQ manualmente (sempre ativo) */
async function createFaq(
  tenantId: string,
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  const body = parseBody(event);
  if (!body) {
    return jsonResponse(400, { error: "JSON inválido" });
  }

  if (!body.question || !body.answer) {
    return jsonResponse(400, {
      error: "Campos obrigatórios: question, answer",
    });
  }

  const faqId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  await ddb.send(
    new PutCommand({
      TableName: TABLE_NAME,
      Item: {
        pk: `TENANT#${tenantId}`,
        sk: `FAQ#${faqId}`,
        entityType: "FAQ",
        faqId,
        question: body.question,
        answer: body.answer,
        // Inserção manual: vai direto para ativo
        status: "active",
        source: "manual",
        createdAt: new Date().toISOString(),
      },
    })
  );

  return jsonResponse(201, {
    faqId,
    message: "FAQ cadastrada com sucesso.",
  });
}

/**
 * Edita a pergunta e/ou resposta de um item de FAQ existente.
 * Aceita edição de itens ativos e de rascunhos.
 */
async function updateFaq(
  tenantId: string,
  faqId: string,
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  let body: any = {};
  try {
    body = JSON.parse(event.body || "{}");
  } catch {
    return jsonResponse(400, { error: "JSON inválido" });
  }

  if (!body.question && !body.answer) {
    return jsonResponse(400, { error: "Informe ao menos question ou answer para atualizar." });
  }

  // Verificar existência antes de atualizar
  const existing = await ddb.send(
    new QueryCommand({
      TableName: TABLE_NAME,
      KeyConditionExpression: "pk = :pk AND sk = :sk",
      ExpressionAttributeValues: {
        ":pk": `TENANT#${tenantId}`,
        ":sk": `FAQ#${faqId}`,
      },
    })
  );

  const item = existing.Items?.[0];
  if (!item) return jsonResponse(404, { error: "FAQ não encontrado" });

  const updateParts: string[] = [];
  const names: Record<string, string> = {};
  const values: Record<string, any> = { ":updatedAt": new Date().toISOString() };

  if (body.question) {
    updateParts.push("question = :q");
    values[":q"] = body.question;
  }
  if (body.answer) {
    updateParts.push("answer = :a");
    values[":a"] = body.answer;
  }
  updateParts.push("updatedAt = :updatedAt");

  await ddb.send(
    new UpdateCommand({
      TableName: TABLE_NAME,
      Key: { pk: item.pk, sk: item.sk },
      UpdateExpression: `SET ${updateParts.join(", ")}`,
      ExpressionAttributeValues: values,
      ...(Object.keys(names).length ? { ExpressionAttributeNames: names } : {}),
    })
  );

  return jsonResponse(200, { faqId, message: "FAQ atualizado com sucesso." });
}

/**
 * Gera uma presigned POST policy para upload direto de PDF ao S3.
 * Validade de 5 minutos. Restringe o tamanho (max 10MB) e Content-Type no S3 Edge.
 */
async function getUploadUrl(): Promise<APIGatewayProxyResult> {
  const fileId  = randomUUID();
  const key     = `uploads/${fileId}.pdf`;

  const { url, fields } = await createPresignedPost(s3, {
    Bucket: DOCUMENT_BUCKET,
    Key: key,
    Conditions: [
      ["content-length-range", 1, 10 * 1024 * 1024], // Min 1 byte, Max 10MB
      ["eq", "$Content-Type", "application/pdf"],
    ],
    Fields: {
      "Content-Type": "application/pdf",
    },
    Expires: 300, // 5 min
  });

  return jsonResponse(200, { url, fields, key, expiresIn: 300 });
}

/** Ativa um rascunho de FAQ gerado por PDF */
async function activateFaq(
  tenantId: string,
  faqId: string
): Promise<APIGatewayProxyResult> {
  // Buscar o item pelo faqId
  const result = await ddb.send(
    new QueryCommand({
      TableName: TABLE_NAME,
      KeyConditionExpression: "pk = :pk AND sk = :sk",
      ExpressionAttributeValues: {
        ":pk": `TENANT#${tenantId}`,
        ":sk": `FAQ#${faqId}`,
      },
    })
  );

  const item = result.Items?.[0];
  if (!item) return jsonResponse(404, { error: "FAQ não encontrado" });
  if (item.status === "active") {
    return jsonResponse(200, { faqId, message: "Já está ativo." });
  }

  await ddb.send(
    new UpdateCommand({
      TableName: TABLE_NAME,
      Key: { pk: item.pk, sk: item.sk },
      UpdateExpression: "SET #s = :active, activatedAt = :now",
      ExpressionAttributeNames: { "#s": "status" },
      ExpressionAttributeValues: {
        ":active": "active",
        ":now": new Date().toISOString(),
      },
    })
  );

  return jsonResponse(200, { faqId, status: "active", message: "FAQ ativado." });
}

/**
 * Ativa múltiplos rascunhos de uma só vez.
 * Body: { faqIds: string[] }
 * Útil para revisar um batch de itens gerados por PDF.
 */
async function bulkActivateFaq(
  tenantId: string,
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  const body = parseBody(event);
  if (!body) {
    return jsonResponse(400, { error: "JSON inválido" });
  }

  const faqIds: string[] = body.faqIds;
  if (!Array.isArray(faqIds) || faqIds.length === 0) {
    return jsonResponse(400, { error: "faqIds deve ser um array não vazio." });
  }
  if (faqIds.length > 500) {
    return jsonResponse(400, { error: "Máximo de 500 itens por operação." });
  }

  const now = new Date().toISOString();
  const results = await Promise.allSettled(
    faqIds.map((faqId) =>
      ddb.send(
        new UpdateCommand({
          TableName: TABLE_NAME,
          Key: { pk: `TENANT#${tenantId}`, sk: `FAQ#${faqId}` },
          UpdateExpression: "SET #s = :active, activatedAt = :now",
          ExpressionAttributeNames: { "#s": "status" },
          ExpressionAttributeValues: { ":active": "active", ":now": now },
        })
      )
    )
  );

  const failed = faqIds.filter((_, i) => results[i].status === "rejected");
  const activated = faqIds.length - failed.length;

  return jsonResponse(200, {
    activated,
    failed: failed.length,
    message: `${activated} item(ns) ativado(s) com sucesso.`,
  });
}

/** Remove permanentemente um item de FAQ */
async function deleteFaq(
  tenantId: string,
  faqId: string
): Promise<APIGatewayProxyResult> {
  const result = await ddb.send(
    new QueryCommand({
      TableName: TABLE_NAME,
      KeyConditionExpression: "pk = :pk AND sk = :sk",
      ExpressionAttributeValues: {
        ":pk": `TENANT#${tenantId}`,
        ":sk": `FAQ#${faqId}`,
      },
    })
  );

  const item = result.Items?.[0];
  if (!item) return jsonResponse(404, { error: "FAQ não encontrado" });

  await ddb.send(
    new DeleteCommand({
      TableName: TABLE_NAME,
      Key: { pk: item.pk, sk: item.sk },
    })
  );

  return jsonResponse(200, { faqId, message: "FAQ removido." });
}

/** Formata item do DynamoDB para retorno na API */
function formatEmail(item: any) {
  return {
    emailId: item.id || item.emailId,
    source: item.source || "API",
    sourceId: item.sourceId || null,
    from: item.author || item.from,
    subject: item.subject,
    body: item.body,
    status: item.status,
    urgencia: item.urgencia,
    categoria: item.categoria,
    resposta_sugerida: item.resposta_sugerida,
    confianca: item.confianca,
    resposta_final: item.resposta_final,
    // Campos enriquecidos pelo classify-and-suggest (v2)
    sentimento: item.sentimento,
    nome_cliente: item.nome_cliente,
    churn_risk: item.churn_risk ?? false,
    acao_recomendada: item.acao_recomendada,
    receivedAt: item.receivedAt,
    classifiedAt: item.classifiedAt,
    approvedAt: item.approvedAt,
  };
}

/**
 * Injeta 4 e-mails de cenário de teste realistas e os classifica via Bedrock.
 * Usado para demonstração de ponta a ponta do protótipo.
 * Decisão técnica: a classificação é disparada via HTTP para o endpoint
 * /emails/{id}/classify (que invoca o Lambda classify-and-suggest) para
 * reutilizar a lógica de negócio sem duplicação.
 */
async function simulateEmails(tenantId: string): Promise<APIGatewayProxyResult> {
  const CENARIOS = [
    {
      author: "marcos.silva@gmail.com",
      subject: "Sem internet desde a chuva de ontem!",
      body: `Oi, meu nome é Marcos. Estou sem internet na Rua das Flores desde a chuva de ontem à noite. 
Já tentei reiniciar o roteador várias vezes e não voltou. Trabalho home office e isso está me prejudicando muito. 
Preciso de uma solução urgente, pois tenho reunião em 2 horas. A luz está piscando em vermelho no aparelho.`,
    },
    {
      author: "ana.souza@hotmail.com",
      subject: "Cobrada em dobro - vou cancelar se não resolverem",
      body: `Bom dia. Me chamo Ana Souza. Recebi cobrança duplicada esse mês no meu cartão de crédito. 
Isso é a segunda vez que acontece! Já liguei no mês passado e prometeram que não ia mais ocorrer. 
Estou muito insatisfeita com o serviço de vocês. Se não resolverem até amanhã vou cancelar o plano 
e registrar reclamação no Procon e Anatel. É inadmissível esse descaso.`,
    },
    {
      author: "pedro.costa@yahoo.com",
      subject: "Como emito segunda via do boleto?",
      body: `Olá, Pedro Costa aqui. Gostaria de saber como posso emitir a segunda via do meu boleto 
de internet para este mês. Não recebi o boleto por e-mail como de costume. 
Se puderem me orientar ficaria agradecido. Obrigado.`,
    },
    {
      author: "julia.ferreira@empresa.com.br",
      subject: "Quero fazer upgrade para o plano empresarial",
      body: `Boa tarde, sou a Júlia da Ferreira Consultoria LTDA. Atualmente tenho o plano residencial 
de 300 Mbps, mas estamos crescendo e precisamos de um plano mais robusto com IP fixo e suporte prioritário. 
Gostaria de entender as opções do plano Empresarial, prazos de migração e se há necessidade de 
troca de equipamento. Aguardo retorno.`,
    },
  ];

  const now = new Date();
  const created: string[] = [];
  const classified: string[] = [];
  const errors: string[] = [];

  // 1. Inserir todos os tickets no DynamoDB
  for (const cenario of CENARIOS) {
    const emailId = randomUUID();
    const timestamp = new Date(now.getTime() - Math.floor(Math.random() * 3600000)).toISOString();

    await ddb.send(
      new PutCommand({
        TableName: TABLE_NAME,
        Item: {
          pk: `TENANT#${tenantId}`,
          sk: `TICKET#${timestamp}#${emailId}`,
          entityType: "TICKET",
          id: emailId,
          author: cenario.author,
          subject: cenario.subject,
          body: cenario.body,
          status: "pending",
          source: "SIMULATE",
          receivedAt: timestamp,
        },
      })
    );
    created.push(emailId);
  }

  console.log(`[SIMULATE] ${created.length} tickets criados. Classificando com Bedrock...`);

  // 2. Classificar cada ticket via Lambda classify-and-suggest (HTTP)
  if (CLASSIFY_URL) {
    for (const emailId of created) {
      try {
        const res = await fetch(`${CLASSIFY_URL}/emails/${emailId}/classify`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
        });
        if (res.ok) {
          classified.push(emailId);
          console.log(`[SIMULATE] Classificado: ${emailId}`);
        } else {
          errors.push(emailId);
          console.warn(`[SIMULATE] Falha ao classificar ${emailId}: ${res.status}`);
        }
      } catch (err) {
        errors.push(emailId);
        console.error(`[SIMULATE] Erro ao classificar ${emailId}:`, err);
      }
    }
  } else {
    console.warn("[SIMULATE] CLASSIFY_API_URL não configurado — tickets criados sem classificação automática.");
  }

  return jsonResponse(200, {
    message: `${created.length} cenários de teste gerados.`,
    created: created.length,
    classified: classified.length,
    pending_classification: errors.length,
    emailIds: created,
  });
}

/** Retorna a resposta JSON com CORS restrito a origens explicitamente permitidas */
function jsonResponse(statusCode: number, body: any, event?: APIGatewayProxyEvent): APIGatewayProxyResult {
  const allowedOrigins = (process.env.ALLOWED_ORIGINS || "http://localhost:3000")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
  const origin = event?.headers?.origin || event?.headers?.Origin || "";
  const allowOrigin = allowedOrigins.includes(origin) ? origin : allowedOrigins[0];

  return {
    statusCode,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": allowOrigin,
      "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type,Authorization",
    },
    body: JSON.stringify(body),
  };
}

function parseBody(event: APIGatewayProxyEvent) {
  if (!event.body) return {};
  try {
    let raw = event.body;
    if (event.isBase64Encoded) {
      raw = Buffer.from(raw, "base64").toString("utf8");
    }
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
