import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  EyeOff,
  Landmark,
  Loader2,
  Lock,
  ScanBarcode,
  ShieldCheck,
  User,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { useSipkd } from '../context/SipkdContext';
import { apiPostPublic } from '../lib/api';
import { RegistrationStatusResult } from '../types';
import { IslamicPattern, Modal } from './ui';

interface LoginPageProps {
  onBackToWelcome?: () => void;
}

const PEGAWAI_UNIT_OPTIONS = [
  { value: 'madrasah', label: 'Bidang Pendidikan Madrasah' },
  { value: 'urais', label: 'Bidang Urusan Agama Islam' },
  { value: 'phu', label: 'Bidang Penyelenggaraan Haji & Umrah' },
  { value: 'umum', label: 'Subbag Umum & BMN' },
] as const;

function formatDateTimeWib(iso: string | null | undefined): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d)} WIB`;
}

export function LoginPage({ onBackToWelcome }: LoginPageProps) {
  const { login, authBusy } = useSipkd();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [rejectionDetail, setRejectionDetail] = useState<string | null>(null);
  const [forgotOpen, setForgotOpen] = useState(false);

  // Registrasi Pegawai state
  const [registerOpen, setRegisterOpen] = useState(false);
  const [regBusy, setRegBusy] = useState(false);
  const [regError, setRegError] = useState('');
  const [regSuccess, setRegSuccess] = useState<{
    name: string;
    nip: string;
    email: string;
    unit: string;
  } | null>(null);
  const [regForm, setRegForm] = useState({
    name: '',
    nip: '',
    email: '',
    phone: '',
    unitKey: 'madrasah',
    password: '',
    confirmPassword: '',
  });
  const [showRegPwd, setShowRegPwd] = useState(false);

  // Cek Status Pendaftaran state
  const [statusOpen, setStatusOpen] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);
  const [statusError, setStatusError] = useState('');
  const [statusIdentifier, setStatusIdentifier] = useState('');
  const [statusPassword, setStatusPassword] = useState('');
  const [statusResult, setStatusResult] = useState<RegistrationStatusResult | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setErrorMsg('NIP / Username / Email dan kata sandi wajib diisi.');
      setErrorCode(null);
      setRejectionDetail(null);
      return;
    }
    setErrorMsg('');
    setErrorCode(null);
    setRejectionDetail(null);
    const res = await login(username.trim(), password, remember);
    if (!res.ok) {
      setErrorMsg(res.error || 'NIP / Username atau kata sandi salah.');
      setErrorCode(res.code || null);
      setRejectionDetail(res.rejectionReason || null);
    }
  };

  const openRegisterModal = () => {
    setRegError('');
    setRegSuccess(null);
    setRegForm({
      name: '',
      nip: '',
      email: '',
      phone: '',
      unitKey: 'madrasah',
      password: '',
      confirmPassword: '',
    });
    setRegisterOpen(true);
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError('');

    if (regForm.name.trim().length < 3) {
      setRegError('Nama lengkap wajib diisi minimal 3 karakter.');
      return;
    }
    if (regForm.nip.trim().length < 5) {
      setRegError('NIP wajib diisi minimal 5 karakter.');
      return;
    }
    if (!regForm.email.trim().includes('@')) {
      setRegError('Masukkan alamat email yang valid.');
      return;
    }
    if (!regForm.phone.trim()) {
      setRegError('Nomor HP wajib diisi.');
      return;
    }
    if (regForm.password.length < 6) {
      setRegError('Kata sandi minimal 6 karakter.');
      return;
    }
    if (regForm.password !== regForm.confirmPassword) {
      setRegError('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    setRegBusy(true);
    try {
      const res = await apiPostPublic<{
        ok: boolean;
        message: string;
        registration: { name: string; nip: string; email: string; unit: string };
      }>('/api/auth/register', {
        name: regForm.name.trim(),
        nip: regForm.nip.trim(),
        email: regForm.email.trim(),
        phone: regForm.phone.trim(),
        unitKey: regForm.unitKey,
        password: regForm.password,
        confirmPassword: regForm.confirmPassword,
      });
      setRegSuccess(res.registration);
      setRegForm({
        name: '',
        nip: '',
        email: '',
        phone: '',
        unitKey: 'madrasah',
        password: '',
        confirmPassword: '',
      });
    } catch (err) {
      setRegError(err instanceof Error ? err.message : 'Gagal mengirim pendaftaran akun.');
    } finally {
      setRegBusy(false);
    }
  };

  const openStatusModal = () => {
    setStatusError('');
    setStatusResult(null);
    setStatusIdentifier(username.trim());
    setStatusPassword('');
    setStatusOpen(true);
  };

  const handleCheckStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusError('');
    setStatusResult(null);
    if (!statusIdentifier.trim() || !statusPassword) {
      setStatusError('NIP / Email dan kata sandi wajib diisi.');
      return;
    }
    setStatusBusy(true);
    try {
      const res = await apiPostPublic<{ status: RegistrationStatusResult }>(
        '/api/auth/registration-status',
        {
          identifier: statusIdentifier.trim(),
          password: statusPassword,
        }
      );
      setStatusResult(res.status);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Gagal memeriksa status pendaftaran.');
    } finally {
      setStatusBusy(false);
    }
  };

  return (
    <main className="h-screen w-screen overflow-hidden grid grid-cols-1 lg:grid-cols-2 bg-light-surface">
      {/* Panel Kiri: Identitas Kemenag Kanwil Jateng */}
      <section
        aria-label="Identitas Institusi"
        className="relative hidden lg:flex h-full overflow-hidden bg-kemenag-green text-light-on-primary flex-col justify-between p-12"
      >
        <IslamicPattern id="islamic-login" />

        <header className="relative z-10 flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-kemenag-gold-soft tracking-wide">
            <ScanBarcode className="w-4 h-4 text-kemenag-gold" />
            <span>SIPKD JAWA TENGAH</span>
          </span>
        </header>

        <div className="relative z-10 my-auto max-w-lg flex flex-col items-start gap-6">
          <div className="w-20 h-20 rounded-full bg-white/10 border-2 border-kemenag-gold/70 flex items-center justify-center shadow-sm">
            <div className="w-16 h-16 rounded-full bg-white flex items-center justify-center text-kemenag-green">
              <Landmark className="w-8 h-8" />
            </div>
          </div>

          <div className="flex flex-col items-start gap-4">
            <div className="w-14 h-0.5 bg-kemenag-gold rounded-full" aria-hidden="true" />
            <h1 className="font-display text-[36px] leading-[44px] font-bold tracking-[-0.02em] text-white text-balance">
              Kantor Wilayah Kementerian Agama Provinsi Jawa Tengah
            </h1>
            <p className="text-[16px] leading-[24px] text-white/90 max-w-md">
              Sistem Informasi Peminjaman Kendaraan Dinas Berbasis Barcode
            </p>
          </div>
        </div>

        <div className="relative z-10 flex w-full pt-6 border-t border-white/15 items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-[13px] text-white/85">
            <ShieldCheck className="w-[18px] h-[18px] text-kemenag-gold" />
            <span>Super Admin · Admin · Pegawai · Satpam</span>
          </div>
        </div>
      </section>

      {/* Panel Kanan: Formulir Masuk */}
      <section
        aria-label="Formulir Masuk"
        className="h-full overflow-y-auto flex flex-col justify-between items-center p-6 sm:p-8 lg:p-10"
      >
        <div className="w-full max-w-md my-auto flex flex-col gap-3">
          {onBackToWelcome && (
            <div className="flex items-center">
              <button
                type="button"
                onClick={onBackToWelcome}
                className="inline-flex items-center gap-1.5 text-[13px] font-medium text-light-on-surface-variant hover:text-kemenag-green-dark transition-colors py-1 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Kembali ke Beranda</span>
              </button>
            </div>
          )}

          <article className="w-full bg-light-surface-container-lowest border border-light-outline-variant/60 rounded-2xl p-6 sm:p-7 shadow-[0_8px_30px_rgba(0,33,14,0.04)] flex flex-col gap-5">
            <header className="flex flex-col gap-1">
              <span className="text-[12px] font-medium text-light-primary">
                Autentikasi Pengguna SIPKD
              </span>
              <h2 className="font-headline text-[24px] leading-[32px] font-bold text-light-on-surface">
                Masuk ke Sistem
              </h2>
              <p className="text-[14px] text-light-on-surface-variant">
                Gunakan NIP, email, atau username akun yang terdaftar
              </p>
            </header>

            <div className="h-px w-full bg-light-outline-variant/40" aria-hidden="true" />

            <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
              <label className="flex flex-col gap-1.5 w-full">
                <span className="text-[13px] font-medium text-light-on-surface">
                  NIP / Email / Username
                </span>
                <div className="relative flex items-center">
                  <User className="w-[18px] h-[18px] text-light-on-surface-variant absolute left-3.5 pointer-events-none" />
                  <input
                    id="nip-username"
                    name="username"
                    type="text"
                    autoFocus
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Masukkan NIP, email, atau username"
                    className="w-full pl-11 pr-4 py-3 rounded-[10px] border border-light-outline-variant bg-white text-[14px] text-light-on-surface placeholder:text-light-on-surface-variant/70 focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none transition-colors"
                  />
                </div>
              </label>

              <div className="flex flex-col gap-1.5 w-full">
                <label htmlFor="kata-sandi" className="text-[13px] font-medium text-light-on-surface">
                  Kata Sandi
                </label>
                <div className="relative flex items-center">
                  <Lock className="w-[18px] h-[18px] text-light-on-surface-variant absolute left-3.5 pointer-events-none" />
                  <input
                    id="kata-sandi"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan kata sandi"
                    className="w-full pl-11 pr-11 py-3 rounded-[10px] border border-light-outline-variant bg-white text-[14px] text-light-on-surface placeholder:text-light-on-surface-variant/70 focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                    aria-pressed={showPassword}
                    className="inline-flex items-center justify-center w-9 h-9 rounded-md text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface absolute right-1.5 cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-[18px] h-[18px]" />
                    ) : (
                      <Eye className="w-[18px] h-[18px]" />
                    )}
                  </button>
                </div>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className={`text-[13px] rounded-lg px-3 py-2.5 border flex items-start gap-2 ${
                    errorCode === 'ACCOUNT_PENDING_VERIFICATION'
                      ? 'text-[#78590C] bg-kemenag-gold-soft/60 border-kemenag-gold/50'
                      : 'text-danger bg-danger/10 border-danger/25'
                  }`}
                >
                  {errorCode === 'ACCOUNT_PENDING_VERIFICATION' ? (
                    <Clock className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <div className="flex flex-col gap-1">
                    <span>{errorMsg}</span>
                    {errorCode === 'ACCOUNT_REJECTED' && rejectionDetail && (
                      <span className="text-[12px] font-medium">
                        Catatan Super Admin: {rejectionDetail}
                      </span>
                    )}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                    className="w-4 h-4 rounded border-light-outline-variant accent-kemenag-green cursor-pointer"
                  />
                  <span className="text-[13px] text-light-on-surface">Ingat saya</span>
                </label>

                <button
                  type="button"
                  onClick={() => setForgotOpen(true)}
                  className="text-[13px] font-medium text-light-primary hover:text-kemenag-green-dark hover:underline cursor-pointer"
                >
                  Lupa kata sandi?
                </button>
              </div>

              <button
                type="submit"
                disabled={authBusy}
                className="w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-[10px] bg-light-primary text-white text-[14px] font-semibold shadow-sm hover:bg-kemenag-green-dark disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 transition-colors cursor-pointer"
              >
                {authBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{authBusy ? 'Memverifikasi...' : 'Masuk'}</span>
              </button>
            </form>

            <div className="pt-3 border-t border-light-outline-variant/50 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={openRegisterModal}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[10px] border border-light-primary/40 bg-kemenag-green-tint/45 text-kemenag-green-dark text-[13px] font-semibold hover:bg-kemenag-green-tint transition-colors cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>Daftar Akun Pegawai</span>
              </button>

              <div className="flex items-center justify-between gap-2 text-[12px] text-light-on-surface-variant">
                <span>Pendaftaran diverifikasi oleh Super Admin.</span>
                <button
                  type="button"
                  onClick={openStatusModal}
                  className="inline-flex items-center gap-1 font-medium text-light-primary hover:underline whitespace-nowrap cursor-pointer"
                >
                  <ClipboardCheck className="w-3.5 h-3.5" />
                  <span>Cek Status</span>
                </button>
              </div>
            </div>
          </article>
        </div>

        <footer className="w-full max-w-md text-center shrink-0 pt-3">
          <p className="text-[12px] text-light-on-surface-variant">
            © 2026 Bagian Umum &amp; BMN - Kanwil Kemenag Prov. Jawa Tengah
          </p>
        </footer>
      </section>

      {/* Modal Registrasi Akun Pegawai */}
      <Modal
        open={registerOpen}
        onClose={() => setRegisterOpen(false)}
        title="Daftar Akun Pegawai"
        subtitle="Pendaftaran umum khusus Pegawai · Memerlukan verifikasi Super Admin"
        maxWidth="max-w-lg"
      >
        {regSuccess ? (
          <div className="flex flex-col gap-4">
            <div className="p-4 rounded-xl bg-kemenag-green-tint/65 border border-kemenag-green/25 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-kemenag-green shrink-0 mt-0.5" />
              <div className="flex flex-col gap-1 text-[13px]">
                <span className="font-semibold text-kemenag-green-dark">
                  Pendaftaran Berhasil Dikirim
                </span>
                <p className="text-light-on-surface-variant leading-relaxed">
                  Status akun Anda saat ini adalah <strong>Menunggu Verifikasi</strong>. Anda belum
                  dapat masuk ke SIPKD sebelum disetujui oleh Super Admin.
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-light-surface border border-light-outline-variant/60 flex flex-col gap-1.5 text-[13px]">
              <div className="flex justify-between gap-2">
                <span className="text-light-on-surface-variant">Nama Lengkap</span>
                <span className="font-medium text-light-on-surface text-right">{regSuccess.name}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-light-on-surface-variant">NIP</span>
                <span className="font-mono text-light-on-surface tabular-nums">{regSuccess.nip}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-light-on-surface-variant">Email</span>
                <span className="text-light-on-surface truncate max-w-[240px]">{regSuccess.email}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-light-on-surface-variant">Unit Kerja</span>
                <span className="text-light-on-surface text-right">{regSuccess.unit}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-light-on-surface-variant">Peran</span>
                <span className="font-semibold text-kemenag-green-dark">Pegawai</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-light-on-surface-variant">Status</span>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-kemenag-gold-soft text-[#78590C] text-[11px] font-semibold">
                  Menunggu Verifikasi
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setRegisterOpen(false);
                  setStatusIdentifier(regSuccess.nip);
                  setStatusPassword('');
                  setStatusResult(null);
                  setStatusError('');
                  setStatusOpen(true);
                }}
                className="px-4 py-2 rounded-lg border border-light-outline-variant text-[13px] font-medium text-light-on-surface hover:bg-light-surface cursor-pointer"
              >
                Cek Status Pendaftaran
              </button>
              <button
                type="button"
                onClick={() => setRegisterOpen(false)}
                className="px-4 py-2 rounded-lg bg-light-primary text-white text-[13px] font-medium hover:bg-kemenag-green-dark cursor-pointer"
              >
                Kembali ke Login
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleRegisterSubmit} className="flex flex-col gap-3.5">
            <p className="text-[12px] text-light-on-surface-variant bg-light-surface border border-light-outline-variant/50 rounded-lg p-3 leading-relaxed">
              Formulir ini hanya membuat akun dengan peran <strong>Pegawai</strong>. Akun Admin dan
              Satpam hanya dibuat oleh Super Admin.
            </p>

            {regError && (
              <div
                role="alert"
                className="px-3 py-2 rounded-lg bg-danger/10 border border-danger/25 text-danger text-[12px] flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{regError}</span>
              </div>
            )}

            <label className="flex flex-col gap-1">
              <span className="text-[13px] font-medium text-light-on-surface">Nama Lengkap</span>
              <input
                type="text"
                required
                value={regForm.name}
                onChange={(e) => setRegForm((s) => ({ ...s, name: e.target.value }))}
                placeholder="Nama lengkap sesuai data kepegawaian"
                className="px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="text-[13px] font-medium text-light-on-surface">NIP</span>
                <input
                  type="text"
                  required
                  value={regForm.nip}
                  onChange={(e) => setRegForm((s) => ({ ...s, nip: e.target.value }))}
                  placeholder="18 digit NIP"
                  className="px-3 py-2 rounded-lg border border-light-outline-variant bg-white font-mono text-[13px] focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[13px] font-medium text-light-on-surface">Nomor HP</span>
                <input
                  type="tel"
                  required
                  value={regForm.phone}
                  onChange={(e) => setRegForm((s) => ({ ...s, phone: e.target.value }))}
                  placeholder="08xxxxxxxxxx"
                  className="px-3 py-2 rounded-lg border border-light-outline-variant bg-white font-mono text-[13px] focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                />
              </label>
            </div>

            <label className="flex flex-col gap-1">
              <span className="text-[13px] font-medium text-light-on-surface">Email</span>
              <input
                type="email"
                required
                value={regForm.email}
                onChange={(e) => setRegForm((s) => ({ ...s, email: e.target.value }))}
                placeholder="nama@kemenag-jateng.go.id"
                className="px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[13px] font-medium text-light-on-surface">Unit Kerja</span>
              <select
                required
                value={regForm.unitKey}
                onChange={(e) => setRegForm((s) => ({ ...s, unitKey: e.target.value }))}
                className="px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
              >
                {PEGAWAI_UNIT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="text-[13px] font-medium text-light-on-surface">Kata Sandi</span>
                <div className="relative flex items-center">
                  <input
                    type={showRegPwd ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={regForm.password}
                    onChange={(e) => setRegForm((s) => ({ ...s, password: e.target.value }))}
                    placeholder="Min. 6 karakter"
                    className="w-full px-3 pr-9 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowRegPwd((p) => !p)}
                    aria-label={showRegPwd ? 'Sembunyikan sandi' : 'Lihat sandi'}
                    className="absolute right-2 text-light-on-surface-variant hover:text-light-on-surface cursor-pointer"
                  >
                    {showRegPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[13px] font-medium text-light-on-surface">
                  Konfirmasi Kata Sandi
                </span>
                <input
                  type={showRegPwd ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={regForm.confirmPassword}
                  onChange={(e) => setRegForm((s) => ({ ...s, confirmPassword: e.target.value }))}
                  placeholder="Ulangi kata sandi"
                  className="px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                />
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRegisterOpen(false)}
                className="px-4 py-2 rounded-lg border border-light-outline-variant text-[13px] font-medium text-light-on-surface hover:bg-light-surface cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={regBusy}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-light-primary text-white text-[13px] font-semibold hover:bg-kemenag-green-dark disabled:opacity-60 cursor-pointer"
              >
                {regBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{regBusy ? 'Mengirim...' : 'Daftar Sekarang'}</span>
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal Cek Status Pendaftaran */}
      <Modal
        open={statusOpen}
        onClose={() => setStatusOpen(false)}
        title="Cek Status Pendaftaran Akun"
        subtitle="Masukkan NIP atau email beserta kata sandi yang digunakan saat mendaftar"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCheckStatus} className="flex flex-col gap-3.5">
          {statusError && (
            <div
              role="alert"
              className="px-3 py-2 rounded-lg bg-danger/10 border border-danger/25 text-danger text-[12px]"
            >
              {statusError}
            </div>
          )}

          <label className="flex flex-col gap-1">
            <span className="text-[13px] font-medium">NIP / Email</span>
            <input
              type="text"
              required
              value={statusIdentifier}
              onChange={(e) => setStatusIdentifier(e.target.value)}
              placeholder="Masukkan NIP atau email terdaftar"
              className="px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[13px] font-medium">Kata Sandi</span>
            <input
              type="password"
              required
              value={statusPassword}
              onChange={(e) => setStatusPassword(e.target.value)}
              placeholder="Kata sandi akun"
              className="px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            />
          </label>

          {statusResult && (
            <div className="p-3.5 rounded-xl border border-light-outline-variant/60 bg-light-surface flex flex-col gap-2 text-[13px]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-light-on-surface">{statusResult.name}</span>
                {statusResult.accountStatus === 'aktif' && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-kemenag-green-tint text-kemenag-green-dark text-[11px] font-semibold">
                    <CheckCircle2 className="w-3 h-3" />
                    Aktif
                  </span>
                )}
                {statusResult.accountStatus === 'menunggu_verifikasi' && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-kemenag-gold-soft text-[#78590C] text-[11px] font-semibold">
                    <Clock className="w-3 h-3" />
                    Menunggu Verifikasi
                  </span>
                )}
                {statusResult.accountStatus === 'ditolak' && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-danger/10 text-danger text-[11px] font-semibold">
                    <XCircle className="w-3 h-3" />
                    Ditolak
                  </span>
                )}
                {statusResult.accountStatus === 'nonaktif' && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-danger/10 text-danger text-[11px] font-semibold">
                    Nonaktif
                  </span>
                )}
              </div>

              <div className="text-[12px] text-light-on-surface-variant flex flex-col gap-1">
                <span>NIP: {statusResult.nip}</span>
                <span>Unit: {statusResult.unit}</span>
                <span>Tanggal Daftar: {formatDateTimeWib(statusResult.createdAt)}</span>
                {statusResult.verifiedAt && (
                  <span>
                    Diverifikasi: {formatDateTimeWib(statusResult.verifiedAt)}
                    {statusResult.verifiedByName ? ` oleh ${statusResult.verifiedByName}` : ''}
                  </span>
                )}
              </div>

              {statusResult.accountStatus === 'ditolak' && (
                <div className="mt-1 p-2.5 rounded-lg bg-danger/10 border border-danger/25 text-danger text-[12px]">
                  <strong>Alasan Penolakan:</strong>{' '}
                  {statusResult.rejectionReason || 'Tidak ada catatan tambahan.'}
                </div>
              )}

              {statusResult.accountStatus === 'menunggu_verifikasi' && (
                <div className="mt-1 p-2.5 rounded-lg bg-kemenag-gold-soft/50 border border-kemenag-gold/40 text-[#78590C] text-[12px]">
                  Akun Anda sedang menunggu persetujuan Super Admin sebelum dapat digunakan untuk login.
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setStatusOpen(false)}
              className="px-4 py-2 rounded-lg border border-light-outline-variant text-[13px] font-medium cursor-pointer"
            >
              Tutup
            </button>
            <button
              type="submit"
              disabled={statusBusy}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-light-primary text-white text-[13px] font-medium hover:bg-kemenag-green-dark disabled:opacity-60 cursor-pointer"
            >
              {statusBusy && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Periksa Status</span>
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        title="Bantuan Reset Kata Sandi"
        subtitle="Subbag Umum & BMN · Super Admin"
        maxWidth="max-w-md"
      >
        <div className="flex flex-col gap-4 text-[14px] text-light-on-surface-variant">
          <p>
            Untuk alasan keamanan data Barang Milik Negara (BMN), reset kata sandi akun SIPKD
            dilakukan oleh Super Admin pada Subbag Umum &amp; Tata Usaha.
          </p>
          <div className="p-3.5 rounded-xl bg-light-surface border border-light-outline-variant/60 flex flex-col gap-1 text-[13px]">
            <span className="font-semibold text-light-on-surface">
              Kontak Helpdesk TI Kanwil Jateng
            </span>
            <span>Gedung Utama Lt. 2 · Jl. Sisingamangaraja No. 5, Semarang</span>
            <span className="font-mono text-light-primary">WhatsApp: 0811-2700-1945</span>
          </div>
          <button
            type="button"
            onClick={() => setForgotOpen(false)}
            className="w-full py-2.5 rounded-lg bg-light-primary text-white text-[14px] font-medium hover:bg-kemenag-green-dark cursor-pointer"
          >
            Mengerti
          </button>
        </div>
      </Modal>
    </main>
  );
}
