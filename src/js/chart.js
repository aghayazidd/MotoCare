import { formatCompactRupiah, formatRupiah } from './ui.js';

/**
 * Renderer Grafik Batang HTML5 <canvas> murni menggunakan CanvasRenderingContext2D.
 * Mendukung HiDPI (devicePixelRatio), responsivitas ResizeObserver, sumbu Y rapi,
 * batang Electric Cyan membulat, serta interaksi hover/klik.
 */
export class ExpensesBarChart {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {(item: { label: string, fullLabel: string, total: number, count: number } | null) => void} [onSelectBar]
   */
  constructor(canvas, onSelectBar) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onSelectBar = onSelectBar;
    this.data = [];
    this.barRects = [];
    this.activeIndex = -1;
    this._resizeObserver = null;

    this._bindEvents();
  }

  _bindEvents() {
    const handlePointer = (clientX, clientY) => {
      if (!this.canvas || this.barRects.length === 0) return;
      const rect = this.canvas.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;

      let hit = -1;
      for (let i = 0; i < this.barRects.length; i++) {
        const b = this.barRects[i];
        if (x >= b.hitX && x <= b.hitX + b.hitWidth && y >= b.topBound && y <= b.bottomBound) {
          hit = i;
          break;
        }
      }

      this.canvas.style.cursor = hit >= 0 ? 'pointer' : 'default';

      if (hit !== this.activeIndex) {
        this.activeIndex = hit;
        this.render();
        if (typeof this.onSelectBar === 'function') {
          this.onSelectBar(hit >= 0 ? this.data[hit] : null);
        }
      }
    };

    this.canvas.addEventListener('click', (e) => {
      handlePointer(e.clientX, e.clientY);
    });

    this.canvas.addEventListener('mousemove', (e) => {
      handlePointer(e.clientX, e.clientY);
    });

    this.canvas.addEventListener('mouseleave', () => {
      this.canvas.style.cursor = 'default';
      if (this.activeIndex !== -1) {
        this.activeIndex = -1;
        this.render();
        if (typeof this.onSelectBar === 'function') {
          this.onSelectBar(null);
        }
      }
    });

    if (typeof ResizeObserver === 'function' && this.canvas.parentElement) {
      this._resizeObserver = new ResizeObserver(() => {
        if (this.data.length > 0) {
          this.render();
        }
      });
      this._resizeObserver.observe(this.canvas.parentElement);
    }

    window.addEventListener('resize', () => {
      if (this.data.length > 0) {
        this.render();
      }
    });
  }

  /**
   * Memperbarui dataset 6 bulan dan menggambar ulang grafik.
   * @param {Array<{ label: string, fullLabel: string, total: number, count: number }>} data
   */
  setData(data) {
    this.data = Array.isArray(data) ? data : [];
    this.activeIndex = -1;
    this.render();
  }

  /**
   * Menggambar path persegi panjang dengan sudut atas membulat.
   */
  _drawTopRoundedRect(ctx, x, y, w, h, radius) {
    const r = Math.min(radius, w / 2, h);
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
  }

  render() {
    const canvas = this.canvas;
    const ctx = this.ctx;
    if (!canvas || !ctx) return;

    const parent = canvas.parentElement;
    const cssWidth = parent ? parent.clientWidth : 640;
    const cssHeight = parent ? parent.clientHeight : 320;
    if (cssWidth <= 0 || cssHeight <= 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = Math.round(cssWidth * dpr);
    canvas.height = Math.round(cssHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.clearRect(0, 0, cssWidth, cssHeight);

    const showYAxis = cssWidth >= 420;
    const padTop = 32;
    const padBottom = 36;
    const padLeft = showYAxis ? 54 : 12;
    const padRight = 16;

    const plotWidth = cssWidth - padLeft - padRight;
    const plotHeight = cssHeight - padTop - padBottom;
    const baselineY = padTop + plotHeight;

    const values = this.data.map((d) => d.total);
    const rawMax = Math.max(0, ...values);
    // Bulatkan skala atas agar angka grid terlihat bersih
    const stepBase = rawMax > 400000 ? 100000 : rawMax > 150000 ? 50000 : 25000;
    const maxVal = rawMax > 0 ? Math.ceil((rawMax * 1.12) / stepBase) * stepBase : 100000;

    // 1. Garis bantu horizontal & label sumbu Y
    const gridSteps = 4;
    ctx.lineWidth = 1;

    for (let i = 1; i <= gridSteps; i++) {
      const y = baselineY - (plotHeight * i) / gridSteps;
      ctx.strokeStyle = '#263554';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(padLeft, Math.round(y) + 0.5);
      ctx.lineTo(cssWidth - padRight, Math.round(y) + 0.5);
      ctx.stroke();

      if (showYAxis) {
        const tickValue = (maxVal * i) / gridSteps;
        ctx.setLineDash([]);
        ctx.font = '500 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#64748B';
        ctx.fillText(formatCompactRupiah(tickValue), padLeft - 10, y);
      }
    }

    // Label 0 pada baseline
    if (showYAxis) {
      ctx.setLineDash([]);
      ctx.font = '500 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#64748B';
      ctx.fillText('0', padLeft - 10, baselineY);
    }

    // Garis baseline solid
    ctx.setLineDash([]);
    ctx.strokeStyle = '#33466E';
    ctx.beginPath();
    ctx.moveTo(padLeft, Math.round(baselineY) + 0.5);
    ctx.lineTo(cssWidth - padRight, Math.round(baselineY) + 0.5);
    ctx.stroke();

    if (this.data.length === 0) return;

    const count = this.data.length;
    const slotWidth = plotWidth / count;
    const barWidth = Math.min(64, Math.max(22, slotWidth * 0.54));

    this.barRects = [];

    for (let i = 0; i < count; i++) {
      const item = this.data[i];
      const centerX = padLeft + slotWidth * i + slotWidth / 2;
      const barX = centerX - barWidth / 2;
      const ratio = item.total > 0 ? item.total / maxVal : 0;
      const barHeight = item.total > 0 ? Math.max(6, ratio * plotHeight) : 4;
      const barY = baselineY - barHeight;
      const isSelected = i === this.activeIndex;

      this.barRects.push({
        hitX: padLeft + slotWidth * i,
        hitWidth: slotWidth,
        topBound: padTop - 16,
        bottomBound: baselineY + 28,
      });

      // Sorotan kolom lembut saat hover/aktif
      if (isSelected) {
        ctx.fillStyle = 'rgba(0, 229, 255, 0.05)';
        ctx.fillRect(padLeft + slotWidth * i + 4, padTop - 6, slotWidth - 8, plotHeight + 6);
      }

      // 2. Gambar batang Electric Cyan bersudut membulat
      if (item.total > 0) {
        const grad = ctx.createLinearGradient(0, barY, 0, baselineY);
        if (isSelected) {
          grad.addColorStop(0, '#66F0FF');
          grad.addColorStop(1, 'rgba(0, 184, 212, 0.85)');
        } else {
          grad.addColorStop(0, '#00E5FF');
          grad.addColorStop(1, 'rgba(0, 229, 255, 0.34)');
        }
        ctx.fillStyle = grad;
        this._drawTopRoundedRect(ctx, barX, barY, barWidth, barHeight, 8);
        ctx.fill();

        if (isSelected) {
          ctx.strokeStyle = '#F8FAFC';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      } else {
        ctx.fillStyle = '#1C2842';
        this._drawTopRoundedRect(ctx, barX, barY, barWidth, barHeight, 3);
        ctx.fill();
      }

      // 3. Label nominal ringkas di atas batang
      const compactLabel = formatCompactRupiah(item.total);
      ctx.font = isSelected
        ? '700 12px "JetBrains Mono", monospace'
        : '600 11.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = isSelected ? '#F8FAFC' : item.total > 0 ? '#00E5FF' : '#64748B';
      ctx.fillText(compactLabel, centerX, barY - 8);

      // 4. Label nama bulan di bawah baseline
      ctx.font = isSelected
        ? '700 12.5px "Plus Jakarta Sans", sans-serif'
        : '500 12px "Plus Jakarta Sans", sans-serif';
      ctx.textBaseline = 'top';
      ctx.fillStyle = isSelected ? '#00E5FF' : '#94A3B8';
      ctx.fillText(item.label, centerX, baselineY + 11);
    }
  }

  /**
   * Helper statis untuk menyusun teks ringkas tooltip batang aktif.
   */
  static formatDetailText(item) {
    if (!item) return 'Arahkan kursor atau klik batang untuk detail bulan';
    return `${item.fullLabel}: ${formatRupiah(item.total)} (${item.count} servis)`;
  }
}
