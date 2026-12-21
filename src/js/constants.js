/**
 * Konstanta aplikasi MotoCare, daftar kategori servis, preset jadwal standar, dan ikon SVG.
 */

export const STORAGE_KEYS = {
  MOTORS: 'motocare_motors',
  ACTIVE_MOTOR_ID: 'motocare_active_motor_id',
  RECORDS: 'motocare_records',
  REMINDERS: 'motocare_reminders',
};

export const SERVICE_CATEGORIES = [
  'Ganti Oli Mesin',
  'Servis Rantai/CVT',
  'Kampas Rem',
  'Ban',
  'Busi',
  'Filter Udara',
  'Servis Berkala',
  'Lainnya',
];

export const REMINDER_STATUS = {
  UPCOMING: 'MENDATANG',
  DUE_SOON: 'SEGERA SERVIS',
  OVERDUE: 'TERLAMBAT',
};

/**
 * Template jadwal perawatan standar untuk fitur "Isi Preset Standar".
 */
export const STANDARD_REMINDER_PRESETS = [
  {
    title: 'Ganti Oli Mesin',
    category: 'Ganti Oli Mesin',
    intervalKm: 2000,
    intervalDays: 60,
  },
  {
    title: 'Cek & Lumasi Rantai',
    category: 'Servis Rantai/CVT',
    intervalKm: 1000,
    intervalDays: 30,
  },
  {
    title: 'Cek Kampas Rem',
    category: 'Kampas Rem',
    intervalKm: 6000,
    intervalDays: 150,
  },
  {
    title: 'Ganti Busi & Filter',
    category: 'Busi',
    intervalKm: 8000,
    intervalDays: 180,
  },
  {
    title: 'Servis Berkala & Injeksi',
    category: 'Servis Berkala',
    intervalKm: 4000,
    intervalDays: 120,
  },
];

/**
 * Mengembalikan SVG ikon ringkas sesuai kategori servis.
 * @param {string} category
 * @returns {string}
 */
export function getCategoryIconSvg(category) {
  switch (category) {
    case 'Ganti Oli Mesin':
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="18" height="18"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/></svg>`;
    case 'Servis Rantai/CVT':
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="18" height="18"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`;
    case 'Kampas Rem':
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="18" height="18"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><path d="M16.2 7.8l2.5-2.5"/></svg>`;
    case 'Ban':
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="18" height="18"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><path d="M12 3v4.5M12 16.5V21M3 12h4.5M16.5 12H21"/></svg>`;
    case 'Busi':
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="18" height="18"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg>`;
    case 'Filter Udara':
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="18" height="18"><path d="M9.59 4.59A2 2 0 1 1 11 8H2m10.59 11.41A2 2 0 1 0 14 16H2m15.73-8.27A2.5 2.5 0 1 1 19.5 12H2"/></svg>`;
    case 'Servis Berkala':
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="18" height="18"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>`;
    default:
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="18" height="18"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h10M7 13h6"/></svg>`;
  }
}
