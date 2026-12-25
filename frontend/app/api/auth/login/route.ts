import { NextRequest, NextResponse } from "next/server";

const COGNITO_CLIENT_ID = process.env.NEXT_PUBLIC_COGNITO_CLIENT_ID;
const COGNITO_REGION = process.env.NEXT_PUBLIC_AWS_REGION || "sa-east-1";

export async function POST(req: NextRequest) {
  try {
    if (!COGNITO_CLIENT_ID) {
      return NextResponse.json(
        { error: "Cognito Client ID is not configured (set NEXT_PUBLIC_COGNITO_CLIENT_ID)." },
        { status: 500 }
      );
    }

    const { email, password } = await req.json();

    if (!email || !password) {
      return NextResponse.json(
        { error: "E-mail e senha são obrigatórios." },
        { status: 400 }
      );
    }

    const cognitoUrl = `https://cognito-idp.${COGNITO_REGION}.amazonaws.com/`;

    const cognitoRes = await fetch(cognitoUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-amz-json-1.1",
        "X-Amz-Target": "AWSCognitoIdentityProviderService.InitiateAuth",
      },
      body: JSON.stringify({
        AuthFlow: "USER_PASSWORD_AUTH",
        ClientId: COGNITO_CLIENT_ID,
        AuthParameters: {
          USERNAME: email.trim(),
          PASSWORD: password,
        },
      }),
    });

    const data = await cognitoRes.json();

    if (!cognitoRes.ok) {
      const errorType = data.__type || "";
      let message = "Credenciais inválidas. Verifique seu e-mail e senha.";

      if (errorType.includes("UserNotFoundException")) {
        message = "Usuário não encontrado.";
      } else if (errorType.includes("NotAuthorizedException")) {
        message = "Senha incorreta ou usuário não autorizado.";
      }

      return NextResponse.json({ error: message }, { status: 401 });
    }

    const authResult = data.AuthenticationResult;
    const sessionData = {
      email: email.trim(),
      name: email.split("@")[0],
      accessToken: authResult.AccessToken,
      idToken: authResult.IdToken,
    };

    const response = NextResponse.json({
      success: true,
      user: {
        email: sessionData.email,
        name: sessionData.name,
      },
    });

    // Salva o cookie de sessão
    response.cookies.set("triageai_session", JSON.stringify(sessionData), {
      httpOnly: false, // permite leitura no cliente para exibição imediata
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24, // 24 horas
    });

    return response;
  } catch (error: any) {
    console.error("Erro na autenticação com Cognito:", error);
    return NextResponse.json(
      { error: "Erro interno no servidor ao tentar autenticar." },
      { status: 500 }
    );
  }
}
