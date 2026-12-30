import React, { useState } from 'react';
import {
  AlertCircle,
  Car,
  CheckCircle2,
  Info,
  X,
} from 'lucide-react';

import {
  MaintenanceStatus,
  RequestStatus,
  VehicleStatus,
} from '../types';

// ==========================================
// POLA GEOMETRIS ISLAMI
// ==========================================

export function IslamicPattern({
  id = 'islamic-geo',
  opacity = 'opacity-[0.07]',
}: {
  id?: string;
  opacity?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      className={`absolute inset-0 w-full h-full ${opacity} pointer-events-none`}
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <pattern id={id} width="96" height="96" patternUnits="userSpaceOnUse">
          <path
            d="M48 4 L60 36 L92 48 L60 60 L48 92 L36 60 L4 48 L36 36 Z"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="1"
          />
          <rect
            x="20"
            y="20"
            width="56"
            height="56"
            fill="none"
            stroke="#C89D28"
            strokeWidth="0.75"
            transform="rotate(45 48 48)"
          />
          <circle
            cx="48"
            cy="48"
            r="10"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="0.75"
          />
          <path
            d="M0 0 L24 24 M96 0 L72 24 M0 96 L24 72 M96 96 L72 72"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="0.6"
          />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}

// ==========================================
// BADGE NOMOR POLISI
// ==========================================

export function PlateBadge({ plate }: { plate: string }) {
  return (
    <span className="inline-flex self-start whitespace-nowrap px-2 py-0.5 rounded bg-error text-on-error font-mono text-[12px] font-semibold tracking-wide tabular-nums">
      {plate}
    </span>
  );
}

// ==========================================
// STATUS KENDARAAN
// ==========================================

export function VehicleStatusLabel({
  status,
}: {
  status: VehicleStatus;
}) {
  const map: Record<
    VehicleStatus,
    { label: string; className: string }
  > = {
    tersedia: {
      label: 'Tersedia',
      className: 'bg-kemenag-green-tint text-kemenag-green-dark',
    },
    dibooking_hari_ini: {
      label: 'Di Booking',
      className: 'bg-warning-tint text-[#9A3412]',
    },
    dipinjam: {
      label: 'Di Pinjam',
      className: 'bg-kemenag-gold-soft text-[#78590C]',
    },
    perawatan: {
      label: 'Perawatan',
      className: 'bg-light-surface-container text-light-on-surface-variant',
    },
  };

  const item = map[status];

  return (
    <span
      className={`inline-flex items-center whitespace-nowrap px-2.5 py-0.5 rounded-full text-[12px] font-medium ${item.className}`}
    >
      {item.label}
    </span>
  );
}

export function VehicleBookingBadge() {
  return (
    <span className="inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-full text-[11px] font-medium bg-warning-tint text-[#9A3412]">
      Di Booking
    </span>
  );
}

export function VehicleInactiveBadge() {
  return (
    <span className="inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-full text-[11px] font-medium bg-danger/10 text-danger border border-danger/20">
      Nonaktif
    </span>
  );
}

// ==========================================
// STATUS PENGAJUAN
// ==========================================

export function RequestStatusLabel({
  status,
}: {
  status: RequestStatus;
}) {
  const map: Record<
    RequestStatus,
    { label: string; className: string }
  > = {
    menunggu: {
      label: 'Menunggu Persetujuan',
      className: 'bg-warning-tint text-[#9A3412]',
    },
    disetujui: {
      label: 'Disetujui',
      className: 'bg-success-tint text-kemenag-green-dark',
    },
    ditolak: {
      label: 'Ditolak',
      className: 'bg-danger text-on-danger',
    },
    dibatalkan: {
      label: 'Dibatalkan',
      className: 'bg-light-surface-container text-light-on-surface-variant line-through',
    },
    selesai: {
      label: 'Selesai',
      className: 'bg-kemenag-green-tint/80 text-kemenag-green-dark',
    },
  };

  const item = map[status];

  return (
    <span
      className={`inline-flex items-center whitespace-nowrap px-2.5 py-0.5 rounded-full text-[12px] font-medium ${item.className}`}
    >
      {item.label}
    </span>
  );
}

// ==========================================
// STATUS PERAWATAN
// ==========================================

export function MaintenanceStatusLabel({
  status,
}: {
  status: MaintenanceStatus;
}) {
  const map: Record<
    MaintenanceStatus,
    { label: string; className: string }
  > = {
    terjadwal: {
      label: 'Terjadwal',
      className: 'bg-kemenag-gold-soft text-[#78590C]',
    },
    berlangsung: {
      label: 'Berlangsung',
      className: 'bg-warning-tint text-[#9A3412]',
    },
    selesai: {
      label: 'Selesai',
      className: 'bg-kemenag-green-tint text-kemenag-green-dark',
    },
  };

  const item = map[status];

  return (
    <span
      className={`inline-flex items-center whitespace-nowrap px-2.5 py-0.5 rounded-full text-[12px] font-medium ${item.className}`}
    >
      {item.label}
    </span>
  );
}

// ==========================================
// FOTO KENDARAAN
// ==========================================



export function VehicleThumb({
  src,
  alt,
  category = 'mpv',
  className = 'w-16 h-12',
}: {
  src?: string | null;
  alt: string;
  category?: 'mpv' | 'suv' | 'minibus';
  className?: string;
}) {
  const fallbackImage =
    category === 'minibus'
      ? '/src/assets/images/car_hiace_1797907461814.jpg'
      : '/src/assets/images/car_innova_zenix_1797907461322.jpg';

  const [imageError, setImageError] = useState(false);

  const imageSrc = src && !imageError ? src : fallbackImage;

  return (
    <div
      className={`${className} rounded-md overflow-hidden bg-kemenag-green-tint/70 shrink-0`}
    >
      <img
        src={imageSrc}
        alt={alt}
        className="w-full h-full object-cover"
        onError={() => setImageError(true)}
      />
    </div>
  );
}



// ==========================================
// MODAL
// ==========================================

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  maxWidth = 'max-w-lg',
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: string;
  children: React.ReactNode;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-kemenag-green-dark/45 backdrop-blur-[2px] no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      onClick={onClose}
    >
      <div
        className={`w-full ${maxWidth} max-h-[90vh] overflow-y-auto bg-light-surface-container-lowest border border-light-outline-variant/60 rounded-2xl shadow-xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-light-outline-variant/50">
          <div>
            <h2
              id="modal-title"
              className="font-headline text-[18px] font-semibold text-light-on-surface"
            >
              {title}
            </h2>

            {subtitle && (
              <p className="text-[13px] text-light-on-surface-variant mt-0.5">
                {subtitle}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="w-8 h-8 inline-flex items-center justify-center rounded-md text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}

// ==========================================
// NOTIFIKASI
// ==========================================

export function ToastBanner({
  text,
  tone,
  onClose,
}: {
  text: string;
  tone: 'success' | 'danger' | 'info';
  onClose: () => void;
}) {
  const styles = {
    success: 'bg-kemenag-green-dark text-white border-kemenag-gold/60',
    danger: 'bg-danger text-white border-white/20',
    info: 'bg-light-surface-container-lowest text-light-on-surface border-kemenag-green/40',
  }[tone];

  const Icon =
    tone === 'danger'
      ? AlertCircle
      : tone === 'info'
        ? Info
        : CheckCircle2;

  return (
    <div className="fixed bottom-5 right-5 z-[60] no-print max-w-sm">
      <div
        className={`flex items-center gap-2.5 px-4 py-3 rounded-xl border shadow-lg text-[13px] font-medium ${styles}`}
      >
        <Icon className="w-4 h-4 shrink-0" />
        <span className="flex-1">{text}</span>

        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup notifikasi"
          className="opacity-75 hover:opacity-100 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
