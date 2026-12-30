import { API_BASE_URL, getApiConfigurationHint, IS_API_CONFIGURED } from '../config/env';
import { clearSessionToken, getSessionToken } from './storage';

export class ApiError extends Error {
  status: number;
  code?: string;
  data?: Record<string, unknown> | null;

  constructor(
    message: string,
    status: number,
    code?: string,
    data?: Record<string, unknown> | null
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { tokenOverride?: string | null; skipAuth?: boolean } = {}
): Promise<T> {
  if (!IS_API_CONFIGURED) {
    throw new ApiError(
      `Alamat API belum dikonfigurasi. ${getApiConfigurationHint()}`,
      0,
      'API_NOT_CONFIGURED'
    );
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-SIPKD-Client': 'mobile',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  if (!options.skipAuth) {
    const token = options.tokenOverride ?? (await getSessionToken());
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  const url = `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError(
      'Tidak dapat terhubung ke server SIPKD. Periksa jaringan Wi-Fi/seluler dan alamat API pada konfigurasi .env.',
      0,
      'NETWORK_ERROR'
    );
  }

  let payload: unknown = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    if (response.status === 401 && !options.skipAuth) {
      await clearSessionToken().catch(() => undefined);
    }
    const errObj = payload as Record<string, unknown> | null;
    throw new ApiError(
      (typeof errObj?.message === 'string' && errObj.message) ||
        `Permintaan gagal (kode ${response.status}).`,
      response.status,
      typeof errObj?.error === 'string' ? errObj.error : undefined,
      errObj
    );
  }

  return payload as T;
}
