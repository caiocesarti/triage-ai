import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import { mockClient } from "aws-sdk-client-mock";
import { DynamoDBDocumentClient, PutCommand } from "@aws-sdk/lib-dynamodb";
import { SecretsManagerClient, GetSecretValueCommand } from "@aws-sdk/client-secrets-manager";
import type { APIGatewayProxyEvent } from "aws-lambda";

// Set env vars before importing handler
process.env.TABLE_NAME = "MockTable";
process.env.WEBHOOK_SECRET_NAME = "MockSecretName";

import { handler } from "./index";

const ddbMock = mockClient(DynamoDBDocumentClient);
const smMock = mockClient(SecretsManagerClient);

describe("email-ingest Lambda", () => {
  const MOCK_SECRET = "super-secret-token";

  beforeEach(() => {
    vi.resetModules();
    
    ddbMock.reset();
    smMock.reset();

    // Configura o mock do Secrets Manager para retornar o token esperado
    smMock.on(GetSecretValueCommand).resolves({
      SecretString: MOCK_SECRET,
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  const createEvent = (
    body: Record<string, any>,
    headers: Record<string, string> = { Authorization: `Bearer ${MOCK_SECRET}` }
  ): APIGatewayProxyEvent => {
    return {
      httpMethod: "POST",
      headers,
      body: JSON.stringify(body),
      isBase64Encoded: false,
    } as any;
  };

  it("should handle OPTIONS requests for CORS", async () => {
    const event = { httpMethod: "OPTIONS", headers: {} } as any;
    const response = await handler(event);
    expect(response.statusCode).toBe(200);
    expect(response.headers?.["Access-Control-Allow-Origin"]).toBe("*");
  });

  it("should return 401 if Authorization header is missing", async () => {
    const event = createEvent({
      from: "test@example.com",
      subject: "Hello",
      body: "World",
    }, {}); // No headers
    const response = await handler(event);
    expect(response.statusCode).toBe(401);
  });

  it("should return 401 if Authorization token is invalid", async () => {
    const event = createEvent({
      from: "test@example.com",
      subject: "Hello",
      body: "World",
    }, { Authorization: "Bearer wrong-token" });
    const response = await handler(event);
    expect(response.statusCode).toBe(401);
  });

  it("should return 400 if required fields are missing", async () => {
    const event = createEvent({
      subject: "Missing from",
      body: "World",
    });
    const response = await handler(event);
    expect(response.statusCode).toBe(400);
    expect(JSON.parse(response.body).error).toMatch(/Campos obrigatórios/);
  });

  it("should return 400 if email format is invalid", async () => {
    const event = createEvent({
      from: "invalid-email-format",
      subject: "Hello",
      body: "World",
    });
    const response = await handler(event);
    expect(response.statusCode).toBe(400);
    expect(JSON.parse(response.body).error).toMatch(/Formato de e-mail inválido/);
  });

  it("should ingest email and return 201 on success", async () => {
    ddbMock.on(PutCommand).resolves({});

    const event = createEvent({
      from: "customer@example.com",
      subject: "Need help with billing",
      body: "I have a question about my last invoice.",
      tenantId: "tenant-123",
      source: "GMAIL"
    });

    const response = await handler(event);
    expect(response.statusCode).toBe(201);
    
    const parsedBody = JSON.parse(response.body);
    expect(parsedBody.emailId).toBeDefined();
    expect(parsedBody.status).toBe("pending");

    // Verifica se o DynamoDB foi chamado com os dados corretos
    const putCalls = ddbMock.commandCalls(PutCommand);
    expect(putCalls.length).toBe(1);
    const putInput = putCalls[0].args[0].input;
    expect(putInput.TableName).toBe("MockTable");
    expect(putInput.Item?.tenantId).toBe("tenant-123");
    expect(putInput.Item?.source).toBe("GMAIL");
    expect(putInput.Item?.author).toBe("customer@example.com");
    expect(putInput.Item?.subject).toBe("Need help with billing");
  });

  it("should truncate long subjects and bodies", async () => {
    ddbMock.on(PutCommand).resolves({});

    const longSubject = "a".repeat(300);
    const longBody = "b".repeat(5000);

    const event = createEvent({
      from: "test@example.com",
      subject: longSubject,
      body: longBody,
    });

    const response = await handler(event);
    expect(response.statusCode).toBe(201);

    const putInput = ddbMock.commandCalls(PutCommand)[0].args[0].input;
    expect(putInput.Item?.subject.length).toBe(250);
    expect(putInput.Item?.body.length).toBe(4000);
  });

  it("should handle internal server errors gracefully", async () => {
    // Simula uma falha no DynamoDB
    ddbMock.on(PutCommand).rejects(new Error("DynamoDB error"));

    const event = createEvent({
      from: "test@example.com",
      subject: "Hello",
      body: "World",
    });

    const response = await handler(event);
    expect(response.statusCode).toBe(500);
    expect(JSON.parse(response.body).error).toMatch(/Erro interno/);
  });
});
