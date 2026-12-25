import * as cdk from "aws-cdk-lib";
import * as apigateway from "aws-cdk-lib/aws-apigateway";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as logs from "aws-cdk-lib/aws-logs";
import * as nodejs from "aws-cdk-lib/aws-lambda-nodejs";
import * as dynamodb from "aws-cdk-lib/aws-dynamodb";
import * as cognito from "aws-cdk-lib/aws-cognito";
import * as iam from "aws-cdk-lib/aws-iam";
import * as s3 from "aws-cdk-lib/aws-s3";
import * as sqs from "aws-cdk-lib/aws-sqs";
import * as secretsmanager from "aws-cdk-lib/aws-secretsmanager";
import * as lambdaEventSources from "aws-cdk-lib/aws-lambda-event-sources";
import * as path from "path";
import { Construct } from "constructs";

interface ApiStackProps extends cdk.StackProps {
  table: dynamodb.Table;
  userPool: cognito.UserPool;
  userPoolClient: cognito.UserPoolClient;
  documentBucket: s3.Bucket;
  faqQueue: sqs.Queue;
}

/**
 * ApiStack — API Gateway REST API + Lambdas para o TriageAI.
 *
 * Rotas:
 *   POST /emails/ingest          → email-ingest (simulação de recebimento)
 *   POST /emails/{emailId}/classify → classify-and-suggest (chama Bedrock)
 *   GET  /emails                 → api (listar e-mails)
 *   GET  /emails/{emailId}       → api (detalhe)
 *   POST /emails/{emailId}/approve → api (aprovar resposta)
 *   GET  /faq                    → api (listar FAQ)
 *   POST /faq                    → api (cadastrar FAQ)
 *
 * IAM: least-privilege — cada Lambda só acessa o que precisa.
 */
export class ApiStack extends cdk.Stack {
  public readonly restApi: apigateway.RestApi;
  public readonly classifyFn: lambda.Function;

  constructor(scope: Construct, id: string, props: ApiStackProps) {
    super(scope, id, props);

    const { table, userPool, userPoolClient, documentBucket, faqQueue } = props;

    // --- Lambdas ---

    // Raiz do monorepo — necessário porque as lambdas ficam em backend/
    // (fora de infra/) e o NodejsFunction exige que entry esteja sob projectRoot
    const monorepoRoot = path.join(__dirname, "../..");

    const allowedOrigins = ["http://localhost:3000"];
    if (process.env.FRONTEND_URL) {
      allowedOrigins.push(process.env.FRONTEND_URL);
    }

    // Bundler config compartilhado
    const lambdaDefaults: Partial<nodejs.NodejsFunctionProps> = {
      runtime: lambda.Runtime.NODEJS_20_X,
      timeout: cdk.Duration.seconds(30),
      memorySize: 256,
      projectRoot: monorepoRoot,
      depsLockFilePath: path.join(monorepoRoot, "infra", "package-lock.json"),
      environment: {
        TABLE_NAME: table.tableName,
        NODE_OPTIONS: "--enable-source-maps",
      },
      bundling: {
        minify: true,
        sourceMap: true,
        target: "node20",
        // Usar esbuild local, não Docker
        forceDockerBundling: false,
        // Apenas clients SDK v3 nativos do runtime Node 20 (mantém @aws-sdk/s3-presigned-post no bundle)
        externalModules: [
          "@aws-sdk/client-dynamodb",
          "@aws-sdk/lib-dynamodb",
          "@aws-sdk/client-s3",
          "@aws-sdk/client-bedrock-runtime",
          "@aws-sdk/client-secrets-manager",
        ],
      },
    };

    const createLogGroup = (idPrefix: string, functionName: string) =>
      new logs.LogGroup(this, `${idPrefix}LogGroup`, {
        logGroupName: `/aws/lambda/${functionName}`,
        retention: logs.RetentionDays.ONE_WEEK,
        removalPolicy: cdk.RemovalPolicy.DESTROY,
      });

    // Secret para o Webhook Ingest
    const webhookSecret = new secretsmanager.Secret(this, "WebhookSecret", {
      secretName: "triageai/webhook-token",
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      generateSecretString: {
        excludePunctuation: true,
        includeSpace: false,
        passwordLength: 32,
      },
    });

    // 1. Email Ingest — recebe payload de webhook, salva no DynamoDB
    const emailIngestFn = new nodejs.NodejsFunction(this, "EmailIngestFn", {
      ...lambdaDefaults,
      functionName: "triageai-email-ingest",
      logGroup: createLogGroup("EmailIngest", "triageai-email-ingest"),
      entry: path.join(__dirname, "../../backend/lambdas/email-ingest/index.ts"),
      handler: "handler",
      environment: {
        ...lambdaDefaults.environment!,
        WEBHOOK_SECRET_NAME: webhookSecret.secretName,
      },
    });

    webhookSecret.grantRead(emailIngestFn);

    // 2. Classify & Suggest — chama Bedrock, classificação + sugestão
    this.classifyFn = new nodejs.NodejsFunction(this, "ClassifyAndSuggestFn", {
      ...lambdaDefaults,
      functionName: "triageai-classify-and-suggest",
      logGroup: createLogGroup("ClassifyAndSuggest", "triageai-classify-and-suggest"),
      entry: path.join(__dirname, "../../backend/lambdas/classify-and-suggest/index.ts"),
      handler: "handler",
      timeout: cdk.Duration.seconds(60), // Bedrock pode levar mais tempo
      memorySize: 512,
      environment: {
        ...lambdaDefaults.environment!,
        BEDROCK_MODEL_ID: "amazon.nova-lite-v1:0",
        BEDROCK_REGION: "us-east-1",
      },
    });

    // 3. API — CRUD do painel (listar, detalhe, aprovar, FAQ, upload-url, simulate)
    const apiFn = new nodejs.NodejsFunction(this, "ApiFn", {
      ...lambdaDefaults,
      functionName: "triageai-api",
      logGroup: createLogGroup("Api", "triageai-api"),
      entry: path.join(__dirname, "../../backend/lambdas/api/index.ts"),
      handler: "handler",
      timeout: cdk.Duration.seconds(60), // simulate classifica 4 e-mails sequencialmente via Bedrock
      environment: {
        ...lambdaDefaults.environment!,
        DOCUMENT_BUCKET: documentBucket.bucketName,
        ALLOWED_ORIGINS: allowedOrigins.join(","),
        // CLASSIFY_API_URL é preenchido após criação do restApi com addEnvironment
      },
    });

    // 4. FAQ Processor — consome SQS, extrai texto de PDF com unpdf e gera Q&A via Bedrock
    const faqProcessorFn = new nodejs.NodejsFunction(this, "FaqProcessorFn", {
      ...lambdaDefaults,
      functionName: "triageai-faq-processor",
      logGroup: createLogGroup("FaqProcessor", "triageai-faq-processor"),
      entry: path.join(__dirname, "../../backend/lambdas/faq-processor/index.ts"),
      handler: "handler",
      timeout: cdk.Duration.minutes(5),
      memorySize: 512,
      environment: {
        ...lambdaDefaults.environment!,
        BEDROCK_MODEL_ID: "amazon.nova-lite-v1:0",
        BEDROCK_REGION: "us-east-1",
      },
    });

    // SQS Event Source — dispara faqProcessorFn ao receber mensagem da fila
    faqProcessorFn.addEventSource(
      new lambdaEventSources.SqsEventSource(faqQueue, {
        batchSize: 1, // Processar um PDF por vez (previsibilidade de custo)
        reportBatchItemFailures: true, // Retenta apenas os itens que falharam
      })
    );

    // --- IAM (least-privilege) ---

    // email-ingest: so PutItem
    table.grant(emailIngestFn, "dynamodb:PutItem");

    // classify-and-suggest: GetItem + UpdateItem + Query (permissão Bedrock concedida em AiStack)
    table.grant(this.classifyFn, "dynamodb:GetItem", "dynamodb:UpdateItem", "dynamodb:Query");

    // api: leitura e escrita geral (CRUD) + gerar presigned POST
    table.grant(
      apiFn,
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
      "dynamodb:Query",
      "dynamodb:DeleteItem"
    );
    // Permite gerar presigned POST — somente no prefixo uploads/
    documentBucket.grantPut(apiFn, "uploads/*");

    // faq-processor: lê S3 (apenas uploads/*), extrai com unpdf e gera Q&A com Bedrock, salva no DynamoDB
    documentBucket.grantRead(faqProcessorFn, "uploads/*");
    table.grant(faqProcessorFn, "dynamodb:PutItem");
    faqProcessorFn.addToRolePolicy(
      new iam.PolicyStatement({
        effect: iam.Effect.ALLOW,
        actions: ["bedrock:InvokeModel"],
        resources: [
          "arn:aws:bedrock:us-east-1::foundation-model/amazon.nova-lite-v1:0",
          `arn:aws:bedrock:us-east-1:${this.account}:inference-profile/us.amazon.nova-lite-v1:0`,
        ],
      })
    );
    // SQS: permissão para consumir a fila
    faqQueue.grantConsumeMessages(faqProcessorFn);

    // --- REST API (V1) ---

    this.restApi = new apigateway.RestApi(this, "TriageAiRestApi", {
      restApiName: "triageai-api",
      deployOptions: {
        stageName: "prod",
        throttlingRateLimit: 10,
        throttlingBurstLimit: 20,
      },
      defaultCorsPreflightOptions: {
        allowOrigins: allowedOrigins,
        allowMethods: apigateway.Cors.ALL_METHODS,
        allowHeaders: ["Content-Type", "Authorization"],
        maxAge: cdk.Duration.hours(1),
      },
    });

    const authorizer = new apigateway.CognitoUserPoolsAuthorizer(this, "TriageAiAuthorizer", {
      cognitoUserPools: [props.userPool],
    });

    const primaryOrigin = allowedOrigins[0];

    // CORS for API Gateway generated responses (e.g. 401 Unauthorized from Authorizer)
    this.restApi.addGatewayResponse("Cors4xx", {
      type: apigateway.ResponseType.DEFAULT_4XX,
      responseHeaders: {
        "Access-Control-Allow-Origin": `'${primaryOrigin}'`,
        "Access-Control-Allow-Headers": "'Content-Type,Authorization'",
        "Access-Control-Allow-Methods": "'GET,POST,PUT,PATCH,DELETE,OPTIONS'",
      },
    });
    this.restApi.addGatewayResponse("Cors5xx", {
      type: apigateway.ResponseType.DEFAULT_5XX,
      responseHeaders: {
        "Access-Control-Allow-Origin": `'${primaryOrigin}'`,
        "Access-Control-Allow-Headers": "'Content-Type,Authorization'",
        "Access-Control-Allow-Methods": "'GET,POST,PUT,PATCH,DELETE,OPTIONS'",
      },
    });

    // Integrações Lambda
    const emailIngestIntegration = new apigateway.LambdaIntegration(emailIngestFn);
    const classifyIntegration = new apigateway.LambdaIntegration(this.classifyFn);
    const apiIntegration = new apigateway.LambdaIntegration(apiFn);

    // Rotas
    const emailsResource = this.restApi.root.addResource("emails");
    emailsResource.addMethod("GET", apiIntegration, { authorizer }); // GET /emails

    const ingestResource = emailsResource.addResource("ingest");
    ingestResource.addMethod("POST", emailIngestIntegration); // POST /emails/ingest (Público via token próprio)

    const simulateResource = emailsResource.addResource("simulate");
    simulateResource.addMethod("POST", apiIntegration, { authorizer }); // POST /emails/simulate

    const emailIdResource = emailsResource.addResource("{emailId}");
    emailIdResource.addMethod("GET", apiIntegration, { authorizer }); // GET /emails/{emailId}
    emailIdResource.addMethod("DELETE", apiIntegration, { authorizer }); // DELETE /emails/{emailId}

    const classifyResource = emailIdResource.addResource("classify");
    classifyResource.addMethod("POST", classifyIntegration, { authorizer }); // POST /emails/{emailId}/classify

    const approveResource = emailIdResource.addResource("approve");
    approveResource.addMethod("POST", apiIntegration, { authorizer }); // POST /emails/{emailId}/approve

    const faqResource = this.restApi.root.addResource("faq");
    faqResource.addMethod("GET", apiIntegration, { authorizer }); // GET /faq
    faqResource.addMethod("POST", apiIntegration, { authorizer }); // POST /faq

    const uploadUrlResource = faqResource.addResource("upload-url");
    uploadUrlResource.addMethod("GET", apiIntegration, { authorizer }); // GET /faq/upload-url

    const bulkActivateResource = faqResource.addResource("bulk-activate");
    bulkActivateResource.addMethod("POST", apiIntegration, { authorizer }); // POST /faq/bulk-activate

    const faqIdResource = faqResource.addResource("{faqId}");
    faqIdResource.addMethod("PUT", apiIntegration, { authorizer }); // PUT /faq/{faqId}
    faqIdResource.addMethod("DELETE", apiIntegration, { authorizer }); // DELETE /faq/{faqId}

    const activateResource = faqIdResource.addResource("activate");
    activateResource.addMethod("PATCH", apiIntegration, { authorizer }); // PATCH /faq/{faqId}/activate
    activateResource.addMethod("POST", apiIntegration, { authorizer }); // POST /faq/{faqId}/activate

    // Variáveis de ambiente dinâmicas da API (quebrando dependência circular)
    apiFn.addEnvironment("CLASSIFY_API_URL", `https://${this.restApi.restApiId}.execute-api.${cdk.Stack.of(this).region}.amazonaws.com/prod`);

    // --- Outputs ---

    new cdk.CfnOutput(this, "ApiUrl", {
      value: this.restApi.url,
      exportName: "TriageAiApiUrl",
    });

    new cdk.CfnOutput(this, "EmailIngestFnArn", {
      value: emailIngestFn.functionArn,
    });

    new cdk.CfnOutput(this, "ClassifyFnArn", {
      value: this.classifyFn.functionArn,
    });
  }
}
