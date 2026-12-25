import * as cdk from "aws-cdk-lib";
import * as iam from "aws-cdk-lib/aws-iam";
import * as lambda from "aws-cdk-lib/aws-lambda";
import { Construct } from "constructs";

interface AiStackProps extends cdk.StackProps {
  classifyFn: lambda.Function;
}

/**
 * AiStack — Permissões de acesso ao Amazon Bedrock para a Lambda de classificação.
 *
 * Decisão de arquitetura: separar as permissões de IA em uma stack própria
 * para reforçar modularidade e princípio de menor privilégio (Least Privilege).
 *
 * Segurança: a permissão é concedida APENAS para bedrock:InvokeModel
 * e APENAS para o modelo específico (Amazon Nova Lite), nunca bedrock:*.
 */
export class AiStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: AiStackProps) {
    super(scope, id, props);

    const { classifyFn } = props;

    // ARN do modelo Bedrock — Amazon Nova Lite em us-east-1
    // Formato: arn:aws:bedrock:<region>::foundation-model/<model-id>
    const modelId = "amazon.nova-lite-v1:0";
    const bedrockModelArn = `arn:aws:bedrock:us-east-1::foundation-model/${modelId}`;
    const bedrockInferenceProfileArn = `arn:aws:bedrock:us-east-1:${this.account}:inference-profile/us.${modelId}`;

    // Conceder permissão à Lambda de classificação — least privilege
    classifyFn.addToRolePolicy(
      new iam.PolicyStatement({
        effect: iam.Effect.ALLOW,
        actions: ["bedrock:InvokeModel"],
        resources: [bedrockModelArn, bedrockInferenceProfileArn],
      })
    );

    new cdk.CfnOutput(this, "BedrockModelId", {
      value: modelId,
      description: "Modelo Bedrock usado para classificação de e-mails",
    });
  }
}
