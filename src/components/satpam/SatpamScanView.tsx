import React, { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  Keyboard,
  LogIn,
  LogOut,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  SwitchCamera,
} from 'lucide-react';
import { useSipkd } from '../../context/SipkdContext';
import { GateScanResponse } from '../../types';
import { PlateBadge } from '../ui';

type CameraState = 'idle' | 'starting' | 'active' | 'error';

export function SatpamScanView({
  initialMode = 'keluar',
}: {
  initialMode?: 'keluar' | 'kembali';
}) {
  const { user, vehicles, isPreviewMode, simulateGateScan } = useSipkd();
  const [mode, setMode] = useState<'keluar' | 'kembali'>(initialMode);
  const [qrInput, setQrInput] = useState('');
  const [odometerInput, setOdometerInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<GateScanResponse | null>(null);
  const [showManual, setShowManual] = useState(false);

  // Camera state & refs
  const [cameraState, setCameraState] = useState<CameraState>('idle');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [canSwitchCamera, setCanSwitchCamera] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastDecodeAtRef = useRef(0);
  const lastScannedRef = useRef<{ token: string; at: number } | null>(null);
  const submittingRef = useRef(false);
  const modeRef = useRef<'keluar' | 'kembali'>(mode);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    submittingRef.current = submitting;
  }, [submitting]);

  // Check if device exposes multiple video inputs (e.g., rear & front phone cameras)
  useEffect(() => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    navigator.mediaDevices
      .enumerateDevices()
      .then((devices) => {
        const videoInputs = devices.filter((d) => d.kind === 'videoinput');
        setCanSwitchCamera(videoInputs.length > 1);
      })
      .catch(() => undefined);
  }, [cameraState]);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraState((prev) => (prev === 'error' ? 'error' : 'idle'));
  }, []);

  // Ensure camera is released on unmount
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, []);

  const runScan = useCallback(
    async (rawToken: string, sourceLabel: string) => {
      const cleaned = rawToken.trim().toUpperCase();
      if (!cleaned || submittingRef.current) return;

      submittingRef.current = true;
      setSubmitting(true);
      setQrInput(cleaned);
      lastScannedRef.current = { token: cleaned, at: Date.now() };

      try {
        const res = await simulateGateScan({
          qrToken: cleaned,
          mode: modeRef.current,
          scannerDevice: sourceLabel,
          odometer: odometerInput.trim() || undefined,
        });
        setResult(res);
        if (res.status === 'VALID_KELUAR' || res.status === 'VALID_KEMBALI') {
          setOdometerInput('');
        }
      } catch (err) {
        setResult({
          status: 'REJECTED',
          title: 'Gagal Memproses Scan',
          message:
            err instanceof Error
              ? err.message
              : 'Terjadi gangguan jaringan saat menghubungi server.',
        });
      } finally {
        submittingRef.current = false;
        setSubmitting(false);
        setQrInput('');
      }
    },
    [odometerInput, simulateGateScan]
  );

  const runScanRef = useRef(runScan);
  useEffect(() => {
    runScanRef.current = runScan;
  }, [runScan]);

  const startDecodeLoop = useCallback(() => {
    const tick = (now: number) => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || !streamRef.current) return;

      // Throttle decoding to ~8 fps for low CPU & battery usage on mobile
      if (
        !submittingRef.current &&
        video.readyState === video.HAVE_ENOUGH_DATA &&
        video.videoWidth > 0 &&
        video.videoHeight > 0 &&
        now - lastDecodeAtRef.current >= 120
      ) {
        lastDecodeAtRef.current = now;
        const maxDim = 640;
        const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
        const width = Math.max(1, Math.floor(video.videoWidth * scale));
        const height = Math.max(1, Math.floor(video.videoHeight * scale));

        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
        }
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(video, 0, 0, width, height);
          const imageData = ctx.getImageData(0, 0, width, height);
          const decoded = jsQR(imageData.data, width, height, {
            inversionAttempts: 'dontInvert',
          });

          if (decoded && decoded.data) {
            const candidate = decoded.data.trim().toUpperCase();
            const prev = lastScannedRef.current;
            const sameWithinLock =
              prev && prev.token === candidate && Date.now() - prev.at < 4000;

            if (candidate && !sameWithinLock) {
              // Haptic feedback on supported Android devices
              if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
                try {
                  navigator.vibrate(80);
                } catch {
                  // Ignore vibration failure
                }
              }
              void runScanRef.current(candidate, 'Kamera QR Mobile/Web Satpam');
            }
          }
        }
      }

      rafRef.current = window.requestAnimationFrame(tick);
    };

    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
    }
    rafRef.current = window.requestAnimationFrame(tick);
  }, []);

  const startCamera = useCallback(
    async (preferredFacing: 'environment' | 'user' = facingMode) => {
      stopCamera();
      setCameraError(null);

      if (!window.isSecureContext) {
        setCameraState('error');
        setCameraError(
          'Akses kamera memerlukan koneksi aman (HTTPS) atau localhost. Gunakan input kode QR manual di bawah.'
        );
        setShowManual(true);
        return;
      }

      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        setCameraState('error');
        setCameraError(
          'Perangkat atau browser ini tidak mendukung akses kamera langsung. Gunakan input kode QR manual.'
        );
        setShowManual(true);
        return;
      }

      setCameraState('starting');

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: preferredFacing },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        if (!isMountedRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          // Required for iOS Safari autoplay
          await videoRef.current.play();
        }
        if (!isMountedRef.current) {
          stopCamera();
          return;
        }
        setCameraState('active');
        startDecodeLoop();
      } catch (err) {
        stopCamera();
        const name = (err as { name?: string })?.name || '';
        let msg = 'Kamera tidak dapat diaktifkan. Periksa izin browser atau gunakan input manual.';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          msg =
            'Izin kamera ditolak. Aktifkan izin kamera di pengaturan browser Android/iOS lalu tekan Coba Lagi.';
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          msg = 'Kamera tidak ditemukan pada perangkat ini. Gunakan input kode QR manual atau USB scanner.';
        } else if (name === 'NotReadableError' || name === 'TrackStartError') {
          msg = 'Kamera sedang digunakan oleh aplikasi lain. Tutup aplikasi tersebut lalu coba lagi.';
        }
        setCameraState('error');
        setCameraError(msg);
        setShowManual(true);
      }
    },
    [facingMode, startDecodeLoop, stopCamera]
  );

  const handleToggleCamera = () => {
    if (cameraState === 'active' || cameraState === 'starting') {
      stopCamera();
    } else {
      void startCamera(facingMode);
    }
  };

  const handleSwitchCamera = () => {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    if (cameraState === 'active') {
      void startCamera(next);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runScan(qrInput, 'Input Manual / Scanner USB Satpam');
  };

  const resultTone = (() => {
    if (!result) return null;
    if (result.status === 'VALID_KELUAR' || result.status === 'VALID_KEMBALI') {
      return {
        box: 'bg-kemenag-green text-white border-kemenag-green-dark',
        badge: 'bg-white/20 text-white',
        Icon: CheckCircle2,
      };
    }
    if (result.status === 'IGNORED_COOLDOWN') {
      return {
        box: 'bg-amber-600 text-white border-amber-700',
        badge: 'bg-white/20 text-white',
        Icon: Clock,
      };
    }
    return {
      box: 'bg-danger text-white border-danger',
      badge: 'bg-white/20 text-white',
      Icon: AlertTriangle,
    };
  })();

  return (
    <div className="flex flex-col gap-5 max-w-3xl mx-auto w-full">
      <div>
        <h1 className="font-display text-[22px] sm:text-[24px] font-bold text-light-on-surface">
          Scan QR Code Kendaraan
        </h1>
        <p className="text-[13px] text-light-on-surface-variant mt-0.5">
          Petugas aktif: <strong className="text-light-on-surface">{user?.name}</strong> (
          {user?.username}). Seluruh validasi dan pencatatan waktu dilakukan oleh server.
        </p>
      </div>

      {/* Mode Switch Keluar / Kembali */}
      <div className="grid grid-cols-2 gap-2.5 p-1.5 rounded-2xl bg-white border border-light-outline-variant/60 shadow-xs">
        <button
          type="button"
          onClick={() => {
            setMode('keluar');
            setResult(null);
            lastScannedRef.current = null;
          }}
          className={`flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-[14px] font-bold transition-colors cursor-pointer ${
            mode === 'keluar'
              ? 'bg-kemenag-green text-white shadow-xs'
              : 'text-light-on-surface-variant hover:bg-light-surface'
          }`}
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Scan Keluar</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMode('kembali');
            setResult(null);
            lastScannedRef.current = null;
          }}
          className={`flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-[14px] font-bold transition-colors cursor-pointer ${
            mode === 'kembali'
              ? 'bg-kemenag-green-dark text-white shadow-xs'
              : 'text-light-on-surface-variant hover:bg-light-surface'
          }`}
        >
          <LogIn className="w-4 h-4 shrink-0" />
          <span>Scan Kembali</span>
        </button>
      </div>

      {/* Panel Kamera QR Code (Android & iOS) */}
      <section className="bg-white border border-light-outline-variant/60 rounded-2xl p-4 sm:p-6 shadow-[0_2px_10px_rgba(0,33,14,0.03)] flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-kemenag-green-tint text-kemenag-green-dark flex items-center justify-center shrink-0">
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-headline text-[16px] font-bold text-light-on-surface">
                {mode === 'keluar'
                  ? 'Validasi Kendaraan Keluar'
                  : 'Validasi Kendaraan Kembali'}
              </h2>
              <p className="text-[12px] text-light-on-surface-variant mt-0.5 leading-relaxed">
                {mode === 'keluar'
                  ? 'Memeriksa QR aktif, jadwal disetujui, status bukan perawatan, dan mencegah transaksi ganda.'
                  : 'Menutup transaksi aktif, mencatat waktu kembali server, dan mengembalikan status unit menjadi Tersedia.'}
              </p>
            </div>
          </div>
        </div>

        {/* Viewfinder Kamera */}
        <div className="relative w-full aspect-[4/3] sm:aspect-[16/10] rounded-2xl overflow-hidden bg-[#0a1f14] border border-kemenag-green-dark/20 flex items-center justify-center">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className={`w-full h-full object-cover transition-opacity duration-300 ${
              cameraState === 'active' ? 'opacity-100' : 'opacity-0'
            }`}
          />
          <canvas ref={canvasRef} className="hidden" />

          {/* Overlay Bingkai QR saat kamera aktif */}
          {cameraState === 'active' && (
            <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center">
              <div className="relative w-52 h-52 sm:w-60 sm:h-60">
                <div className="absolute top-0 left-0 w-9 h-9 border-t-4 border-l-4 border-kemenag-gold rounded-tl-xl" />
                <div className="absolute top-0 right-0 w-9 h-9 border-t-4 border-r-4 border-kemenag-gold rounded-tr-xl" />
                <div className="absolute bottom-0 left-0 w-9 h-9 border-b-4 border-l-4 border-kemenag-gold rounded-bl-xl" />
                <div className="absolute bottom-0 right-0 w-9 h-9 border-b-4 border-r-4 border-kemenag-gold rounded-br-xl" />
                <div className="w-full h-0.5 bg-kemenag-gold/90 shadow-[0_0_12px_rgba(212,175,55,0.9)] absolute top-1/2 -translate-y-1/2 animate-pulse" />
              </div>
              <div className="mt-4 px-3 py-1 rounded-full bg-black/55 text-white text-[12px] font-medium backdrop-blur-xs">
                {submitting
                  ? 'Memvalidasi ke server...'
                  : `Arahkan kode QR kendaraan (${mode === 'keluar' ? 'Keluar' : 'Kembali'})`}
              </div>
            </div>
          )}

          {/* Placeholder saat kamera belum aktif */}
          {cameraState !== 'active' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-white/90 gap-3">
              {cameraState === 'starting' ? (
                <>
                  <RefreshCw className="w-9 h-9 text-kemenag-gold animate-spin" />
                  <div className="text-[14px] font-semibold">Mengaktifkan kamera perangkat...</div>
                  <div className="text-[12px] text-white/70">
                    Setujui permintaan izin kamera pada browser Anda.
                  </div>
                </>
              ) : cameraState === 'error' ? (
                <>
                  <div className="w-12 h-12 rounded-2xl bg-danger/25 text-white flex items-center justify-center">
                    <CameraOff className="w-6 h-6" />
                  </div>
                  <div className="text-[14px] font-bold">Kamera Tidak Dapat Diakses</div>
                  <p className="text-[12px] text-white/80 max-w-sm leading-relaxed">{cameraError}</p>
                </>
              ) : (
                <>
                  <div className="w-14 h-14 rounded-2xl bg-white/10 text-kemenag-gold flex items-center justify-center">
                    <ScanLine className="w-7 h-7" />
                  </div>
                  <div className="text-[15px] font-bold">Kamera QR Siap Digunakan</div>
                  <p className="text-[12px] text-white/75 max-w-sm leading-relaxed">
                    Tekan <strong>Aktifkan Kamera</strong> di bawah untuk memindai QR Code yang
                    tertempel pada kendaraan menggunakan kamera belakang HP Android atau iOS.
                  </p>
                </>
              )}
            </div>
          )}
        </div>

        {/* Kontrol Kamera */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleToggleCamera}
            disabled={cameraState === 'starting'}
            className={`flex-1 min-w-[180px] inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-[14px] font-bold transition-colors cursor-pointer disabled:opacity-60 ${
              cameraState === 'active'
                ? 'bg-danger text-white hover:bg-danger/90'
                : 'bg-kemenag-green text-white hover:bg-kemenag-green-dark'
            }`}
          >
            {cameraState === 'active' ? (
              <>
                <CameraOff className="w-4 h-4 shrink-0" />
                <span>Hentikan Kamera</span>
              </>
            ) : cameraState === 'error' ? (
              <>
                <RefreshCw className="w-4 h-4 shrink-0" />
                <span>Coba Aktifkan Lagi</span>
              </>
            ) : (
              <>
                <Camera className="w-4 h-4 shrink-0" />
                <span>Aktifkan Kamera</span>
              </>
            )}
          </button>

          {canSwitchCamera && cameraState === 'active' && (
            <button
              type="button"
              onClick={handleSwitchCamera}
              className="inline-flex items-center justify-center gap-1.5 py-3 px-4 rounded-xl border border-light-outline-variant bg-white text-light-on-surface hover:bg-light-surface text-[13px] font-semibold cursor-pointer"
            >
              <SwitchCamera className="w-4 h-4 shrink-0" />
              <span>Ganti Kamera</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setShowManual((prev) => {
                const next = !prev;
                if (next) {
                  window.setTimeout(() => inputRef.current?.focus(), 60);
                }
                return next;
              });
            }}
            className="inline-flex items-center justify-center gap-1.5 py-3 px-4 rounded-xl border border-light-outline-variant bg-light-surface text-light-on-surface hover:bg-kemenag-green-tint/60 text-[13px] font-semibold cursor-pointer"
          >
            <Keyboard className="w-4 h-4 shrink-0" />
            <span>{showManual ? 'Tutup Input Manual' : 'Input Manual / USB'}</span>
          </button>
        </div>

        {/* Input Manual / USB Scanner Fallback */}
        {showManual && (
          <form
            onSubmit={handleManualSubmit}
            className="pt-3 border-t border-light-outline-variant/50 flex flex-col gap-3"
          >
            <div className="text-[12px] text-light-on-surface-variant">
              Gunakan jika kamera tidak tersedia, pencahayaan kurang, atau menggunakan USB barcode
              scanner.
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_150px] gap-2.5">
              <div className="relative">
                <ScanLine className="w-4 h-4 text-light-primary absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={inputRef}
                  type="text"
                  autoComplete="off"
                  disabled={submitting}
                  value={qrInput}
                  onChange={(e) => setQrInput(e.target.value)}
                  placeholder="Ketik / pindai kode QR (mis. KMG-6E2A9B17)"
                  className="w-full pl-10 pr-3 py-3 rounded-xl border-2 border-light-primary/80 bg-white font-mono text-[14px] font-semibold uppercase tracking-wide text-light-on-surface focus:outline-none focus:ring-4 focus:ring-light-primary/20"
                />
              </div>
              <input
                type="text"
                inputMode="numeric"
                disabled={submitting}
                value={odometerInput}
                onChange={(e) => setOdometerInput(e.target.value.replace(/[^\d]/g, ''))}
                placeholder="KM (opsional)"
                className="w-full px-3.5 py-3 rounded-xl border border-light-outline-variant bg-white font-mono text-[13px] text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-2 focus:ring-light-primary/15"
              />
            </div>
            <button
              type="submit"
              disabled={submitting || !qrInput.trim()}
              className="w-full sm:w-auto sm:self-end px-6 py-3 rounded-xl bg-light-primary text-white text-[14px] font-bold hover:bg-kemenag-green-dark disabled:opacity-50 transition-colors cursor-pointer"
            >
              {submitting
                ? 'Memvalidasi...'
                : mode === 'keluar'
                ? 'Validasi Scan Keluar'
                : 'Validasi Scan Kembali'}
            </button>
          </form>
        )}

        {/* Hasil Scan */}
        {result && resultTone && (
          <div
            role="status"
            aria-live="assertive"
            className={`p-4 rounded-2xl border-2 flex items-start gap-3.5 ${resultTone.box}`}
          >
            <resultTone.Icon className="w-7 h-7 shrink-0 mt-0.5" />
            <div className="flex flex-col gap-1.5 min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-headline text-[16px] font-bold">{result.title}</span>
                <span
                  className={`px-2 py-0.5 rounded font-mono text-[11px] font-semibold ${resultTone.badge}`}
                >
                  {result.status}
                </span>
              </div>
              <p className="text-[13px] leading-relaxed text-white/95">{result.message}</p>

              {(result.log || result.vehicle) && (
                <div className="mt-1 pt-2 border-t border-white/20 grid grid-cols-1 sm:grid-cols-2 gap-1 text-[12px] text-white/90">
                  {result.vehicle && (
                    <div>
                      Unit: <strong>{result.vehicle.name}</strong> ({result.vehicle.plate})
                    </div>
                  )}
                  {result.log && (
                    <div className="font-mono">Waktu server: {result.log.timeFull}</div>
                  )}
                  {result.log && result.log.borrower !== '-' && (
                    <div>Peminjam: {result.log.borrower}</div>
                  )}
                  {result.log && (
                    <div>
                      Petugas: {result.log.officer}
                      {result.log.officerUsername ? ` (@${result.log.officerUsername})` : ''}
                    </div>
                  )}
                </div>
              )}

              {result.status === 'REJECTED' && (
                <p className="text-[12px] font-semibold text-white/95 mt-0.5">
                  Status kendaraan tidak diubah dan percobaan scan dicatat pada riwayat.
                </p>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Panel Uji Cepat hanya tampil di mode pratinjau tanpa backend */}
      {isPreviewMode && (
        <section className="bg-white border border-light-outline-variant/60 rounded-2xl p-5 flex flex-col gap-3">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-light-on-surface">
            <ShieldCheck className="w-4 h-4 text-kemenag-green" />
            <span>Uji Cepat Mode Pratinjau</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {vehicles.slice(0, 5).map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => void runScan(v.qrToken, 'Uji Cepat Pratinjau')}
                className="p-3 rounded-xl bg-light-surface border border-light-outline-variant/60 hover:border-kemenag-green text-left transition-colors cursor-pointer flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-mono text-[12px] font-bold text-kemenag-green">
                    {v.qrToken}
                  </div>
                  <div className="text-[12px] font-medium text-light-on-surface truncate mt-0.5">
                    {v.name}
                  </div>
                </div>
                <PlateBadge plate={v.plate} />
              </button>
            ))}
            <button
              type="button"
              onClick={() => void runScan('QR-UNKNOWN-999', 'Uji Cepat Pratinjau')}
              className="p-3 rounded-xl bg-danger/5 border border-danger/25 hover:border-danger text-left transition-colors cursor-pointer flex items-center justify-between gap-2"
            >
              <div>
                <div className="font-mono text-[12px] font-bold text-danger">QR-UNKNOWN-999</div>
                <div className="text-[12px] text-light-on-surface-variant mt-0.5">
                  Simulasi QR tidak terdaftar
                </div>
              </div>
              <span className="text-[11px] font-semibold text-danger shrink-0">Uji Gagal</span>
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
