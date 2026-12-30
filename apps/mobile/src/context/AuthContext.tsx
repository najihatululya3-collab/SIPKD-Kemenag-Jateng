import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { ApiError, apiRequest } from '../services/api';
import { clearSessionToken, getSessionToken, saveSessionToken } from '../services/storage';
import type { AuthUser, MobileAllowedRole } from '../types';

export interface MobileRegistrationStatus {
  id: string;
  name: string;
  nip: string;
  email: string | null;
  unit: string;
  role: string;
  accountStatus: 'menunggu_verifikasi' | 'aktif' | 'ditolak' | 'nonaktif';
  rejectionReason?: string | null;
  createdAt?: string | null;
  verifiedAt?: string | null;
  verifiedByName?: string | null;
}

interface AuthContextValue {
  user: AuthUser | null;
  role: MobileAllowedRole | null;
  loading: boolean;
  login: (
    identifier: string,
    password: string
  ) => Promise<{
    ok: boolean;
    error?: string;
    code?: string;
    rejectionReason?: string | null;
  }>;
  registerPegawai: (input: {
    name: string;
    nip: string;
    email: string;
    phone: string;
    unitKey: 'madrasah' | 'urais' | 'phu' | 'umum';
    password: string;
    confirmPassword: string;
  }) => Promise<{ ok: boolean; message?: string; error?: string }>;
  checkRegistrationStatus: (
    identifier: string,
    password: string
  ) => Promise<{ ok: boolean; status?: MobileRegistrationStatus; error?: string }>;
  logout: () => Promise<void>;
  handleUnauthorized: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const clearAuth = useCallback(async () => {
    await clearSessionToken();
    setUser(null);
  }, []);

  useEffect(() => {
    let active = true;
    const bootstrapSession = async () => {
      try {
        const storedToken = await getSessionToken();
        if (!storedToken) {
          return;
        }
        const res = await apiRequest<{ user: AuthUser }>('/api/auth/me', {
          tokenOverride: storedToken,
        });
        // Pastikan hanya Pegawai dan Satpam yang dapat masuk ke aplikasi mobile
        if (res.user.role !== 'pegawai' && res.user.role !== 'satpam') {
          await clearSessionToken();
          return;
        }
        if (active) {
          setUser(res.user);
        }
      } catch {
        await clearSessionToken();
        if (active) {
          setUser(null);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void bootstrapSession();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (identifier: string, password: string) => {
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({
          username: identifier.trim(),
          password,
          remember: true,
          client: 'mobile',
        }),
      });

      if (res.user.role !== 'pegawai' && res.user.role !== 'satpam') {
        return {
          ok: false,
          error:
            'Aplikasi mobile SIPKD hanya untuk akun Pegawai dan Satpam. Admin dan Super Admin silakan login melalui website.',
        };
      }

      await saveSessionToken(res.token);
      setUser(res.user);
      return { ok: true };
    } catch (err) {
      if (err instanceof ApiError) {
        return {
          ok: false,
          error: err.message,
          code: err.code,
          rejectionReason:
            typeof err.data?.rejectionReason === 'string' ? err.data.rejectionReason : null,
        };
      }
      return { ok: false, error: 'Terjadi kesalahan saat masuk ke SIPKD.' };
    }
  }, []);

  const registerPegawai = useCallback(
    async (input: {
      name: string;
      nip: string;
      email: string;
      phone: string;
      unitKey: 'madrasah' | 'urais' | 'phu' | 'umum';
      password: string;
      confirmPassword: string;
    }) => {
      try {
        const res = await apiRequest<{ ok: boolean; message: string }>('/api/auth/register', {
          method: 'POST',
          skipAuth: true,
          body: JSON.stringify(input),
        });
        return { ok: true, message: res.message };
      } catch (err) {
        if (err instanceof ApiError) {
          return { ok: false, error: err.message };
        }
        return { ok: false, error: 'Gagal mengirim pendaftaran akun Pegawai.' };
      }
    },
    []
  );

  const checkRegistrationStatus = useCallback(async (identifier: string, password: string) => {
    try {
      const res = await apiRequest<{ status: MobileRegistrationStatus }>(
        '/api/auth/registration-status',
        {
          method: 'POST',
          skipAuth: true,
          body: JSON.stringify({ identifier: identifier.trim(), password }),
        }
      );
      return { ok: true, status: res.status };
    } catch (err) {
      if (err instanceof ApiError) {
        return { ok: false, error: err.message };
      }
      return { ok: false, error: 'Gagal memeriksa status pendaftaran.' };
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Tetap hapus token lokal meskipun jaringan sedang terputus
    } finally {
      await clearAuth();
    }
  }, [clearAuth]);

  const role: MobileAllowedRole | null =
    user?.role === 'pegawai' || user?.role === 'satpam' ? user.role : null;

  return (
    <AuthContext.Provider
      value={{
        user,
        role,
        loading,
        login,
        registerPegawai,
        checkRegistrationStatus,
        logout,
        handleUnauthorized: clearAuth,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth harus digunakan di dalam AuthProvider.');
  }
  return ctx;
}
