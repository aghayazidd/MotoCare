import { STORAGE_KEYS } from './constants.js';

/**
 * Mengembalikan string tanggal YYYY-MM-DD relatif terhadap hari ini.
 * @param {number} offsetDays
 * @returns {string}
 */
export function getRelativeDateISO(offsetDays = 0) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Membuat ID unik ringan untuk entitas lokal.
 * @param {string} prefix
 * @returns {string}
 */
export function createId(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Menyusun data demo awal untuk Yamaha XSR 155 (12.500 km)
 * dengan 6 riwayat servis periode Juli–Desember 2026 totaling tepat Rp 1.105.000.
 */
export function createSeedData() {
  const motorId = 'motor_xsr155_demo';

  const motors = [
    {
      id: motorId,
      name: 'Yamaha XSR 155',
      type: 'Sport Heritage',
      plate: 'B 4821 XYZ',
      year: 2023,
      odometer: 12500,
    },
  ];

  // 6 riwayat servis (Juli–Desember 2026), total tepat Rp 1.105.000
  const records = [
    {
      id: 'rec_demo_des',
      motorId,
      category: 'Ganti Oli Mesin',
      date: '2026-12-08',
      odometer: 12100,
      cost: 185000,
      notes: 'Oli full synthetic 10W-40 + cek ring pembuangan oli.',
    },
    {
      id: 'rec_demo_nov',
      motorId,
      category: 'Servis Rantai/CVT',
      date: '2026-11-16',
      odometer: 11500,
      cost: 85000,
      notes: 'Setel ketegangan rantai, pembersihan kerak & pelumasan chain lube.',
    },
    {
      id: 'rec_demo_okt',
      motorId,
      category: 'Filter Udara',
      date: '2026-10-20',
      odometer: 10800,
      cost: 115000,
      notes: 'Ganti filter udara OEM karena mulai berdebu dan tarikan berat.',
    },
    {
      id: 'rec_demo_sep',
      motorId,
      category: 'Kampas Rem',
      date: '2026-09-14',
      odometer: 10100,
      cost: 165000,
      notes: 'Penggantian kampas rem depan dan pengecekan minyak rem.',
    },
    {
      id: 'rec_demo_agu',
      motorId,
      category: 'Ban',
      date: '2026-08-19',
      odometer: 9400,
      cost: 370000,
      notes: 'Ganti ban belakang tubeless 140/70-17 + balancing & pentil baru.',
    },
    {
      id: 'rec_demo_jul',
      motorId,
      category: 'Servis Berkala',
      date: '2026-07-12',
      odometer: 8800,
      cost: 185000,
      notes: 'Servis berkala, pembersihan throttle body & pengecekan injeksi.',
    },
  ];

  // 3 pengingat servis aktif: 1 Mendatang, 1 Segera Servis, 1 Terlambat (terhadap 12.500 km & hari ini)
  const reminders = [
    {
      id: 'rem_demo_1',
      motorId,
      title: 'Ganti Oli Mesin',
      category: 'Ganti Oli Mesin',
      intervalKm: 2000,
      intervalDays: 60,
      lastServiceKm: 12100, // Target 14.100 km -> sisa 1.600 km (MENDATANG)
      lastServiceDate: getRelativeDateISO(-13), // Sisa 47 hari
      active: true,
    },
    {
      id: 'rem_demo_2',
      motorId,
      title: 'Cek & Lumasi Rantai',
      category: 'Servis Rantai/CVT',
      intervalKm: 1000,
      intervalDays: 30,
      lastServiceKm: 11650, // Target 12.650 km -> sisa 150 km (SEGERA SERVIS)
      lastServiceDate: getRelativeDateISO(-25), // Sisa 5 hari
      active: true,
    },
    {
      id: 'rem_demo_3',
      motorId,
      title: 'Ganti Busi & Filter',
      category: 'Busi',
      intervalKm: 8000,
      intervalDays: 180,
      lastServiceKm: 4200, // Target 12.200 km -> lewat 300 km (TERLAMBAT)
      lastServiceDate: getRelativeDateISO(-195), // Lewat 15 hari
      active: true,
    },
  ];

  return {
    motors,
    activeMotorId: motorId,
    records,
    reminders,
  };
}

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

/**
 * Memeriksa apakah store yang tersimpan masih merupakan data demo versi lama (4 record Rp 550.000)
 * agar otomatis diperbarui ke seed 6 bulan Juli–Desember 2026 (Rp 1.105.000) tanpa mengganggu data kustom user.
 */
function isLegacyDemoStore(motors, records) {
  if (!Array.isArray(motors) || motors.length !== 1) return false;
  if (motors[0].id !== 'motor_xsr155_demo') return false;
  if (!Array.isArray(records) || records.length !== 4) return false;
  const legacyIds = new Set(['rec_demo_1', 'rec_demo_2', 'rec_demo_3', 'rec_demo_4']);
  return records.every((r) => legacyIds.has(r.id));
}

/**
 * Memuat seluruh state dari localStorage, atau melakukan auto-seed jika kosong.
 */
export function loadOrSeedStore() {
  const existingMotors = readJson(STORAGE_KEYS.MOTORS, null);
  if (!Array.isArray(existingMotors) || existingMotors.length === 0) {
    return resetDemoStore();
  }

  const records = readJson(STORAGE_KEYS.RECORDS, []);
  if (isLegacyDemoStore(existingMotors, records)) {
    return resetDemoStore();
  }

  const motors = existingMotors;
  let activeMotorId = localStorage.getItem(STORAGE_KEYS.ACTIVE_MOTOR_ID);
  if (!activeMotorId || !motors.some((m) => m.id === activeMotorId)) {
    activeMotorId = motors[0].id;
    localStorage.setItem(STORAGE_KEYS.ACTIVE_MOTOR_ID, activeMotorId);
  }

  const reminders = readJson(STORAGE_KEYS.REMINDERS, []);

  return {
    motors,
    activeMotorId,
    records: Array.isArray(records) ? records : [],
    reminders: Array.isArray(reminders) ? reminders : [],
  };
}

/**
 * Menyimpan seluruh state ke localStorage secara terstruktur.
 */
export function saveStore(state) {
  writeJson(STORAGE_KEYS.MOTORS, state.motors);
  localStorage.setItem(STORAGE_KEYS.ACTIVE_MOTOR_ID, state.activeMotorId || '');
  writeJson(STORAGE_KEYS.RECORDS, state.records);
  writeJson(STORAGE_KEYS.REMINDERS, state.reminders);
}

/**
 * Mengembalikan localStorage ke data demo awal.
 */
export function resetDemoStore() {
  const seed = createSeedData();
  saveStore(seed);
  return seed;
}
