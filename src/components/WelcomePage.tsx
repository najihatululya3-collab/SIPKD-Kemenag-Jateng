import React, { useState } from 'react';
import {
  ArrowRight,
  CalendarCheck2,
  Car,
  CheckCircle2,
  Download,
  Globe,
  Landmark,
  MonitorDown,
  MoreVertical,
  PlusSquare,
  ScanBarcode,
  Share,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useSipkd } from '../context/SipkdContext';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { IslamicPattern, Modal } from './ui';

interface WelcomePageProps {
  onContinueWeb: () => void;
}

const KEUNGGULAN_ITEMS = [
  {
    number: '01.',
    span: 'md:col-span-2',
    icon: Car,
    title: 'Cek Jadwal & Ketersediaan Kendaraan Real-Time',
    description:
      'Lihat daftar unit operasional MPV, SUV, dan Minibus yang tersedia, lengkap dengan pemeriksaan bentrok jadwal dan periode perawatan secara otomatis.',
  },
  {
    number: '02.',
    span: 'md:col-span-1',
    icon: CalendarCheck2,
    title: 'Pengajuan Formulir Online Praktis',
    description:
      'Ajukan peminjaman minimal 7 hari kalender sebelum keberangkatan cukup melalui formulir online tanpa perlu unggah atau cetak surat.',
  },
  {
    number: '03.',
    span: 'md:col-span-1',
    icon: ScanBarcode,
    title: 'Pencatatan Barcode Keluar & Kembali',
    description:
      'Setiap kendaraan memiliki barcode unik yang dipindai petugas Satpam melalui aplikasi mobile saat keluar maupun kembali ke kantor.',
  },
  {
    number: '04.',
    span: 'md:col-span-2',
    icon: Smartphone,
    title: 'Satu Sistem untuk Website & Aplikasi Mobile',
    description:
      'Super Admin, Admin, Pegawai, dan Satpam terhubung pada satu sistem terpadu. Pasang SIPKD di layar utama HP Android, iPhone, maupun desktop kantor.',
  },
] as const;

export function WelcomePage({ onContinueWeb }: WelcomePageProps) {
  const { showToast } = useSipkd();
  const { isInstallable, isIOS, isAndroid, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const handleInstallClick = async () => {
    if (isInstallable) {
      setInstalling(true);
      const result = await install();
      setInstalling(false);
      if (result === 'accepted') {
        showToast('Aplikasi SIPKD berhasil dipasang ke perangkat Anda.', 'success');
        onContinueWeb();
      } else if (result === 'dismissed') {
        showToast('Pemasangan dibatalkan. Anda tetap bisa melanjutkan melalui web.', 'info');
      } else {
        setGuideOpen(true);
      }
      return;
    }

    setGuideOpen(true);
  };

  return (
    <div className="min-h-screen bg-light-surface text-light-on-surface flex flex-col">
      {/* 3-Zone Sticky Header */}
      <header className="sticky top-0 z-30 bg-light-surface/92 backdrop-blur-md border-b border-light-outline-variant/50">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <a
            href="#beranda"
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kemenag-green rounded-lg"
          >
            <span className="w-9 h-9 rounded-xl bg-kemenag-green text-white flex items-center justify-center shrink-0">
              <Landmark className="w-[18px] h-[18px]" />
            </span>
            <span className="font-display text-[15px] sm:text-[16px] font-bold tracking-[-0.015em] text-light-on-surface">
              SIPKD Kanwil Jateng
            </span>
          </a>

          <nav aria-label="Navigasi Beranda" className="hidden md:flex items-center gap-7">
            <a
              href="#tentang"
              className="text-[14px] font-medium text-light-on-surface-variant hover:text-kemenag-green-dark transition-colors whitespace-nowrap"
            >
              Tentang
            </a>
            <a
              href="#keunggulan"
              className="text-[14px] font-medium text-light-on-surface-variant hover:text-kemenag-green-dark transition-colors whitespace-nowrap"
            >
              Keunggulan
            </a>
            <a
              href="#pasang"
              className="text-[14px] font-medium text-light-on-surface-variant hover:text-kemenag-green-dark transition-colors whitespace-nowrap"
            >
              Pasang Aplikasi
            </a>
          </nav>

          <button
            type="button"
            onClick={onContinueWeb}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] rounded-[10px] bg-kemenag-green text-white text-[13px] font-semibold hover:bg-kemenag-green-dark transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kemenag-green focus-visible:ring-offset-2"
          >
            <span>Lanjutkan di Web</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </header>

      <main id="beranda" className="flex-1">
        {/* Hero Section */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 sm:pt-14 pb-12 sm:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-center">
              <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-kemenag-green">
                Kanwil Kementerian Agama Prov. Jawa Tengah · Layanan Pegawai ASN
              </p>

              <h1 className="mt-3 font-display text-[32px] sm:text-[42px] lg:text-[46px] leading-[1.12] font-bold tracking-[-0.025em] text-light-on-surface text-balance">
                Peminjaman Kendaraan Dinas Lebih Cepat &amp; Tertib
              </h1>

              <p className="mt-4 text-[15px] sm:text-[16px] leading-[1.65] text-light-on-surface-variant max-w-xl">
                Pasang aplikasi <strong>SIPKD Kanwil Jateng</strong> langsung ke layar utama HP
                atau komputer Anda untuk akses satu ketukan setiap kali mengajukan kendaraan dinas,
                atau lanjutkan langsung melalui peramban web.
              </p>

              <div className="mt-7 flex flex-col sm:flex-row sm:items-center gap-3">
                <button
                  type="button"
                  onClick={() => void handleInstallClick()}
                  disabled={installing}
                  className="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 min-h-[48px] rounded-[10px] bg-kemenag-green text-white text-[14px] font-semibold shadow-sm hover:bg-kemenag-green-dark disabled:opacity-60 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kemenag-green focus-visible:ring-offset-2"
                >
                  <Download className="w-[18px] h-[18px]" />
                  <span>{installing ? 'Membuka Pemasangan...' : 'Unduh / Pasang Aplikasi'}</span>
                </button>

                <button
                  type="button"
                  onClick={onContinueWeb}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[48px] rounded-[10px] bg-white border border-light-outline-variant text-light-on-surface text-[14px] font-semibold hover:border-kemenag-green hover:text-kemenag-green-dark transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kemenag-green focus-visible:ring-offset-2"
                >
                  <Globe className="w-[18px] h-[18px] text-kemenag-green" />
                  <span>Lanjutkan di Web</span>
                </button>
              </div>

              <p className="mt-4 text-[12px] text-light-on-surface-variant">
                Mendukung Android · iPhone (Safari) · Desktop Chrome &amp; Edge · Tanpa unduh file
                APK
              </p>
            </div>

            <div className="lg:col-span-5 flex">
              <div className="relative w-full min-h-[260px] sm:min-h-[320px] lg:min-h-full rounded-2xl overflow-hidden border border-light-outline-variant/60 bg-kemenag-green-dark flex flex-col justify-end">
                {!heroImgFailed ? (
                  <img
                    src="/src/assets/images/car_innova_zenix_1797907461322.jpg"
                    alt="Armada kendaraan dinas operasional Kanwil Kementerian Agama Provinsi Jawa Tengah"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                ) : (
                  <div className="absolute inset-0 bg-kemenag-green flex items-center justify-center">
                    <IslamicPattern id="islamic-welcome-fallback" opacity="opacity-[0.1]" />
                    <Landmark className="w-16 h-16 text-white/40 relative z-10" />
                  </div>
                )}

                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-kemenag-green-dark/92 via-kemenag-green-dark/30 to-transparent"
                />

                <div className="relative z-10 p-5 sm:p-6 text-white">
                  <div className="w-10 h-0.5 bg-kemenag-gold mb-3" aria-hidden="true" />
                  <p className="font-headline text-[17px] sm:text-[18px] font-semibold leading-snug">
                    Armada Operasional Kanwil Jateng
                  </p>
                  <p className="mt-1 text-[13px] text-white/85 leading-relaxed">
                    Satu portal praktis bagi Pegawai ASN, Satpam, Admin, dan Super Admin untuk
                    mengelola peminjaman kendaraan dinas secara tertib dan transparan.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 1: Pengenalan Aplikasi */}
        <section id="tentang" className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pb-12 sm:pb-16">
          <div className="bg-white border border-light-outline-variant/60 rounded-2xl p-6 sm:p-8 lg:p-10">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start">
              <div className="lg:col-span-5">
                <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-kemenag-green">
                  Pengenalan Aplikasi
                </p>
                <h2 className="mt-2 font-display text-[24px] sm:text-[28px] leading-[1.2] font-bold tracking-[-0.02em] text-light-on-surface text-balance">
                  Mengenal SIPKD Kanwil Jateng
                </h2>
              </div>

              <div className="lg:col-span-7 flex flex-col gap-3 text-[15px] leading-[1.7] text-light-on-surface-variant">
                <p>
                  <strong>SIPKD</strong> (Sistem Informasi Peminjaman Kendaraan Dinas) adalah
                  layanan digital resmi di lingkungan Kantor Wilayah Kementerian Agama Provinsi Jawa
                  Tengah untuk mengelola pemakaian kendaraan dinas operasional melalui website dan
                  aplikasi mobile.
                </p>
                <p>
                  Seluruh proses—mulai dari memeriksa jadwal dan ketersediaan armada, mengisi
                  formulir peminjaman online minimal 7 hari sebelumnya, persetujuan admin, hingga
                  pencatatan keluar-masuk kendaraan menggunakan barcode oleh Satpam—terintegrasi
                  dalam satu sistem.
                </p>
              </div>
            </div>

            <div className="mt-8 pt-7 border-t border-light-outline-variant/50 grid grid-cols-1 sm:grid-cols-3 gap-6">
              <div>
                <span className="font-mono text-[12px] font-semibold text-kemenag-green">
                  Langkah 01
                </span>
                <h3 className="mt-1 font-headline text-[15px] font-semibold text-light-on-surface">
                  Cek Kendaraan &amp; Jadwal
                </h3>
                <p className="mt-1 text-[13px] leading-relaxed text-light-on-surface-variant">
                  Pilih kendaraan dinas yang tersedia sesuai tanggal keberangkatan dan tidak sedang
                  dalam periode perawatan.
                </p>
              </div>

              <div className="sm:border-l sm:border-light-outline-variant/50 sm:pl-6">
                <span className="font-mono text-[12px] font-semibold text-kemenag-green">
                  Langkah 02
                </span>
                <h3 className="mt-1 font-headline text-[15px] font-semibold text-light-on-surface">
                  Isi Formulir Online (Min. H-7)
                </h3>
                <p className="mt-1 text-[13px] leading-relaxed text-light-on-surface-variant">
                  Lengkapi kendaraan, tanggal dan jam mulai-selesai, tujuan, serta keperluan tanpa
                  perlu mengunggah surat.
                </p>
              </div>

              <div className="sm:border-l sm:border-light-outline-variant/50 sm:pl-6">
                <span className="font-mono text-[12px] font-semibold text-kemenag-green">
                  Langkah 03
                </span>
                <h3 className="mt-1 font-headline text-[15px] font-semibold text-light-on-surface">
                  Persetujuan &amp; Scan Barcode
                </h3>
                <p className="mt-1 text-[13px] leading-relaxed text-light-on-surface-variant">
                  Pantau status persetujuan hingga pencatatan kendaraan keluar dan kembali oleh
                  petugas Satpam.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Keunggulan Utama (Asymmetric Editorial Bento Grid) */}
        <section id="keunggulan" className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pb-12 sm:pb-16">
          <div className="max-w-2xl mb-6 sm:mb-8">
            <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-kemenag-green">
              Keunggulan Utama
            </p>
            <h2 className="mt-2 font-display text-[24px] sm:text-[28px] leading-[1.2] font-bold tracking-[-0.02em] text-light-on-surface text-balance">
              Dirancang Praktis untuk Mobilitas Pegawai ASN
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {KEUNGGULAN_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <article
                  key={item.number}
                  className={`${item.span} bg-white border border-light-outline-variant/60 rounded-2xl p-6 flex flex-col justify-between gap-4`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-[13px] font-semibold text-kemenag-gold">
                      {item.number}
                    </span>
                    <span className="w-10 h-10 rounded-xl bg-kemenag-green-tint text-kemenag-green-dark flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" />
                    </span>
                  </div>

                  <div>
                    <h3 className="font-headline text-[17px] font-semibold text-light-on-surface leading-snug">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-[14px] leading-relaxed text-light-on-surface-variant">
                      {item.description}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Section 3: Final Choice Panel (Install vs Web) */}
        <section id="pasang" className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pb-14 sm:pb-16">
          <div className="relative overflow-hidden rounded-2xl bg-kemenag-green text-white p-7 sm:p-10">
            <IslamicPattern id="islamic-welcome-cta" opacity="opacity-[0.08]" />

            <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              <div className="lg:col-span-7">
                <div className="w-12 h-0.5 bg-kemenag-gold mb-4" aria-hidden="true" />
                <h2 className="font-display text-[24px] sm:text-[30px] leading-[1.2] font-bold tracking-[-0.02em] text-balance">
                  Pasang di Perangkat Anda atau Langsung Masuk via Web
                </h2>
                <p className="mt-2.5 text-[14px] sm:text-[15px] leading-relaxed text-white/85 max-w-xl">
                  Pemasangan hanya membutuhkan beberapa detik dan tidak membebani memori ponsel.
                  Setelah terpasang, ikon SIPKD langsung muncul di layar utama Anda.
                </p>
              </div>

              <div className="lg:col-span-5 flex flex-col sm:flex-row lg:flex-col xl:flex-row gap-3 lg:justify-end">
                <button
                  type="button"
                  onClick={() => void handleInstallClick()}
                  disabled={installing}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3.5 min-h-[48px] rounded-[10px] bg-white text-kemenag-green-dark text-[14px] font-semibold hover:bg-kemenag-green-tint disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <Download className="w-[18px] h-[18px]" />
                  <span>Pasang Aplikasi</span>
                </button>

                <button
                  type="button"
                  onClick={onContinueWeb}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3.5 min-h-[48px] rounded-[10px] border border-white/40 text-white text-[14px] font-semibold hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <span>Lanjutkan di Web</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Institutional Footer */}
      <footer className="border-t border-light-outline-variant/50 bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-[12px] text-light-on-surface-variant">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-kemenag-green shrink-0" />
            <span>© 2026 Subbag Umum &amp; BMN · Kanwil Kementerian Agama Provinsi Jawa Tengah</span>
          </div>
          <span>Jl. Sisingamangaraja No. 5, Semarang</span>
        </div>
      </footer>

      {/* Modal Panduan Pasang Aplikasi (iOS Safari, Android Chrome, & Desktop Fallback) */}
      <Modal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        title="Pasang Aplikasi SIPKD Jateng"
        subtitle="Akses 1 ketukan dari layar utama HP atau komputer tanpa file APK"
        maxWidth="max-w-lg"
      >
        <div className="flex flex-col gap-4 text-[14px] text-light-on-surface-variant">
          {isIOS ? (
            <div className="p-4 rounded-xl bg-light-surface border border-kemenag-green/35 flex flex-col gap-3">
              <div className="flex items-center gap-2 font-headline text-[15px] font-semibold text-light-on-surface">
                <Smartphone className="w-4 h-4 text-kemenag-green" />
                <span>Panduan untuk iPhone / iPad (Safari)</span>
              </div>
              <ol className="flex flex-col gap-2.5 text-[13px] leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="font-mono font-semibold text-kemenag-green shrink-0">1.</span>
                  <span>
                    Buka alamat SIPKD ini di peramban <strong>Safari</strong>, lalu ketuk tombol{' '}
                    <strong className="inline-flex items-center gap-1 text-light-on-surface">
                      Bagikan <Share className="w-3.5 h-3.5 inline" />
                    </strong>{' '}
                    pada bilah bawah layar.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono font-semibold text-kemenag-green shrink-0">2.</span>
                  <span>
                    Geser daftar menu dan pilih{' '}
                    <strong className="inline-flex items-center gap-1 text-light-on-surface">
                      Tambah ke Layar Utama <PlusSquare className="w-3.5 h-3.5 inline" />
                    </strong>
                    .
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono font-semibold text-kemenag-green shrink-0">3.</span>
                  <span>
                    Ketuk <strong>Tambah</strong> di pojok kanan atas—ikon SIPKD Jateng akan muncul
                    di layar utama iPhone Anda.
                  </span>
                </li>
              </ol>
            </div>
          ) : isAndroid ? (
            <div className="p-4 rounded-xl bg-light-surface border border-kemenag-green/35 flex flex-col gap-3">
              <div className="flex items-center gap-2 font-headline text-[15px] font-semibold text-light-on-surface">
                <Smartphone className="w-4 h-4 text-kemenag-green" />
                <span>Panduan untuk Android (Chrome / Edge)</span>
              </div>
              <ol className="flex flex-col gap-2.5 text-[13px] leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="font-mono font-semibold text-kemenag-green shrink-0">1.</span>
                  <span>
                    Pastikan tautan terbuka langsung di <strong>Google Chrome</strong>, lalu ketuk
                    ikon menu{' '}
                    <strong className="inline-flex items-center gap-0.5 text-light-on-surface">
                      <MoreVertical className="w-3.5 h-3.5 inline" /> (titik tiga)
                    </strong>{' '}
                    di pojok kanan atas.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono font-semibold text-kemenag-green shrink-0">2.</span>
                  <span>
                    Pilih <strong>Instal aplikasi</strong> atau{' '}
                    <strong>Tambahkan ke layar utama</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono font-semibold text-kemenag-green shrink-0">3.</span>
                  <span>
                    Konfirmasi dengan mengetuk <strong>Instal</strong>—aplikasi siap dibuka kapan
                    saja dari layar utama HP Anda.
                  </span>
                </li>
              </ol>
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-light-surface border border-kemenag-green/35 flex flex-col gap-3">
              <div className="flex items-center gap-2 font-headline text-[15px] font-semibold text-light-on-surface">
                <MonitorDown className="w-4 h-4 text-kemenag-green" />
                <span>Panduan Pemasangan di Browser (Desktop &amp; Mobile)</span>
              </div>
              <ol className="flex flex-col gap-2.5 text-[13px] leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="font-mono font-semibold text-kemenag-green shrink-0">1.</span>
                  <span>
                    <strong>Komputer (Chrome / Edge):</strong> Klik ikon{' '}
                    <strong>Pasang Aplikasi</strong> di sisi kanan bilah alamat (address bar), lalu
                    pilih <strong>Instal</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono font-semibold text-kemenag-green shrink-0">2.</span>
                  <span>
                    <strong>HP Android (Chrome):</strong> Ketuk menu{' '}
                    <strong>⋮ (titik tiga)</strong> lalu pilih <strong>Instal aplikasi</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono font-semibold text-kemenag-green shrink-0">3.</span>
                  <span>
                    <strong>iPhone / iPad (Safari):</strong> Ketuk <strong>Bagikan</strong> lalu
                    pilih <strong>Tambah ke Layar Utama</strong>.
                  </span>
                </li>
              </ol>
            </div>
          )}

          <div className="flex items-start gap-2 text-[12px] text-light-on-surface-variant bg-kemenag-green-tint/50 rounded-xl px-3.5 py-2.5">
            <CheckCircle2 className="w-4 h-4 text-kemenag-green shrink-0 mt-0.5" />
            <span>
              Tidak ingin memasang sekarang? Anda tetap dapat menggunakan seluruh fitur SIPKD
              langsung melalui peramban web.
            </span>
          </div>

          <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => setGuideOpen(false)}
              className="w-full sm:w-auto px-4 py-2.5 rounded-[10px] border border-light-outline-variant text-[13px] font-medium text-light-on-surface hover:bg-light-surface cursor-pointer"
            >
              Tutup
            </button>
            <button
              type="button"
              onClick={() => {
                setGuideOpen(false);
                onContinueWeb();
              }}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[10px] bg-kemenag-green text-white text-[13px] font-semibold hover:bg-kemenag-green-dark cursor-pointer"
            >
              <span>Lanjutkan di Web Sekarang</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
