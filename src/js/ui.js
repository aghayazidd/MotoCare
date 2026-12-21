/**
 * Helper pemformatan angka/tanggal Indonesia, sanitasi HTML, Toast, dan Modal Controller.
 */

const MONTH_SHORT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

/**
 * Mengamankan teks user sebelum dirender ke HTML.
 * @param {string | number} value
 * @returns {string}
 */
export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Format angka ke Rupiah standar (contoh: Rp 185.000).
 * @param {number} amount
 * @returns {string}
 */
export function formatRupiah(amount) {
  const num = Math.round(Number(amount) || 0);
  return 'Rp ' + num.toLocaleString('id-ID');
}

/**
 * Format angka nominal ringkas untuk label grafik batang (contoh: 185rb, 1,2jt).
 * @param {number} amount
 * @returns {string}
 */
export function formatCompactRupiah(amount) {
  const num = Math.round(Number(amount) || 0);
  if (num <= 0) return '0';
  if (num >= 1_000_000) {
    const jt = num / 1_000_000;
    return (Number.isInteger(jt) ? jt.toString() : jt.toFixed(1).replace('.', ',')) + 'jt';
  }
  if (num >= 1_000) {
    const rb = Math.round(num / 1_000);
    return `${rb}rb`;
  }
  return num.toString();
}

/**
 * Format angka kilometer dengan pemisah ribuan titik (contoh: 12.500).
 * @param {number} km
 * @returns {string}
 */
export function formatKm(km) {
  return (Math.round(Number(km) || 0)).toLocaleString('id-ID');
}

/**
 * Format tanggal ke format Indonesia ringkas (contoh: 25 Des 2026).
 * @param {string | Date} input
 * @returns {string}
 */
export function formatDateID(input) {
  let date;
  if (input instanceof Date) {
    date = input;
  } else {
    const [y, m, d] = String(input || '').split('-').map(Number);
    if (!y || !m || !d) return '-';
    date = new Date(y, m - 1, d);
  }
  const day = date.getDate();
  const monthName = MONTH_SHORT_ID[date.getMonth()] || '';
  const year = date.getFullYear();
  return `${day} ${monthName} ${year}`;
}

/**
 * Mengembalikan nama bulan singkat Indonesia berdasarkan index 0-11.
 * @param {number} monthIndex
 * @returns {string}
 */
export function getShortMonthID(monthIndex) {
  return MONTH_SHORT_ID[monthIndex] || '';
}

/**
 * Menampilkan Toast Notification in-app.
 * @param {string} message
 * @param {'info' | 'safe' | 'warn' | 'danger'} [tone]
 * @param {number} [duration]
 */
export function showToast(message, tone = 'info', duration = 3800) {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast ${tone}`;
  toast.setAttribute('role', 'status');

  const textEl = document.createElement('span');
  textEl.textContent = message;

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'toast-close';
  closeBtn.setAttribute('aria-label', 'Tutup notifikasi');
  closeBtn.innerHTML = '&times;';

  const removeToast = () => {
    if (toast.parentNode) {
      toast.parentNode.removeChild(toast);
    }
  };

  closeBtn.addEventListener('click', removeToast);
  toast.appendChild(textEl);
  toast.appendChild(closeBtn);
  container.appendChild(toast);

  if (duration > 0) {
    window.setTimeout(removeToast, duration);
  }
}

/* ==========================================================================
   Modal Controller
   ========================================================================== */
let lastFocusedElement = null;

export function closeModal() {
  const overlay = document.getElementById('modal-overlay');
  const body = document.getElementById('modal-body');
  if (!overlay || overlay.hidden) return;

  overlay.hidden = true;
  overlay.setAttribute('aria-hidden', 'true');
  if (body) body.innerHTML = '';

  if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
    lastFocusedElement.focus();
  }
  lastFocusedElement = null;
}

/**
 * Membuka modal dengan konten HTML dinamis.
 * @param {{ title: string, html: string, onMount?: (bodyEl: HTMLElement) => void }} options
 */
export function openModal({ title, html, onMount }) {
  const overlay = document.getElementById('modal-overlay');
  const titleEl = document.getElementById('modal-title');
  const bodyEl = document.getElementById('modal-body');
  if (!overlay || !titleEl || !bodyEl) return;

  lastFocusedElement = document.activeElement;
  titleEl.textContent = title;
  bodyEl.innerHTML = html;

  overlay.hidden = false;
  overlay.setAttribute('aria-hidden', 'false');

  if (typeof onMount === 'function') {
    onMount(bodyEl);
  }

  const firstInput = bodyEl.querySelector('input, select, textarea, button');
  if (firstInput && typeof firstInput.focus === 'function') {
    window.requestAnimationFrame(() => firstInput.focus());
  }
}

export function initModalListeners() {
  const overlay = document.getElementById('modal-overlay');
  const closeBtn = document.getElementById('modal-close-btn');

  if (closeBtn) {
    closeBtn.addEventListener('click', closeModal);
  }

  if (overlay) {
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) {
        closeModal();
      }
    });
  }

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closeModal();
    }
  });
}
