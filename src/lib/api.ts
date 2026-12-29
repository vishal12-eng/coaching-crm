let sessionToken: string | null = null;

export function setApiToken(token: string | null): void {
  sessionToken = token;
}

export function getApiToken(): string | null {
  return sessionToken;
}

export class ApiError extends Error {
  status: number;
  data?: unknown;
  constructor(message: string, status: number, data?: unknown) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (sessionToken) {
    headers.Authorization = `Bearer ${sessionToken}`;
  }
  const response = await fetch(`/api${path}`, {
    ...options,
    headers,
  });
  const text = await response.text();
  let parsed: Record<string, unknown> | null = null;
  if (text) {
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      parsed = null;
    }
  }
  if (!response.ok) {
    const message =
      (parsed && typeof parsed.error === 'string' && parsed.error) ||
      `Request failed (${response.status})`;
    throw new ApiError(message, response.status, parsed);
  }
  return parsed as T;
}
