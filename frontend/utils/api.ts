const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

/**
 * Lê o cookie 'triageai_session' diretamente do cliente,
 * extrai o accessToken/idToken e anexa no Header Authorization
 * para chamadas seguras ao API Gateway da AWS.
 */
function getSessionToken(): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp("(^| )triageai_session=([^;]+)"));
  if (match) {
    try {
      const session = JSON.parse(decodeURIComponent(match[2]));
      return session.idToken || session.accessToken || null;
    } catch (e) {
      console.error("Failed to parse session cookie", e);
    }
  }
  return null;
}

export async function fetchApi(endpoint: string, options: RequestInit = {}): Promise<Response> {
  const token = getSessionToken();
  
  const headers = new Headers(options.headers || {});
  
  // Garantir que JSON é o padrão
  if (!headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  // Anexar o token se estiver autenticado
  if (token) {
    headers.set("Authorization", token);
  } else {
    console.warn("fetchApi: No session token found. API Gateway will likely reject this request with 401.");
  }

  const url = endpoint.startsWith("http") ? endpoint : `${API_URL}${endpoint}`;

  return fetch(url, {
    ...options,
    headers,
  });
}
