import { REMINDER_STATUS } from './constants.js';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Mengurai string tanggal YYYY-MM-DD ke objek Date lokal pada jam 00:00:00.
 * @param {string} isoDate
 * @returns {Date}
 */
export function parseLocalDate(isoDate) {
  const [y, m, d] = String(isoDate || '').split('-').map(Number);
  if (!y || !m || !d) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return today;
  }
  return new Date(y, m - 1, d, 0, 0, 0, 0);
}

/**
 * Menambahkan sejumlah hari ke tanggal YYYY-MM-DD dan mengembalikan Date baru.
 * @param {string} isoDate
 * @param {number} days
 * @returns {Date}
 */
export function addDaysToDate(isoDate, days) {
  const date = parseLocalDate(isoDate);
  date.setDate(date.getDate() + Number(days || 0));
  return date;
}

/**
 * Menghitung selisih hari (target - base) dalam bilangan bulat.
 * @param {Date} targetDate
 * @param {Date} baseDate
 * @returns {number}
 */
export function diffDays(targetDate, baseDate) {
  const t = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate());
  const b = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  return Math.round((t.getTime() - b.getTime()) / MS_PER_DAY);
}

/**
 * Base class OOP untuk aturan pengingat servis motor.
 */
export class ReminderRule {
  /**
   * @param {number} intervalValue
   */
  constructor(intervalValue) {
    if (new.target === ReminderRule) {
      throw new Error('ReminderRule adalah abstract base class dan harus di-extend.');
    }
    this.intervalValue = Number(intervalValue) || 0;
  }

  /**
   * Mengevaluasi aturan terhadap kondisi motor saat ini.
   * @param {{ currentKm: number, currentDate: Date }} _context
   */
  evaluate(_context) {
    throw new Error('Method evaluate() wajib diimplementasikan oleh subclass.');
  }
}

/**
 * Subclass aturan pengingat berbasis jarak tempuh (Odometer KM).
 */
export class KilometerReminderRule extends ReminderRule {
  /**
   * @param {number} intervalKm
   * @param {number} lastServiceKm
   */
  constructor(intervalKm, lastServiceKm) {
    super(intervalKm);
    this.intervalKm = Number(intervalKm) || 0;
    this.lastServiceKm = Number(lastServiceKm) || 0;
  }

  /**
   * @param {{ currentKm: number }} context
   */
  evaluate(context) {
    if (this.intervalKm <= 0) {
      return null;
    }

    const currentKm = Number(context.currentKm) || 0;
    const targetKm = this.lastServiceKm + this.intervalKm;
    const traveledKm = Math.max(0, currentKm - this.lastServiceKm);
    const remainingKm = targetKm - currentKm;
    const rawProgress = (traveledKm / this.intervalKm) * 100;
    const progress = Math.min(100, Math.max(0, Math.round(rawProgress)));

    // Ambang "Segera Servis": sisa <= 250 km atau pemakaian >= 80%
    const dueSoonThresholdKm = Math.min(300, Math.round(this.intervalKm * 0.2));

    let status = REMINDER_STATUS.UPCOMING;
    if (remainingKm <= 0) {
      status = REMINDER_STATUS.OVERDUE;
    } else if (remainingKm <= dueSoonThresholdKm || rawProgress >= 80) {
      status = REMINDER_STATUS.DUE_SOON;
    }

    return {
      type: 'km',
      targetKm,
      remainingKm,
      progress,
      status,
    };
  }
}

/**
 * Subclass aturan pengingat berbasis waktu (Interval Hari).
 */
export class DateReminderRule extends ReminderRule {
  /**
   * @param {number} intervalDays
   * @param {string} lastServiceDateISO
   */
  constructor(intervalDays, lastServiceDateISO) {
    super(intervalDays);
    this.intervalDays = Number(intervalDays) || 0;
    this.lastServiceDateISO = lastServiceDateISO;
  }

  /**
   * @param {{ currentDate: Date }} context
   */
  evaluate(context) {
    if (this.intervalDays <= 0 || !this.lastServiceDateISO) {
      return null;
    }

    const currentDate = context.currentDate || new Date();
    const lastDate = parseLocalDate(this.lastServiceDateISO);
    const targetDate = addDaysToDate(this.lastServiceDateISO, this.intervalDays);

    const elapsedDays = Math.max(0, diffDays(currentDate, lastDate));
    const remainingDays = diffDays(targetDate, currentDate);
    const rawProgress = (elapsedDays / this.intervalDays) * 100;
    const progress = Math.min(100, Math.max(0, Math.round(rawProgress)));

    const dueSoonThresholdDays = Math.min(10, Math.max(5, Math.round(this.intervalDays * 0.2)));

    let status = REMINDER_STATUS.UPCOMING;
    if (remainingDays <= 0) {
      status = REMINDER_STATUS.OVERDUE;
    } else if (remainingDays <= dueSoonThresholdDays || rawProgress >= 80) {
      status = REMINDER_STATUS.DUE_SOON;
    }

    return {
      type: 'date',
      targetDate,
      remainingDays,
      progress,
      status,
    };
  }
}

/**
 * Evaluator komposit yang menggabungkan KilometerReminderRule dan DateReminderRule
 * untuk menghasilkan status prioritas tertinggi, sisa jarak/hari, dan progress bar.
 */
export class CompositeReminderEvaluator {
  static STATUS_PRIORITY = {
    [REMINDER_STATUS.UPCOMING]: 1,
    [REMINDER_STATUS.DUE_SOON]: 2,
    [REMINDER_STATUS.OVERDUE]: 3,
  };

  /**
   * @param {object} reminder
   * @param {object} motor
   * @param {Date} [referenceDate]
   */
  static evaluate(reminder, motor, referenceDate = new Date()) {
    const kmRule =
      Number(reminder.intervalKm) > 0
        ? new KilometerReminderRule(reminder.intervalKm, reminder.lastServiceKm)
        : null;

    const dateRule =
      Number(reminder.intervalDays) > 0
        ? new DateReminderRule(reminder.intervalDays, reminder.lastServiceDate)
        : null;

    const context = {
      currentKm: motor ? motor.odometer : 0,
      currentDate: referenceDate,
    };

    const kmEval = kmRule ? kmRule.evaluate(context) : null;
    const dateEval = dateRule ? dateRule.evaluate(context) : null;
    const results = [kmEval, dateEval].filter(Boolean);

    if (results.length === 0) {
      return {
        status: REMINDER_STATUS.UPCOMING,
        progress: 0,
        kmEval: null,
        dateEval: null,
      };
    }

    // Ambil status terberat (TERLAMBAT > SEGERA SERVIS > MENDATANG)
    let worstStatus = REMINDER_STATUS.UPCOMING;
    let maxProgress = 0;

    for (const res of results) {
      if (
        CompositeReminderEvaluator.STATUS_PRIORITY[res.status] >
        CompositeReminderEvaluator.STATUS_PRIORITY[worstStatus]
      ) {
        worstStatus = res.status;
      }
      if (res.progress > maxProgress) {
        maxProgress = res.progress;
      }
    }

    return {
      status: worstStatus,
      progress: maxProgress,
      kmEval,
      dateEval,
    };
  }
}
