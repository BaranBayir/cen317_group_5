async function readApiError(response: Response): Promise<string> {
  const data = await response.json().catch(() => ({})) as {
    detail?: string;
    title?: string;
    message?: string;
    errors?: Record<string, string[]>;
  };

  const validationMessage = data.errors
    ? Object.values(data.errors).flat().find(Boolean)
    : undefined;

  return data.detail || validationMessage || data.message || data.title ||
    `İşlem başarısız oldu (HTTP ${response.status}).`;
}

async function getCsrfToken(): Promise<string> {
  const response = await fetch("/api/auth/csrf", {
    credentials: "include",
  });

  if (!response.ok) {
    throw new Error(await readApiError(response));
  }

  const data = await response.json() as { requestToken?: string };

  if (!data.requestToken) {
    throw new Error("Güvenlik doğrulama anahtarı alınamadı.");
  }

  return data.requestToken;
}

export async function apiRequest<T>(
  url: string,
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" = "GET",
  body?: unknown
): Promise<T> {
  const headers: Record<string, string> = {};

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  if (method !== "GET") {
    headers["X-CSRF-TOKEN"] = await getCsrfToken();
  }

  const response = await fetch(url, {
    method,
    credentials: "include",
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (!response.ok) {
    throw new Error(await readApiError(response));
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const responseText = await response.text();
  return (responseText ? JSON.parse(responseText) : undefined) as T;
}