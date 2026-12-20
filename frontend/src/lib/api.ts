const TOKEN_STORAGE_KEY = 'iblos_access_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(path, { ...init, headers });
  const text = await response.text();
  const data = text ? (JSON.parse(text) as unknown) : undefined;

  if (!response.ok) {
    const errPayload = data as
      | {
          message?: string;
          detail?: string;
          error?: string;
          errors?: Array<{ field: string; message: string }>;
        }
      | undefined;
    const fieldSummary = errPayload?.errors?.length
      ? ` (${errPayload.errors.map((e) => `${e.field}: ${e.message}`).join('; ')})`
      : '';
    throw new Error(
      `${errPayload?.detail ?? errPayload?.message ?? errPayload?.error ?? `HTTP ${response.status}`}${fieldSummary}`,
    );
  }

  return data as T;
}
