const SESSION_STORAGE_KEY = 'sipkd_session_token_v1';
const RAW_API_BASE_URL = String(import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');

function resolveApiUrl(path: string): string {
  if (!RAW_API_BASE_URL) return path;
  if (/^https?:\/\//i.test(path)) return path;
  return `${RAW_API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
}

export class ApiError extends Error {
  status: number;
  code: string;
  data?: Record<string, unknown> | null;

  constructor(
    status: number,
    code: string,
    message: string,
    data?: Record<string, unknown> | null
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

export function getStoredSessionToken(): string | null {
  try {
    return (
      window.sessionStorage.getItem(SESSION_STORAGE_KEY) ||
      window.localStorage.getItem(SESSION_STORAGE_KEY)
    );
  } catch {
    return null;
  }
}

export function setStoredSessionToken(token: string, remember: boolean): void {
  try {
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
    window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
    if (remember) {
      window.localStorage.setItem(SESSION_STORAGE_KEY, token);
    } else {
      window.sessionStorage.setItem(SESSION_STORAGE_KEY, token);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function clearStoredSessionToken(): void {
  try {
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
    window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

function buildAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const token = getStoredSessionToken();
  if (!token) {
    throw new ApiError(401, 'NO_SESSION', 'Sesi login belum tersedia.');
  }
  return {
    Authorization: `Bearer ${token}`,
    ...(extra || {}),
  };
}

export async function apiPostPublic<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(resolveApiUrl(path), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : null;
  if (!response.ok) {
    throw new ApiError(
      response.status,
      data?.error || 'REQUEST_FAILED',
      data?.message || `Permintaan gagal (${response.status}).`,
      data
    );
  }
  return data as T;
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
    formData?: FormData;
  } = {}
): Promise<T> {
  const { method = 'GET', body, formData } = options;
  const headers = buildAuthHeaders(formData ? undefined : { 'Content-Type': 'application/json' });

  const response = await fetch(resolveApiUrl(path), {
    method,
    headers,
    body: formData ?? (body !== undefined ? JSON.stringify(body) : undefined),
  });

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok) {
    if (response.status === 401) {
      clearStoredSessionToken();
    }
    throw new ApiError(
      response.status,
      data?.error || 'REQUEST_FAILED',
      data?.message || `Permintaan gagal (${response.status}).`,
      data
    );
  }

  return data as T;
}

/**
 * Fetches binary resources (server-side PDF, Excel, or CSV report exports)
 * using the Bearer session token so tokens are never exposed in URLs.
 */
export async function apiFetchBlob(
  path: string
): Promise<{ blob: Blob; contentType: string; filename?: string }> {
  const headers = buildAuthHeaders();
  const response = await fetch(resolveApiUrl(path), { method: 'GET', headers });

  if (!response.ok) {
    const contentType = response.headers.get('content-type') || '';
    const data = contentType.includes('application/json') ? await response.json() : null;
    throw new ApiError(
      response.status,
      data?.error || 'BLOB_FETCH_FAILED',
      data?.message || 'Gagal memuat berkas dari server.'
    );
  }

  const blob = await response.blob();
  const contentType = response.headers.get('content-type') || blob.type || 'application/octet-stream';
  const disposition = response.headers.get('content-disposition') || '';
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename = match ? decodeURIComponent(match[1]) : undefined;

  return { blob, contentType, filename };
}
