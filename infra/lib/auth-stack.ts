import * as cdk from "aws-cdk-lib";
import * as cognito from "aws-cdk-lib/aws-cognito";
import { Construct } from "constructs";

/**
 * AuthStack — Cognito User Pool para autenticação do painel do TriageAI.
 *
 * Decisão: usar sign-in por e-mail (caso de uso B2B, cada operador
 * tem e-mail corporativo). Password policy simplificada para protótipo.
 */
export class AuthStack extends cdk.Stack {
  public readonly userPool: cognito.UserPool;
  public readonly userPoolClient: cognito.UserPoolClient;

  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    this.userPool = new cognito.UserPool(this, "TriageAiUserPool", {
      userPoolName: "triageai-user-pool",
      selfSignUpEnabled: false, // Apenas admins criam contas (B2B)
      signInAliases: { email: true },
      autoVerify: { email: true },
      passwordPolicy: {
        minLength: 8,
        requireLowercase: true,
        requireUppercase: true,
        requireDigits: true,
        requireSymbols: false,
      },
      accountRecovery: cognito.AccountRecovery.EMAIL_ONLY,
      removalPolicy: cdk.RemovalPolicy.DESTROY, // FinOps — facilita cleanup completo
    });

    this.userPoolClient = this.userPool.addClient("TriageAiWebClient", {
      userPoolClientName: "triageai-web-client",
      authFlows: {
        userPassword: true, // SRP recomendado em produção; simplificado no protótipo
        userSrp: true,
      },
      preventUserExistenceErrors: true,
    });

    // Outputs para uso no frontend e em outras stacks
    new cdk.CfnOutput(this, "UserPoolId", {
      value: this.userPool.userPoolId,
      exportName: "TriageAiUserPoolId",
    });

    new cdk.CfnOutput(this, "UserPoolClientId", {
      value: this.userPoolClient.userPoolClientId,
      exportName: "TriageAiUserPoolClientId",
    });
  }
}
