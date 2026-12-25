import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand } from "@aws-sdk/lib-dynamodb";
import { SecretsManagerClient, GetSecretValueCommand } from "@aws-sdk/client-secrets-manager";
import type { APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda";
import { timingSafeEqual } from "crypto";

const client = new DynamoDBClient({});
const ddb = DynamoDBDocumentClient.from(client);
const smClient = new SecretsManagerClient({});

const TABLE_NAME = process.env.TABLE_NAME!;
const WEBHOOK_SECRET_NAME = process.env.WEBHOOK_SECRET_NAME!;

let cachedSecret: string | null = null;

async function getWebhookSecret(): Promise<string> {
  if (cachedSecret) return cachedSecret;
  try {
    const response = await smClient.send(
      new GetSecretValueCommand({ SecretId: WEBHOOK_SECRET_NAME })
    );
    cachedSecret = response.SecretString || "";
    return cachedSecret;
  } catch (err) {
    console.error("Erro ao buscar secret no Secrets Manager:", err);
    throw err;
  }
}

function isAuthorized(authHeader: string | undefined, expectedToken: string): boolean {
  if (!authHeader || !expectedToken) return false;
  const providedBuf = Buffer.from(authHeader, "utf8");
  const expectedBuf = Buffer.from(`Bearer ${expectedToken}`, "utf8");
  if (providedBuf.length !== expectedBuf.length) return false;
  return timingSafeEqual(providedBuf, expectedBuf);
}

/**
 * webhook-ingest (antigo email-ingest)
 * Recebe payloads via HTTP POST, normaliza para o formato TriageTicket e salva no DynamoDB.
 *
 * Corpo esperado:
 * {
 *   "source": "ZENDESK" | "GMAIL" | "API" (default: "API"),
 *   "sourceId": "id do sistema origem",
 *   "from": "cliente@example.com",
 *   "subject": "Problema com cobrança",
 *   "body": "Texto do e-mail...",
 *   "tenantId": "default" (opcional, usa "default" se não informado)
 * }
 */
const corsHeaders = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type,Authorization,x-api-key",
};

export const handler = async (
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> => {
  if (event.httpMethod === "OPTIONS") {
    return {
      statusCode: 200,
      headers: corsHeaders,
      body: "",
    };
  }

  // Validação de Autenticação (Security via Secrets Manager)
  const authHeader = event.headers.Authorization || event.headers.authorization;
  
  let expectedToken: string;
  try {
    expectedToken = await getWebhookSecret();
  } catch (err) {
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: "Internal Server Error: Failed to fetch auth config." }),
    };
  }

  if (!isAuthorized(authHeader, expectedToken)) {
    console.warn("Tentativa de acesso não autorizada ao webhook.");
    return {
      statusCode: 401,
      headers: corsHeaders,
      body: JSON.stringify({ error: "Unauthorized. Missing or invalid Bearer token." }),
    };
  }

  try {
    let body;
    try {
      let raw = event.body || "{}";
      if (event.isBase64Encoded) {
        raw = Buffer.from(raw, "base64").toString("utf8");
      }
      body = JSON.parse(raw);
    } catch {
      body = {};
    }

    if (!body.from || !body.subject || !body.body) {
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({
          error: "Campos obrigatórios: from, subject, body",
        }),
      };
    }

    // Validação estrita de formato de e-mail (Security)
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(body.from)) {
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({ error: "Formato de e-mail inválido no campo 'from'." }),
      };
    }

    // Sanitização e limitação de payload (Reliability & Security)
    const safeSubject = String(body.subject).slice(0, 250); // Limita tamanho do subject
    const safeBody = String(body.body).slice(0, 4000); // Limita payload do Bedrock

    const tenantId = String(body.tenantId || "default").slice(0, 50);
    const now = new Date();
    const timestamp = now.toISOString();
    
    // Se o webhook parceiro não enviar sourceId, geramos um ID interno
    const internalId = `${now.getTime()}-${Math.random().toString(36).slice(2, 8)}`;
    const source = body.source || "API";
    const sourceId = body.sourceId || internalId;

    const item = {
      pk: `TENANT#${tenantId}`,
      sk: `TICKET#${timestamp}#${internalId}`,
      entityType: "TICKET",
      id: internalId,
      source,
      sourceId,
      author: body.from, // Normalizamos 'from' para 'author'
      subject: safeSubject,
      body: safeBody,
      status: "pending",
      receivedAt: timestamp,
      tenantId,
    };

    await ddb.send(
      new PutCommand({
        TableName: TABLE_NAME,
        Item: item,
      })
    );

    console.log(`E-mail ingested: ${internalId} for tenant ${tenantId}`);

    return {
      statusCode: 201,
      headers: corsHeaders,
      body: JSON.stringify({
        emailId: internalId,
        status: "pending",
        message: "E-mail recebido e salvo. Aguardando classificação.",
      }),
    };
  } catch (err) {
    console.error("Erro ao processar e-mail:", err);
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: "Erro interno ao processar e-mail." }),
    };
  }
};
