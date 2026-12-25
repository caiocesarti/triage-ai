import * as cdk from "aws-cdk-lib";
import * as dynamodb from "aws-cdk-lib/aws-dynamodb";
import * as s3 from "aws-cdk-lib/aws-s3";
import * as sqs from "aws-cdk-lib/aws-sqs";
import * as s3n from "aws-cdk-lib/aws-s3-notifications";
import { Construct } from "constructs";

/**
 * DataStack — DynamoDB single-table design para o TriageAI.
 *
 * Padrão de chaves (Single-Table Design):
 *   PK: TENANT#<id>   SK: PROFILE               → perfil do tenant
 *   PK: TENANT#<id>   SK: TICKET#<ts>#<id>      → ticket/e-mail recebido
 *   PK: TENANT#<id>   SK: FAQ#<faqId>           → item de FAQ
 *
 * GSI gsi-status: permite consultar e-mails por status (pending/classified/approved/sent)
 * sem fazer table scan.
 */
export class DataStack extends cdk.Stack {
  public readonly table: dynamodb.Table;
  public readonly documentBucket: s3.Bucket;
  public readonly faqQueue: sqs.Queue;

  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    this.table = new dynamodb.Table(this, "TriageAiTable", {
      tableName: "triageai-main",
      partitionKey: { name: "pk", type: dynamodb.AttributeType.STRING },
      sortKey: { name: "sk", type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST, // Sem custo fixo em laboratório
      removalPolicy: cdk.RemovalPolicy.DESTROY, // FinOps — cleanup completo
    });

    // GSI para consultar e-mails por status sem scan
    this.table.addGlobalSecondaryIndex({
      indexName: "gsi-status",
      partitionKey: { name: "pk", type: dynamodb.AttributeType.STRING },
      sortKey: { name: "status", type: dynamodb.AttributeType.STRING },
      projectionType: dynamodb.ProjectionType.ALL,
    });

    const allowedOrigins = ["http://localhost:3000"];
    if (process.env.FRONTEND_URL) {
      allowedOrigins.push(process.env.FRONTEND_URL);
    }

    // ---------------------------------------------------------------------------
    // S3 Bucket — armazenamento de documentos para FAQ
    // ---------------------------------------------------------------------------
    this.documentBucket = new s3.Bucket(this, "DocumentBucket", {
      // Nome com account ID para garantir unicidade global
      bucketName: `triageai-documents-${this.account}`,
      // Segurança: nenhum acesso público — upload apenas via presigned POST
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true, // Rejeita conexões HTTP
      versioned: false, // Desnecessário para laboratório
      // Lifecycle: documentos processados são removidos após 30 dias
      lifecycleRules: [
        {
          id: "expire-processed-uploads",
          prefix: "uploads/",
          expiration: cdk.Duration.days(30),
          enabled: true,
        },
      ],
      cors: [
        {
          allowedMethods: [s3.HttpMethods.POST, s3.HttpMethods.PUT],
          allowedOrigins,
          allowedHeaders: ["*"],
          maxAge: 3000,
        },
      ],
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: true, // FinOps — facilita cleanup completo
    });

    // ---------------------------------------------------------------------------
    // SQS — fila de processamento de FAQ (desacopla S3 event do Lambda)
    // ---------------------------------------------------------------------------

    // Dead Letter Queue: após 3 falhas, a mensagem vai aqui para diagnóstico
    const faqDlq = new sqs.Queue(this, "FaqProcessingDlq", {
      queueName: "triageai-faq-processing-dlq",
      retentionPeriod: cdk.Duration.days(14),
      enforceSSL: true,
    });

    this.faqQueue = new sqs.Queue(this, "FaqProcessingQueue", {
      queueName: "triageai-faq-processing",
      // visibilityTimeout deve ser >= timeout do Lambda processador (5 min)
      visibilityTimeout: cdk.Duration.minutes(6),
      enforceSSL: true,
      deadLetterQueue: {
        queue: faqDlq,
        maxReceiveCount: 3, // 3 tentativas antes de ir para DLQ
      },
    });

    // S3 Event Notification: novos uploads no prefixo uploads/ → SQS
    this.documentBucket.addEventNotification(
      s3.EventType.OBJECT_CREATED,
      new s3n.SqsDestination(this.faqQueue),
      { prefix: "uploads/", suffix: ".pdf" }
    );

    // ---------------------------------------------------------------------------
    // Outputs
    // ---------------------------------------------------------------------------

    new cdk.CfnOutput(this, "TableName", {
      value: this.table.tableName,
      exportName: "TriageAiTableName",
    });

    new cdk.CfnOutput(this, "TableArn", {
      value: this.table.tableArn,
      exportName: "TriageAiTableArn",
    });

    new cdk.CfnOutput(this, "DocumentBucketName", {
      value: this.documentBucket.bucketName,
      exportName: "TriageAiDocumentBucketName",
    });

    new cdk.CfnOutput(this, "FaqQueueUrl", {
      value: this.faqQueue.queueUrl,
    });
  }
}
