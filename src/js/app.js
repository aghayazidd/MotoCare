import { ExpensesBarChart } from './chart.js';
import {
  REMINDER_STATUS,
  SERVICE_CATEGORIES,
  STANDARD_REMINDER_PRESETS,
  getCategoryIconSvg,
} from './constants.js';
import { CompositeReminderEvaluator } from './reminders.js';
import {
  createId,
  getRelativeDateISO,
  loadOrSeedStore,
  resetDemoStore,
  saveStore,
} from './storage.js';
import {
  closeModal,
  escapeHtml,
  formatDateID,
  formatKm,
  formatRupiah,
  getShortMonthID,
  initModalListeners,
  openModal,
  showToast,
} from './ui.js';

/**
 * State utama aplikasi MotoCare
 */
let store = loadOrSeedStore();
let activeTab = 'dashboard';
let historySearchQuery = '';
let historyCategoryFilter = 'all';
let historySortBy = 'newest';
let expensePeriodFilter = 'all'; // 'all' | 'month' | 'custom'
let expenseStartDate = '2026-07-01';
let expenseEndDate = '2026-12-31';

/** @type {ExpensesBarChart | null} */
let expensesChart = null;

/* ==========================================================================
   Helper Data Motor Aktif
   ========================================================================== */
function getActiveMotor() {
  return store.motors.find((m) => m.id === store.activeMotorId) || store.motors[0] || null;
}

function getActiveMotorRecords() {
  const motor = getActiveMotor();
  if (!motor) return [];
  return store.records.filter((r) => r.motorId === motor.id);
}

function getActiveMotorReminders() {
  const motor = getActiveMotor();
  if (!motor) return [];
  return store.reminders.filter((rem) => rem.motorId === motor.id);
}

function persistAndRender() {
  saveStore(store);
  renderAll();
}

/* ==========================================================================
   Splash Screen (1.5 detik)
   ========================================================================== */
function initSplashScreen() {
  const splash = document.getElementById('splash-screen');
  if (!splash) return;

  window.setTimeout(() => {
    splash.classList.add('is-leaving');
    window.setTimeout(() => {
      splash.hidden = true;
    }, 460);
  }, 1500);
}

/* ==========================================================================
   Sidebar Drawer Responsif & Navigasi 4 Tab Utama
   ========================================================================== */
function setMobileSidebarOpen(open) {
  const sidebar = document.getElementById('app-sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');
  const toggleBtn = document.getElementById('btn-menu-toggle');
  if (!sidebar || !backdrop) return;

  sidebar.classList.toggle('is-open', open);
  backdrop.hidden = !open;
  if (toggleBtn) {
    toggleBtn.setAttribute('aria-expanded', String(open));
  }
}

function renderSidebarFooter() {
  const motor = getActiveMotor();
  const infoEl = document.getElementById('sidebar-motor-info');
  const countEl = document.getElementById('sidebar-reminder-count');

  if (!motor || !infoEl) return;

  infoEl.innerHTML = `
    <span class="sidebar-motor-label">Motor Aktif</span>
    <span class="sidebar-motor-name" title="${escapeHtml(motor.name)}">${escapeHtml(motor.name)}</span>
    <div class="sidebar-motor-meta">
      <span class="tabular">${escapeHtml(motor.plate)}</span>
      <span class="sidebar-motor-odo">${formatKm(motor.odometer)} km</span>
    </div>
  `;

  if (countEl) {
    const attentionCount = getActiveMotorReminders()
      .filter((r) => r.active)
      .map((rem) => CompositeReminderEvaluator.evaluate(rem, motor))
      .filter(
        (ev) =>
          ev.status === REMINDER_STATUS.DUE_SOON ||
          ev.status === REMINDER_STATUS.OVERDUE
      ).length;

    if (attentionCount > 0) {
      countEl.textContent = String(attentionCount);
      countEl.hidden = false;
    } else {
      countEl.hidden = true;
    }
  }
}

function switchTab(tabName) {
  activeTab = tabName;

  const panels = {
    dashboard: document.getElementById('tab-dashboard'),
    history: document.getElementById('tab-history'),
    reminder: document.getElementById('tab-reminder'),
    expenses: document.getElementById('tab-expenses'),
  };

  Object.entries(panels).forEach(([name, el]) => {
    if (!el) return;
    const isTarget = name === tabName;
    el.hidden = !isTarget;
    el.classList.toggle('active', isTarget);
  });

  document.querySelectorAll('.sidebar-nav .nav-item').forEach((btn) => {
    const isCurrent = btn.dataset.tab === tabName;
    btn.classList.toggle('active', isCurrent);
    if (isCurrent) {
      btn.setAttribute('aria-current', 'page');
    } else {
      btn.removeAttribute('aria-current');
    }
  });

  setMobileSidebarOpen(false);
  window.scrollTo({ top: 0, behavior: 'auto' });

  // Render ulang grafik canvas saat tab Expenses muncul agar lebar desktop terhitung akurat
  if (tabName === 'expenses') {
    window.requestAnimationFrame(() => renderExpensesTab());
  }
}

/* ==========================================================================
   TAB 1: DASHBOARD (3 KPI Top + 2-Column Split Grid)
   ========================================================================== */
function renderDashboardTab() {
  const motor = getActiveMotor();
  const selectEl = document.getElementById('active-motor-select');
  const heroCardEl = document.getElementById('active-motor-card');
  const statsGridEl = document.getElementById('dashboard-stats-grid');
  const attentionListEl = document.getElementById('dashboard-attention-list');
  const recentHistoryEl = document.getElementById('dashboard-recent-history');

  if (!motor || !selectEl || !heroCardEl || !statsGridEl || !attentionListEl || !recentHistoryEl) {
    return;
  }

  // Dropdown multi-motor
  selectEl.innerHTML = store.motors
    .map(
      (m) =>
        `<option value="${escapeHtml(m.id)}" ${m.id === motor.id ? 'selected' : ''}>${escapeHtml(
          m.name
        )} (${escapeHtml(m.plate)})</option>`
    )
    .join('');

  // Hitung KPI & status pengingat
  const records = getActiveMotorRecords();
  const totalCost = records.reduce((sum, r) => sum + (Number(r.cost) || 0), 0);
  const serviceCount = records.length;

  const reminders = getActiveMotorReminders().filter((r) => r.active);
  const evaluated = reminders.map((rem) => ({
    rem,
    evalResult: CompositeReminderEvaluator.evaluate(rem, motor),
  }));
  const attentionItems = evaluated.filter(
    (item) =>
      item.evalResult.status === REMINDER_STATUS.DUE_SOON ||
      item.evalResult.status === REMINDER_STATUS.OVERDUE
  );
  const overdueCount = attentionItems.filter(
    (item) => item.evalResult.status === REMINDER_STATUS.OVERDUE
  ).length;

  const latestRecord = [...records].sort((a, b) => b.date.localeCompare(a.date))[0] || null;

  // Row 1: 3 KPI Cards sejajar
  statsGridEl.innerHTML = `
    <div class="stat-card">
      <span class="stat-label">Total Biaya Perawatan</span>
      <span class="stat-value cyan">${formatRupiah(totalCost)}</span>
      <span class="stat-sub">Akumulasi riwayat motor aktif</span>
    </div>
    <div class="stat-card">
      <span class="stat-label">Total Servis Tercatat</span>
      <span class="stat-value">${serviceCount} kali</span>
      <span class="stat-sub">${
        latestRecord ? `Terakhir ${formatDateID(latestRecord.date)}` : 'Belum ada catatan'
      }</span>
    </div>
    <div class="stat-card">
      <span class="stat-label">Pengingat Butuh Perhatian</span>
      <span class="stat-value ${attentionItems.length > 0 ? 'warn' : 'safe'}">${
    attentionItems.length > 0 ? `${attentionItems.length} jadwal` : 'Semua Aman'
  }</span>
      <span class="stat-sub">${
        overdueCount > 0
          ? `${overdueCount} jadwal terlambat`
          : attentionItems.length > 0
          ? 'Segera jadwalkan servis'
          : `${reminders.length} jadwal aktif terkendali`
      }</span>
    </div>
  `;

  // Row 2 Left: Kartu Motor Aktif & Odometer
  heroCardEl.innerHTML = `
    <div class="hero-top">
      <div>
        <span class="hero-kicker">Motor Aktif</span>
        <h2 class="hero-motor-name">${escapeHtml(motor.name)}</h2>
        <div class="hero-motor-meta">
          <span>${escapeHtml(motor.type)}</span>
          <span aria-hidden="true">&middot;</span>
          <span class="tabular">${escapeHtml(motor.plate)}</span>
          <span aria-hidden="true">&middot;</span>
          <span class="tabular">${escapeHtml(motor.year)}</span>
        </div>
      </div>
    </div>

    <div class="hero-specs-row">
      <div>
        <span class="hero-spec-label">Tipe</span>
        <span class="hero-spec-val">${escapeHtml(motor.type)}</span>
      </div>
      <div>
        <span class="hero-spec-label">Plat Nomor</span>
        <span class="hero-spec-val tabular">${escapeHtml(motor.plate)}</span>
      </div>
      <div>
        <span class="hero-spec-label">Tahun</span>
        <span class="hero-spec-val tabular">${escapeHtml(motor.year)}</span>
      </div>
    </div>

    <div class="hero-odo-row">
      <div>
        <span class="odo-label">Odometer Saat Ini</span>
        <div class="odo-value">${formatKm(motor.odometer)}<span class="odo-unit">km</span></div>
      </div>
      <button id="btn-update-km" type="button" class="btn btn-primary">Update KM</button>
    </div>
  `;

  document.getElementById('btn-update-km')?.addEventListener('click', openUpdateOdometerModal);

  // Row 2 Right Top: Pengingat Perlu Perhatian
  if (attentionItems.length === 0) {
    attentionListEl.innerHTML = `
      <div class="empty-state">
        <p class="empty-state-title">Semua Jadwal Terkendali</p>
        <p class="empty-state-desc" style="margin-bottom:0;">Tidak ada pengingat yang mendekati batas atau terlambat untuk ${escapeHtml(
          motor.name
        )}.</p>
      </div>
    `;
  } else {
    attentionListEl.innerHTML = attentionItems
      .sort((a, b) => b.evalResult.progress - a.evalResult.progress)
      .slice(0, 3)
      .map(({ rem, evalResult }) => {
        const badgeClass =
          evalResult.status === REMINDER_STATUS.OVERDUE ? 'danger' : 'warn';
        return `
          <div class="attention-row">
            <div class="attention-row-head">
              <h3 class="attention-row-title">${escapeHtml(rem.title)}</h3>
              <span class="status-badge ${badgeClass}">${escapeHtml(evalResult.status)}</span>
            </div>
            <p class="attention-row-sub">${escapeHtml(formatReminderSummaryText(evalResult))}</p>
            <div class="progress-track slim">
              <div class="progress-fill ${badgeClass}" style="width: ${evalResult.progress}%"></div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  // Row 2 Right Bottom: 3 Riwayat Servis Terbaru
  const recentRecords = [...records]
    .sort((a, b) => b.date.localeCompare(a.date) || b.odometer - a.odometer)
    .slice(0, 3);

  if (recentRecords.length === 0) {
    recentHistoryEl.innerHTML = `
      <div class="empty-state">
        <p class="empty-state-title">Belum Ada Riwayat Servis</p>
        <p class="empty-state-desc" style="margin-bottom:0;">Klik "+ Catat Servis" untuk mulai mencatat perawatan motor Anda.</p>
      </div>
    `;
  } else {
    recentHistoryEl.innerHTML = recentRecords
      .map(
        (rec) => `
        <div class="compact-history-row">
          <div class="compact-history-info">
            <div class="cat-icon-box" aria-hidden="true">${getCategoryIconSvg(rec.category)}</div>
            <div style="min-width:0;">
              <p class="compact-history-title">${escapeHtml(rec.category)}</p>
              <div class="compact-history-meta">
                <span>${formatDateID(rec.date)}</span>
                <span aria-hidden="true">&middot;</span>
                <span class="tabular">${formatKm(rec.odometer)} km</span>
              </div>
            </div>
          </div>
          <span class="compact-history-cost">${formatRupiah(rec.cost)}</span>
        </div>
      `
      )
      .join('');
  }
}

/* ==========================================================================
   Modal Motor (Tambah / Edit / Hapus) & Update Odometer
   ========================================================================== */
function openMotorFormModal(existingMotor = null) {
  const isEdit = Boolean(existingMotor);
  const currentYear = new Date().getFullYear();

  openModal({
    title: isEdit ? 'Edit Data Motor' : 'Tambah Motor Baru',
    html: `
      <form id="motor-form" class="form-stack" novalidate>
        <div class="form-group">
          <label for="motor-name">Nama Motor</label>
          <input id="motor-name" type="text" class="input-control" placeholder="Contoh: Yamaha NMAX 155" value="${escapeHtml(
            existingMotor ? existingMotor.name : ''
          )}" required />
        </div>
        <div class="form-group">
          <label for="motor-type">Merk / Tipe</label>
          <input id="motor-type" type="text" class="input-control" placeholder="Contoh: Maxi Scooter / Sport" value="${escapeHtml(
            existingMotor ? existingMotor.type : ''
          )}" required />
        </div>
        <div class="form-grid-2">
          <div class="form-group">
            <label for="motor-plate">Plat Nomor</label>
            <input id="motor-plate" type="text" class="input-control" placeholder="B 1234 ABC" value="${escapeHtml(
              existingMotor ? existingMotor.plate : ''
            )}" required />
          </div>
          <div class="form-group">
            <label for="motor-year">Tahun</label>
            <input id="motor-year" type="number" class="input-control" min="1980" max="${
              currentYear + 1
            }" value="${escapeHtml(existingMotor ? existingMotor.year : currentYear)}" required />
          </div>
        </div>
        <div class="form-group">
          <label for="motor-odometer">Odometer Saat Ini (km)</label>
          <input id="motor-odometer" type="number" class="input-control tabular" min="0" step="1" value="${escapeHtml(
            existingMotor ? existingMotor.odometer : 0
          )}" required />
        </div>
        <p id="motor-form-error" class="form-error" hidden></p>
        <div class="modal-actions ${isEdit ? 'split' : ''}">
          ${
            isEdit
              ? `<button id="btn-delete-motor" type="button" class="btn btn-danger btn-sm">Hapus Motor</button>`
              : ''
          }
          <div style="display:flex; gap:8px;">
            <button type="button" class="btn btn-ghost btn-sm" id="btn-cancel-motor">Batal</button>
            <button type="submit" class="btn btn-primary btn-sm">${
              isEdit ? 'Simpan Perubahan' : 'Simpan Motor'
            }</button>
          </div>
        </div>
      </form>
    `,
    onMount(bodyEl) {
      const form = bodyEl.querySelector('#motor-form');
      const errEl = bodyEl.querySelector('#motor-form-error');
      const cancelBtn = bodyEl.querySelector('#btn-cancel-motor');
      const deleteBtn = bodyEl.querySelector('#btn-delete-motor');

      if (cancelBtn) cancelBtn.addEventListener('click', closeModal);

      if (deleteBtn && existingMotor) {
        deleteBtn.addEventListener('click', () => {
          if (store.motors.length <= 1) {
            errEl.textContent = 'Minimal harus ada 1 motor aktif di aplikasi.';
            errEl.hidden = false;
            return;
          }
          openConfirmModal({
            title: 'Hapus Motor?',
            message: `Motor "${existingMotor.name}" beserta seluruh riwayat servis dan pengingatnya akan dihapus.`,
            confirmText: 'Ya, Hapus',
            danger: true,
            onConfirm: () => {
              store.motors = store.motors.filter((m) => m.id !== existingMotor.id);
              store.records = store.records.filter((r) => r.motorId !== existingMotor.id);
              store.reminders = store.reminders.filter((rem) => rem.motorId !== existingMotor.id);
              if (store.activeMotorId === existingMotor.id) {
                store.activeMotorId = store.motors[0]?.id || '';
              }
              persistAndRender();
              showToast(`Motor "${existingMotor.name}" berhasil dihapus.`, 'info');
            },
          });
        });
      }

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = bodyEl.querySelector('#motor-name').value.trim();
        const type = bodyEl.querySelector('#motor-type').value.trim();
        const plate = bodyEl.querySelector('#motor-plate').value.trim().toUpperCase();
        const year = parseInt(bodyEl.querySelector('#motor-year').value, 10);
        const odometer = parseInt(bodyEl.querySelector('#motor-odometer').value, 10);

        if (!name || !type || !plate) {
          errEl.textContent = 'Nama motor, tipe, dan plat nomor wajib diisi.';
          errEl.hidden = false;
          return;
        }
        if (Number.isNaN(year) || year < 1980 || year > currentYear + 1) {
          errEl.textContent = 'Tahun motor tidak valid.';
          errEl.hidden = false;
          return;
        }
        if (Number.isNaN(odometer) || odometer < 0) {
          errEl.textContent = 'Odometer tidak boleh bernilai negatif.';
          errEl.hidden = false;
          return;
        }

        if (isEdit) {
          const idx = store.motors.findIndex((m) => m.id === existingMotor.id);
          if (idx !== -1) {
            store.motors[idx] = { ...existingMotor, name, type, plate, year, odometer };
          }
          closeModal();
          persistAndRender();
          showToast(`Data "${name}" berhasil diperbarui.`, 'safe');
        } else {
          const newId = createId('motor');
          store.motors.push({ id: newId, name, type, plate, year, odometer });
          store.activeMotorId = newId;
          closeModal();
          persistAndRender();
          showToast(`Motor "${name}" ditambahkan dan diaktifkan.`, 'safe');
        }
      });
    },
  });
}

function openUpdateOdometerModal() {
  const motor = getActiveMotor();
  if (!motor) return;

  openModal({
    title: 'Update Odometer',
    html: `
      <form id="odo-form" class="form-stack" novalidate>
        <p class="confirm-copy" style="margin-bottom:4px;">
          Motor: <strong>${escapeHtml(motor.name)}</strong><br/>
          Odometer saat ini: <strong class="tabular">${formatKm(motor.odometer)} km</strong>
        </p>
        <div class="form-group">
          <label for="new-odometer-input">Angka Odometer Baru (km)</label>
          <input
            id="new-odometer-input"
            type="number"
            class="input-control tabular"
            min="${motor.odometer}"
            step="1"
            value="${motor.odometer}"
            required
          />
        </div>
        <p id="odo-form-error" class="form-error" hidden></p>
        <div class="modal-actions">
          <button type="button" class="btn btn-ghost btn-sm" id="btn-cancel-odo">Batal</button>
          <button type="submit" class="btn btn-primary btn-sm">Simpan KM</button>
        </div>
      </form>
    `,
    onMount(bodyEl) {
      const form = bodyEl.querySelector('#odo-form');
      const errEl = bodyEl.querySelector('#odo-form-error');
      const cancelBtn = bodyEl.querySelector('#btn-cancel-odo');
      const input = bodyEl.querySelector('#new-odometer-input');

      if (cancelBtn) cancelBtn.addEventListener('click', closeModal);

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const nextKm = parseInt(input.value, 10);

        if (Number.isNaN(nextKm)) {
          errEl.textContent = 'Masukkan angka odometer yang valid.';
          errEl.hidden = false;
          return;
        }

        if (nextKm < motor.odometer) {
          errEl.textContent = `Angka odometer baru tidak boleh lebih kecil dari odometer saat ini (${formatKm(
            motor.odometer
          )} km).`;
          errEl.hidden = false;
          return;
        }

        motor.odometer = nextKm;
        closeModal();
        persistAndRender();
        showToast(`Odometer ${motor.name} diperbarui ke ${formatKm(nextKm)} km.`, 'safe');
      });
    },
  });
}

/* ==========================================================================
   TAB 2: HISTORY (Horizontal Filter Bar + Wide Data Table)
   ========================================================================== */
function renderHistoryTab() {
  const motor = getActiveMotor();
  const subtitleEl = document.getElementById('history-motor-subtitle');
  const filterSelect = document.getElementById('history-filter-category');
  const sortSelect = document.getElementById('history-sort-by');
  const summaryEl = document.getElementById('history-result-summary');
  const containerEl = document.getElementById('history-table-container');

  if (!motor || !subtitleEl || !filterSelect || !sortSelect || !containerEl) return;

  subtitleEl.textContent = `${motor.name} · ${motor.plate} · Odometer ${formatKm(motor.odometer)} km`;

  filterSelect.innerHTML = [
    `<option value="all" ${historyCategoryFilter === 'all' ? 'selected' : ''}>Semua Kategori</option>`,
    ...SERVICE_CATEGORIES.map(
      (cat) =>
        `<option value="${escapeHtml(cat)}" ${
          historyCategoryFilter === cat ? 'selected' : ''
        }>${escapeHtml(cat)}</option>`
    ),
  ].join('');
  sortSelect.value = historySortBy;

  let items = getActiveMotorRecords();
  if (historyCategoryFilter !== 'all') {
    items = items.filter((r) => r.category === historyCategoryFilter);
  }
  if (historySearchQuery.trim()) {
    const q = historySearchQuery.trim().toLowerCase();
    items = items.filter(
      (r) =>
        r.category.toLowerCase().includes(q) ||
        String(r.notes || '').toLowerCase().includes(q) ||
        String(r.date || '').includes(q)
    );
  }

  items = [...items].sort((a, b) => {
    if (historySortBy === 'oldest') {
      return a.date.localeCompare(b.date) || a.odometer - b.odometer;
    }
    if (historySortBy === 'highest_cost') {
      return b.cost - a.cost || b.date.localeCompare(a.date);
    }
    return b.date.localeCompare(a.date) || b.odometer - a.odometer;
  });

  const filteredSum = items.reduce((sum, r) => sum + (Number(r.cost) || 0), 0);
  if (summaryEl) {
    summaryEl.textContent = `${items.length} catatan · ${formatRupiah(filteredSum)}`;
  }

  if (items.length === 0) {
    containerEl.innerHTML = `
      <div class="empty-state" style="border:none;">
        <p class="empty-state-title">Tidak Ada Catatan Servis</p>
        <p class="empty-state-desc">Tidak ditemukan riwayat yang sesuai filter atau belum ada servis tercatat.</p>
        <button id="btn-empty-add-service" type="button" class="btn btn-primary btn-sm">+ Catat Servis</button>
      </div>
    `;
    document.getElementById('btn-empty-add-service')?.addEventListener('click', () => openServiceFormModal());
    return;
  }

  containerEl.innerHTML = `
    <div class="table-scroll-wrap">
      <table class="history-table">
        <thead>
          <tr>
            <th>Kategori Servis</th>
            <th>Tanggal</th>
            <th class="col-num">Odometer</th>
            <th>Catatan</th>
            <th class="col-num">Biaya</th>
            <th class="col-actions">Aksi</th>
          </tr>
        </thead>
        <tbody>
          ${items
            .map(
              (rec) => `
              <tr>
                <td>
                  <div class="table-cat-cell">
                    <div class="cat-icon-box" aria-hidden="true">${getCategoryIconSvg(rec.category)}</div>
                    <span>${escapeHtml(rec.category)}</span>
                  </div>
                </td>
                <td style="white-space:nowrap;">${formatDateID(rec.date)}</td>
                <td class="col-num tabular">${formatKm(rec.odometer)} km</td>
                <td class="table-notes-cell">${rec.notes ? escapeHtml(rec.notes) : '<span style="color:var(--text-muted);">-</span>'}</td>
                <td class="col-num table-cost-val">${formatRupiah(rec.cost)}</td>
                <td class="col-actions">
                  <div class="table-action-group">
                    <button type="button" class="icon-action-btn edit-record-btn" data-id="${escapeHtml(
                      rec.id
                    )}" aria-label="Edit riwayat ${escapeHtml(rec.category)}" title="Edit">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="15" height="15">
                        <path d="M12 20h9" />
                        <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                      </svg>
                    </button>
                    <button type="button" class="icon-action-btn delete delete-record-btn" data-id="${escapeHtml(
                      rec.id
                    )}" aria-label="Hapus riwayat ${escapeHtml(rec.category)}" title="Hapus">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="15" height="15">
                        <polyline points="3 6 5 6 21 6" />
                        <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                        <path d="M10 11v6M14 11v6" />
                      </svg>
                    </button>
                  </div>
                </td>
              </tr>
            `
            )
            .join('')}
        </tbody>
      </table>
    </div>
  `;

  containerEl.querySelectorAll('.edit-record-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = store.records.find((r) => r.id === btn.dataset.id);
      if (target) openServiceFormModal(target);
    });
  });

  containerEl.querySelectorAll('.delete-record-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = store.records.find((r) => r.id === btn.dataset.id);
      if (!target) return;
      openConfirmModal({
        title: 'Hapus Riwayat Servis?',
        message: `Catatan "${target.category}" pada ${formatDateID(target.date)} (${formatRupiah(
          target.cost
        )}) akan dihapus permanen.`,
        confirmText: 'Ya, Hapus',
        danger: true,
        onConfirm: () => {
          store.records = store.records.filter((r) => r.id !== target.id);
          persistAndRender();
          showToast('Catatan servis dihapus.', 'info');
        },
      });
    });
  });
}

function openServiceFormModal(existingRecord = null, prefill = null) {
  const motor = getActiveMotor();
  if (!motor) return;

  const isEdit = Boolean(existingRecord);
  const initialCategory = existingRecord
    ? existingRecord.category
    : prefill?.category || SERVICE_CATEGORIES[0];
  const initialDate = existingRecord
    ? existingRecord.date
    : prefill?.date || getRelativeDateISO(0);
  const initialOdo = existingRecord
    ? existingRecord.odometer
    : prefill?.odometer ?? motor.odometer;
  const initialCost = existingRecord ? existingRecord.cost : prefill?.cost ?? '';
  const initialNotes = existingRecord ? existingRecord.notes : prefill?.notes || '';

  openModal({
    title: isEdit ? 'Edit Catatan Servis' : 'Catat Servis Baru',
    html: `
      <form id="service-form" class="form-stack" novalidate>
        <div class="form-group">
          <label for="svc-category">Kategori Servis</label>
          <select id="svc-category" class="input-control select-control" required>
            ${SERVICE_CATEGORIES.map(
              (cat) =>
                `<option value="${escapeHtml(cat)}" ${
                  cat === initialCategory ? 'selected' : ''
                }>${escapeHtml(cat)}</option>`
            ).join('')}
          </select>
        </div>
        <div class="form-grid-2">
          <div class="form-group">
            <label for="svc-date">Tanggal Servis</label>
            <input id="svc-date" type="date" class="input-control" value="${escapeHtml(
              initialDate
            )}" required />
          </div>
          <div class="form-group">
            <label for="svc-odometer">Odometer (km)</label>
            <input id="svc-odometer" type="number" class="input-control tabular" min="0" step="1" value="${escapeHtml(
              initialOdo
            )}" required />
          </div>
        </div>
        <div class="form-group">
          <label for="svc-cost">Biaya Servis (Rp)</label>
          <input id="svc-cost" type="number" class="input-control tabular" min="0" step="500" placeholder="Contoh: 185000" value="${escapeHtml(
            initialCost
          )}" required />
        </div>
        <div class="form-group">
          <label for="svc-notes">Catatan (Opsional)</label>
          <textarea id="svc-notes" class="input-control" placeholder="Contoh: Oli full synthetic, cek tekanan ban...">${escapeHtml(
            initialNotes
          )}</textarea>
        </div>
        <p id="svc-form-error" class="form-error" hidden></p>
        <div class="modal-actions">
          <button type="button" class="btn btn-ghost btn-sm" id="btn-cancel-svc">Batal</button>
          <button type="submit" class="btn btn-primary btn-sm">${
            isEdit ? 'Simpan Perubahan' : 'Simpan Servis'
          }</button>
        </div>
      </form>
    `,
    onMount(bodyEl) {
      const form = bodyEl.querySelector('#service-form');
      const errEl = bodyEl.querySelector('#svc-form-error');
      const cancelBtn = bodyEl.querySelector('#btn-cancel-svc');

      if (cancelBtn) cancelBtn.addEventListener('click', closeModal);

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const category = bodyEl.querySelector('#svc-category').value;
        const date = bodyEl.querySelector('#svc-date').value;
        const odometer = parseInt(bodyEl.querySelector('#svc-odometer').value, 10);
        const cost = parseInt(bodyEl.querySelector('#svc-cost').value, 10);
        const notes = bodyEl.querySelector('#svc-notes').value.trim();

        if (!date) {
          errEl.textContent = 'Tanggal servis wajib diisi.';
          errEl.hidden = false;
          return;
        }
        if (Number.isNaN(odometer) || odometer < 0) {
          errEl.textContent = 'Odometer tidak valid.';
          errEl.hidden = false;
          return;
        }
        if (Number.isNaN(cost) || cost < 0) {
          errEl.textContent = 'Nominal biaya servis tidak valid.';
          errEl.hidden = false;
          return;
        }

        // Logika pintar: perbarui odometer motor aktif jika odometer servis lebih tinggi
        let odoUpdated = false;
        if (odometer > motor.odometer) {
          motor.odometer = odometer;
          odoUpdated = true;
        }

        if (isEdit) {
          const idx = store.records.findIndex((r) => r.id === existingRecord.id);
          if (idx !== -1) {
            store.records[idx] = {
              ...existingRecord,
              category,
              date,
              odometer,
              cost,
              notes,
            };
          }
        } else {
          store.records.push({
            id: createId('rec'),
            motorId: motor.id,
            category,
            date,
            odometer,
            cost,
            notes,
          });
        }

        closeModal();
        persistAndRender();

        if (odoUpdated) {
          showToast(
            `Servis disimpan & odometer ${motor.name} otomatis diperbarui ke ${formatKm(
              odometer
            )} km.`,
            'safe'
          );
        } else {
          showToast(isEdit ? 'Catatan servis diperbarui.' : 'Catatan servis tersimpan.', 'safe');
        }
      });
    },
  });
}

/* ==========================================================================
   TAB 3: REMINDER (Grid 2–3 Kolom — Arsitektur OOP JS)
   ========================================================================== */
function formatReminderSummaryText(evalResult) {
  const parts = [];
  if (evalResult.kmEval) {
    const remKm = evalResult.kmEval.remainingKm;
    if (remKm <= 0) {
      parts.push(`Lewat ${formatKm(Math.abs(remKm))} km`);
    } else {
      parts.push(`Sisa ${formatKm(remKm)} km`);
    }
  }
  if (evalResult.dateEval) {
    const remDays = evalResult.dateEval.remainingDays;
    if (remDays <= 0) {
      parts.push(`lewat ${Math.abs(remDays)} hari`);
    } else {
      parts.push(`${remDays} hari lagi`);
    }
  }
  return parts.join(' · ') || 'Belum ada interval';
}

function formatReminderTargetText(evalResult) {
  const targets = [];
  if (evalResult.kmEval) {
    targets.push(`${formatKm(evalResult.kmEval.targetKm)} km`);
  }
  if (evalResult.dateEval) {
    targets.push(formatDateID(evalResult.dateEval.targetDate));
  }
  return targets.length > 0 ? `Target: ${targets.join(' · ')}` : 'Target belum diatur';
}

function getStatusClass(status) {
  if (status === REMINDER_STATUS.OVERDUE) return 'danger';
  if (status === REMINDER_STATUS.DUE_SOON) return 'warn';
  return 'safe';
}

function renderReminderTab() {
  const motor = getActiveMotor();
  const subtitleEl = document.getElementById('reminder-motor-subtitle');
  const bellCountEl = document.getElementById('bell-alert-count');
  const listEl = document.getElementById('reminder-list');

  if (!motor || !subtitleEl || !bellCountEl || !listEl) return;

  subtitleEl.textContent = `${motor.name} · Odometer ${formatKm(motor.odometer)} km`;

  const reminders = getActiveMotorReminders();
  const evaluatedList = reminders.map((rem) => ({
    rem,
    evalResult: CompositeReminderEvaluator.evaluate(rem, motor),
  }));

  const attentionCount = evaluatedList.filter(
    ({ rem, evalResult }) =>
      rem.active &&
      (evalResult.status === REMINDER_STATUS.DUE_SOON ||
        evalResult.status === REMINDER_STATUS.OVERDUE)
  ).length;

  if (attentionCount > 0) {
    bellCountEl.textContent = String(attentionCount);
    bellCountEl.hidden = false;
  } else {
    bellCountEl.hidden = true;
  }

  if (evaluatedList.length === 0) {
    listEl.innerHTML = `
      <div class="empty-state">
        <p class="empty-state-title">Belum Ada Pengingat Servis</p>
        <p class="empty-state-desc">Tambahkan jadwal pengingat atau gunakan tombol "Isi Preset Standar" di atas.</p>
      </div>
    `;
    return;
  }

  const sorted = [...evaluatedList].sort((a, b) => {
    if (a.rem.active !== b.rem.active) return a.rem.active ? -1 : 1;
    const pA = CompositeReminderEvaluator.STATUS_PRIORITY[a.evalResult.status] || 0;
    const pB = CompositeReminderEvaluator.STATUS_PRIORITY[b.evalResult.status] || 0;
    if (pA !== pB) return pB - pA;
    return b.evalResult.progress - a.evalResult.progress;
  });

  listEl.innerHTML = sorted
    .map(({ rem, evalResult }) => {
      const statusClass = rem.active ? getStatusClass(evalResult.status) : 'muted';
      const statusLabel = rem.active ? evalResult.status : 'NONAKTIF';
      const targetText = formatReminderTargetText(evalResult);
      const summaryText = formatReminderSummaryText(evalResult);

      return `
        <article class="reminder-card ${rem.active ? '' : 'is-inactive'}">
          <div class="reminder-top">
            <div class="reminder-title-wrap">
              <h3 class="reminder-title">${escapeHtml(rem.title)}</h3>
              <div class="reminder-status-row">
                <span class="status-badge ${statusClass}">${escapeHtml(statusLabel)}</span>
                <span class="reminder-summary">${escapeHtml(summaryText)}</span>
              </div>
            </div>
            <label class="toggle-switch" title="Aktifkan/Nonaktifkan pengingat">
              <input
                type="checkbox"
                class="toggle-reminder-input"
                data-id="${escapeHtml(rem.id)}"
                ${rem.active ? 'checked' : ''}
                aria-label="Aktifkan pengingat ${escapeHtml(rem.title)}"
              />
              <span class="toggle-track"></span>
            </label>
          </div>

          <p class="reminder-target">${escapeHtml(targetText)}</p>

          <div class="progress-track" aria-label="Progress interval ${evalResult.progress}%">
            <div class="progress-fill ${statusClass}" style="width: ${evalResult.progress}%"></div>
          </div>

          <div class="reminder-footer">
            <span class="reminder-footer-left tabular">Terakhir: ${formatKm(
              rem.lastServiceKm
            )} km · ${formatDateID(rem.lastServiceDate)}</span>
            <div class="reminder-footer-actions">
              <button
                type="button"
                class="btn btn-safe btn-sm complete-reminder-btn"
                data-id="${escapeHtml(rem.id)}"
              >
                Selesai Servis
              </button>
              <button
                type="button"
                class="icon-action-btn edit-reminder-btn"
                data-id="${escapeHtml(rem.id)}"
                aria-label="Edit pengingat ${escapeHtml(rem.title)}"
                title="Edit"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="15" height="15">
                  <path d="M12 20h9" />
                  <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                </svg>
              </button>
              <button
                type="button"
                class="icon-action-btn delete delete-reminder-btn"
                data-id="${escapeHtml(rem.id)}"
                aria-label="Hapus pengingat ${escapeHtml(rem.title)}"
                title="Hapus"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="15" height="15">
                  <polyline points="3 6 5 6 21 6" />
                  <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                  <path d="M10 11v6M14 11v6" />
                </svg>
              </button>
            </div>
          </div>
        </article>
      `;
    })
    .join('');

  listEl.querySelectorAll('.toggle-reminder-input').forEach((input) => {
    input.addEventListener('change', () => {
      const target = store.reminders.find((r) => r.id === input.dataset.id);
      if (!target) return;
      target.active = input.checked;
      persistAndRender();
      showToast(
        `Pengingat "${target.title}" ${target.active ? 'diaktifkan' : 'dinonaktifkan'}.`,
        'info'
      );
    });
  });

  listEl.querySelectorAll('.complete-reminder-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = store.reminders.find((r) => r.id === btn.dataset.id);
      if (!target) return;
      handleCompleteReminder(target, motor);
    });
  });

  listEl.querySelectorAll('.edit-reminder-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = store.reminders.find((r) => r.id === btn.dataset.id);
      if (target) openReminderFormModal(target);
    });
  });

  listEl.querySelectorAll('.delete-reminder-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = store.reminders.find((r) => r.id === btn.dataset.id);
      if (!target) return;
      openConfirmModal({
        title: 'Hapus Pengingat?',
        message: `Jadwal pengingat "${target.title}" akan dihapus.`,
        confirmText: 'Ya, Hapus',
        danger: true,
        onConfirm: () => {
          store.reminders = store.reminders.filter((r) => r.id !== target.id);
          persistAndRender();
          showToast(`Pengingat "${target.title}" dihapus.`, 'info');
        },
      });
    });
  });
}

function handleCompleteReminder(reminder, motor) {
  const todayISO = getRelativeDateISO(0);
  reminder.lastServiceKm = motor.odometer;
  reminder.lastServiceDate = todayISO;
  reminder.active = true;
  persistAndRender();

  openModal({
    title: 'Servis Selesai Direset',
    html: `
      <p class="confirm-copy">
        Titik awal pengingat <strong>${escapeHtml(
          reminder.title
        )}</strong> telah direset ke <strong class="tabular">${formatKm(
      motor.odometer
    )} km</strong> dan tanggal <strong>${formatDateID(todayISO)}</strong>.
        <br/><br/>
        Apakah Anda ingin langsung mencatat biaya &amp; detail servis ini ke Riwayat Servis?
      </p>
      <div class="modal-actions">
        <button id="btn-skip-log" type="button" class="btn btn-ghost btn-sm">Nanti Saja</button>
        <button id="btn-go-log" type="button" class="btn btn-primary btn-sm">Catat ke History</button>
      </div>
    `,
    onMount(bodyEl) {
      bodyEl.querySelector('#btn-skip-log').addEventListener('click', closeModal);
      bodyEl.querySelector('#btn-go-log').addEventListener('click', () => {
        closeModal();
        switchTab('history');
        openServiceFormModal(null, {
          category: reminder.category || 'Servis Berkala',
          date: todayISO,
          odometer: motor.odometer,
          notes: `Servis rutin: ${reminder.title}`,
        });
      });
    },
  });
}

function openReminderFormModal(existingReminder = null) {
  const motor = getActiveMotor();
  if (!motor) return;

  const isEdit = Boolean(existingReminder);

  openModal({
    title: isEdit ? 'Edit Pengingat Servis' : 'Tambah Pengingat Servis',
    html: `
      <form id="reminder-form" class="form-stack" novalidate>
        <div class="form-group">
          <label for="rem-title">Nama Item Servis</label>
          <input id="rem-title" type="text" class="input-control" placeholder="Contoh: Ganti Oli Mesin" value="${escapeHtml(
            existingReminder ? existingReminder.title : ''
          )}" required />
        </div>
        <div class="form-group">
          <label for="rem-category">Kategori Terkait</label>
          <select id="rem-category" class="input-control select-control">
            ${SERVICE_CATEGORIES.map(
              (cat) =>
                `<option value="${escapeHtml(cat)}" ${
                  existingReminder && existingReminder.category === cat ? 'selected' : ''
                }>${escapeHtml(cat)}</option>`
            ).join('')}
          </select>
        </div>
        <div class="form-grid-2">
          <div class="form-group">
            <label for="rem-interval-km">Interval Jarak (km)</label>
            <input id="rem-interval-km" type="number" class="input-control tabular" min="0" step="100" value="${escapeHtml(
              existingReminder ? existingReminder.intervalKm : 2000
            )}" />
          </div>
          <div class="form-group">
            <label for="rem-interval-days">Interval Waktu (hari)</label>
            <input id="rem-interval-days" type="number" class="input-control tabular" min="0" step="1" value="${escapeHtml(
              existingReminder ? existingReminder.intervalDays : 60
            )}" />
          </div>
        </div>
        <div class="form-grid-2">
          <div class="form-group">
            <label for="rem-last-km">KM Terakhir Servis</label>
            <input id="rem-last-km" type="number" class="input-control tabular" min="0" step="1" value="${escapeHtml(
              existingReminder ? existingReminder.lastServiceKm : motor.odometer
            )}" required />
          </div>
          <div class="form-group">
            <label for="rem-last-date">Tanggal Terakhir</label>
            <input id="rem-last-date" type="date" class="input-control" value="${escapeHtml(
              existingReminder ? existingReminder.lastServiceDate : getRelativeDateISO(0)
            )}" required />
          </div>
        </div>
        <p id="rem-form-error" class="form-error" hidden></p>
        <div class="modal-actions">
          <button type="button" class="btn btn-ghost btn-sm" id="btn-cancel-rem">Batal</button>
          <button type="submit" class="btn btn-primary btn-sm">${
            isEdit ? 'Simpan Perubahan' : 'Simpan Pengingat'
          }</button>
        </div>
      </form>
    `,
    onMount(bodyEl) {
      const form = bodyEl.querySelector('#reminder-form');
      const errEl = bodyEl.querySelector('#rem-form-error');
      const cancelBtn = bodyEl.querySelector('#btn-cancel-rem');

      if (cancelBtn) cancelBtn.addEventListener('click', closeModal);

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const title = bodyEl.querySelector('#rem-title').value.trim();
        const category = bodyEl.querySelector('#rem-category').value;
        const intervalKm = parseInt(bodyEl.querySelector('#rem-interval-km').value || '0', 10);
        const intervalDays = parseInt(bodyEl.querySelector('#rem-interval-days').value || '0', 10);
        const lastServiceKm = parseInt(bodyEl.querySelector('#rem-last-km').value || '0', 10);
        const lastServiceDate = bodyEl.querySelector('#rem-last-date').value;

        if (!title) {
          errEl.textContent = 'Nama item servis wajib diisi.';
          errEl.hidden = false;
          return;
        }
        if (intervalKm <= 0 && intervalDays <= 0) {
          errEl.textContent = 'Isi minimal salah satu interval (KM atau Hari) lebih dari 0.';
          errEl.hidden = false;
          return;
        }
        if (Number.isNaN(lastServiceKm) || lastServiceKm < 0 || !lastServiceDate) {
          errEl.textContent = 'KM dan tanggal terakhir servis harus valid.';
          errEl.hidden = false;
          return;
        }

        if (isEdit) {
          const idx = store.reminders.findIndex((r) => r.id === existingReminder.id);
          if (idx !== -1) {
            store.reminders[idx] = {
              ...existingReminder,
              title,
              category,
              intervalKm,
              intervalDays,
              lastServiceKm,
              lastServiceDate,
            };
          }
          closeModal();
          persistAndRender();
          showToast(`Pengingat "${title}" diperbarui.`, 'safe');
        } else {
          store.reminders.push({
            id: createId('rem'),
            motorId: motor.id,
            title,
            category,
            intervalKm,
            intervalDays,
            lastServiceKm,
            lastServiceDate,
            active: true,
          });
          closeModal();
          persistAndRender();
          showToast(`Pengingat "${title}" ditambahkan.`, 'safe');
        }
      });
    },
  });
}

function handleSeedStandardPresets() {
  const motor = getActiveMotor();
  if (!motor) return;

  const existingTitles = new Set(
    getActiveMotorReminders().map((r) => r.title.toLowerCase())
  );
  const todayISO = getRelativeDateISO(0);
  let added = 0;

  for (const preset of STANDARD_REMINDER_PRESETS) {
    if (!existingTitles.has(preset.title.toLowerCase())) {
      store.reminders.push({
        id: createId('rem'),
        motorId: motor.id,
        title: preset.title,
        category: preset.category,
        intervalKm: preset.intervalKm,
        intervalDays: preset.intervalDays,
        lastServiceKm: motor.odometer,
        lastServiceDate: todayISO,
        active: true,
      });
      added++;
    }
  }

  if (added === 0) {
    showToast('Semua preset jadwal standar sudah ada untuk motor ini.', 'info');
    return;
  }

  persistAndRender();
  showToast(`${added} jadwal pengingat standar berhasil ditambahkan.`, 'safe');
}

function triggerReminderNotifications() {
  const motor = getActiveMotor();
  if (!motor) return;

  const alerts = getActiveMotorReminders()
    .filter((r) => r.active)
    .map((rem) => ({ rem, evalResult: CompositeReminderEvaluator.evaluate(rem, motor) }))
    .filter(
      ({ evalResult }) =>
        evalResult.status === REMINDER_STATUS.DUE_SOON ||
        evalResult.status === REMINDER_STATUS.OVERDUE
    );

  if (alerts.length === 0) {
    showToast(`Semua jadwal servis ${motor.name} dalam kondisi aman!`, 'safe');
    return;
  }

  const bodyLines = alerts.map(
    ({ rem, evalResult }) =>
      `${rem.title} (${evalResult.status}: ${formatReminderSummaryText(evalResult)})`
  );

  if ('Notification' in window) {
    if (Notification.permission === 'granted') {
      new Notification(`MotoCare · ${motor.name}`, {
        body: bodyLines.join(' | '),
      });
    } else if (Notification.permission === 'default') {
      Notification.requestPermission().then((perm) => {
        if (perm === 'granted') {
          new Notification(`MotoCare · ${motor.name}`, {
            body: bodyLines.join(' | '),
          });
        }
      });
    }
  }

  alerts.forEach(({ rem, evalResult }) => {
    const tone = evalResult.status === REMINDER_STATUS.OVERDUE ? 'danger' : 'warn';
    showToast(
      `[${evalResult.status}] ${rem.title} — ${formatReminderSummaryText(evalResult)}`,
      tone,
      5000
    );
  });
}

/* ==========================================================================
   TAB 4: EXPENSES (3 KPI Top + 2/3 Chart Left | 1/3 Breakdown Right)
   ========================================================================== */
function renderExpensesTab() {
  const motor = getActiveMotor();
  const subtitleEl = document.getElementById('expenses-motor-subtitle');
  const statsGridEl = document.getElementById('expenses-stats-grid');
  const catListEl = document.getElementById('expenses-category-list');
  const rangeRowEl = document.getElementById('custom-date-range');
  const startInput = document.getElementById('expense-start-date');
  const endInput = document.getElementById('expense-end-date');

  if (!motor || !subtitleEl || !statsGridEl || !catListEl) return;

  subtitleEl.textContent = `${motor.name} · ${motor.plate}`;

  const records = getActiveMotorRecords();
  const now = new Date();
  const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const totalAll = records.reduce((sum, r) => sum + (Number(r.cost) || 0), 0);
  const totalThisMonth = records
    .filter((r) => String(r.date || '').startsWith(currentMonthKey))
    .reduce((sum, r) => sum + (Number(r.cost) || 0), 0);

  // Siapkan data 6 bulan terakhir (Juli–Desember 2026) untuk Canvas Bar Chart
  const sixMonthData = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const monthRecords = records.filter((r) => String(r.date || '').startsWith(key));
    const total = monthRecords.reduce((sum, r) => sum + (Number(r.cost) || 0), 0);
    sixMonthData.push({
      label: getShortMonthID(d.getMonth()),
      fullLabel: `${getShortMonthID(d.getMonth())} ${d.getFullYear()}`,
      total,
      count: monthRecords.length,
    });
  }

  const sixMonthTotal = sixMonthData.reduce((sum, m) => sum + m.total, 0);
  const avgPerMonth = Math.round(sixMonthTotal / 6);

  // 3 Kartu KPI sejajar di atas
  statsGridEl.innerHTML = `
    <div class="stat-card">
      <span class="stat-label">Total Keseluruhan</span>
      <span class="stat-value cyan">${formatRupiah(totalAll)}</span>
      <span class="stat-sub">${records.length} transaksi servis tercatat</span>
    </div>
    <div class="stat-card">
      <span class="stat-label">Pengeluaran Bulan Ini</span>
      <span class="stat-value">${formatRupiah(totalThisMonth)}</span>
      <span class="stat-sub">${getShortMonthID(now.getMonth())} ${now.getFullYear()}</span>
    </div>
    <div class="stat-card">
      <span class="stat-label">Rata-rata per Bulan</span>
      <span class="stat-value">${formatRupiah(avgPerMonth)}</span>
      <span class="stat-sub">Periode 6 bulan terakhir</span>
    </div>
  `;

  if (!expensesChart) {
    const canvas = document.getElementById('expenses-canvas');
    const hoverInfoEl = document.getElementById('chart-hover-info');
    if (canvas) {
      expensesChart = new ExpensesBarChart(canvas, (selected) => {
        if (hoverInfoEl) {
          hoverInfoEl.textContent = ExpensesBarChart.formatDetailText(selected);
        }
      });
    }
  }
  if (expensesChart) {
    expensesChart.setData(sixMonthData);
    const hoverInfoEl = document.getElementById('chart-hover-info');
    if (hoverInfoEl) {
      hoverInfoEl.textContent = ExpensesBarChart.formatDetailText(null);
    }
  }

  // Filter Rincian per Kategori
  document.querySelectorAll('.segmented-control .seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.period === expensePeriodFilter);
  });

  if (rangeRowEl) {
    rangeRowEl.hidden = expensePeriodFilter !== 'custom';
  }
  if (startInput && endInput) {
    startInput.value = expenseStartDate;
    endInput.value = expenseEndDate;
  }

  let filteredRecords = records;
  if (expensePeriodFilter === 'month') {
    filteredRecords = records.filter((r) => String(r.date || '').startsWith(currentMonthKey));
  } else if (expensePeriodFilter === 'custom') {
    filteredRecords = records.filter((r) => {
      if (expenseStartDate && r.date < expenseStartDate) return false;
      if (expenseEndDate && r.date > expenseEndDate) return false;
      return true;
    });
  }

  const periodTotal = filteredRecords.reduce((sum, r) => sum + (Number(r.cost) || 0), 0);

  if (filteredRecords.length === 0 || periodTotal === 0) {
    catListEl.innerHTML = `
      <div class="empty-state" style="padding:20px 14px;">
        <p class="empty-state-title">Tidak Ada Pengeluaran</p>
        <p class="empty-state-desc" style="margin-bottom:0;">Tidak ada catatan biaya servis pada periode yang dipilih.</p>
      </div>
    `;
    return;
  }

  const byCategoryMap = new Map();
  for (const rec of filteredRecords) {
    const prev = byCategoryMap.get(rec.category) || { category: rec.category, total: 0, count: 0 };
    prev.total += Number(rec.cost) || 0;
    prev.count += 1;
    byCategoryMap.set(rec.category, prev);
  }

  const sortedCategories = Array.from(byCategoryMap.values()).sort((a, b) => b.total - a.total);

  catListEl.innerHTML = sortedCategories
    .map((item) => {
      const pct = Math.round((item.total / periodTotal) * 100);
      return `
        <div class="cat-row">
          <div class="cat-row-head">
            <span class="cat-row-name">${escapeHtml(item.category)} (${item.count}x)</span>
            <span class="cat-row-meta">${formatRupiah(item.total)} · ${pct}%</span>
          </div>
          <div class="cat-progress-track">
            <div class="cat-progress-fill" style="width: ${pct}%"></div>
          </div>
        </div>
      `;
    })
    .join('');
}

/* ==========================================================================
   Modal Konfirmasi Umum & Reset Demo
   ========================================================================== */
function openConfirmModal({ title, message, confirmText = 'Ya, Lanjutkan', danger = false, onConfirm }) {
  openModal({
    title,
    html: `
      <p class="confirm-copy">${escapeHtml(message)}</p>
      <div class="modal-actions">
        <button id="btn-confirm-cancel" type="button" class="btn btn-ghost btn-sm">Batal</button>
        <button id="btn-confirm-ok" type="button" class="btn ${
          danger ? 'btn-danger' : 'btn-primary'
        } btn-sm">${escapeHtml(confirmText)}</button>
      </div>
    `,
    onMount(bodyEl) {
      bodyEl.querySelector('#btn-confirm-cancel').addEventListener('click', closeModal);
      bodyEl.querySelector('#btn-confirm-ok').addEventListener('click', () => {
        closeModal();
        if (typeof onConfirm === 'function') onConfirm();
      });
    },
  });
}

function handleResetDemoClick() {
  openConfirmModal({
    title: 'Reset Data Demo?',
    message:
      'Semua motor, riwayat servis (Juli–Desember 2026, Rp 1.105.000), dan pengingat akan dikembalikan ke data awal Yamaha XSR 155.',
    confirmText: 'Reset Data Demo',
    danger: true,
    onConfirm: () => {
      store = resetDemoStore();
      historySearchQuery = '';
      historyCategoryFilter = 'all';
      historySortBy = 'newest';
      expensePeriodFilter = 'all';
      const searchInput = document.getElementById('history-search-input');
      if (searchInput) searchInput.value = '';
      renderAll();
      showToast('Data demo MotoCare berhasil dikembalikan.', 'info');
    },
  });
}

/* ==========================================================================
   Render Keseluruhan & Event Binding Awal
   ========================================================================== */
function renderAll() {
  renderSidebarFooter();
  renderDashboardTab();
  renderHistoryTab();
  renderReminderTab();
  if (activeTab === 'expenses') {
    renderExpensesTab();
  }
}

function bindGlobalEvents() {
  // Left Sidebar Navigation
  document.querySelectorAll('.sidebar-nav .nav-item').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // Mobile Drawer Toggle
  document.getElementById('btn-menu-toggle')?.addEventListener('click', () => {
    const sidebar = document.getElementById('app-sidebar');
    setMobileSidebarOpen(!sidebar?.classList.contains('is-open'));
  });
  document.getElementById('sidebar-backdrop')?.addEventListener('click', () => {
    setMobileSidebarOpen(false);
  });

  // Dashboard Events
  const motorSelect = document.getElementById('active-motor-select');
  if (motorSelect) {
    motorSelect.addEventListener('change', () => {
      store.activeMotorId = motorSelect.value;
      persistAndRender();
      const motor = getActiveMotor();
      if (motor) showToast(`Motor aktif: ${motor.name}`, 'info');
    });
  }

  document.getElementById('btn-add-motor')?.addEventListener('click', () => openMotorFormModal());
  document.getElementById('btn-edit-motor')?.addEventListener('click', () => {
    const motor = getActiveMotor();
    if (motor) openMotorFormModal(motor);
  });
  document.getElementById('btn-dashboard-add-service')?.addEventListener('click', () => {
    openServiceFormModal();
  });

  document.getElementById('btn-goto-reminders')?.addEventListener('click', () => switchTab('reminder'));
  document.getElementById('btn-goto-history')?.addEventListener('click', () => switchTab('history'));

  document.getElementById('btn-header-reset')?.addEventListener('click', handleResetDemoClick);
  document.getElementById('btn-sidebar-reset')?.addEventListener('click', handleResetDemoClick);
  document.getElementById('btn-mobile-reset')?.addEventListener('click', handleResetDemoClick);

  // History Events
  document.getElementById('btn-add-service')?.addEventListener('click', () => openServiceFormModal());
  document.getElementById('history-search-input')?.addEventListener('input', (e) => {
    historySearchQuery = e.target.value;
    renderHistoryTab();
  });
  document.getElementById('history-filter-category')?.addEventListener('change', (e) => {
    historyCategoryFilter = e.target.value;
    renderHistoryTab();
  });
  document.getElementById('history-sort-by')?.addEventListener('change', (e) => {
    historySortBy = e.target.value;
    renderHistoryTab();
  });

  // Reminder Events
  document.getElementById('btn-add-reminder')?.addEventListener('click', () => openReminderFormModal());
  document.getElementById('btn-seed-presets')?.addEventListener('click', handleSeedStandardPresets);
  document.getElementById('btn-trigger-notif')?.addEventListener('click', triggerReminderNotifications);

  // Expenses Events
  document.querySelectorAll('.segmented-control .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      expensePeriodFilter = btn.dataset.period;
      renderExpensesTab();
    });
  });
  document.getElementById('expense-start-date')?.addEventListener('change', (e) => {
    expenseStartDate = e.target.value;
    renderExpensesTab();
  });
  document.getElementById('expense-end-date')?.addEventListener('change', (e) => {
    expenseEndDate = e.target.value;
    renderExpensesTab();
  });
}

document.addEventListener('DOMContentLoaded', () => {
  initModalListeners();
  bindGlobalEvents();
  renderAll();
  initSplashScreen();
});
