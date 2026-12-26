
import { getClient } from '../services/supabase-client.js';

const CFG = {
  table: 'gas',
  factorTable: 'gas_mmbtu_factor',
  title: 'GAS MONITORING',
  desc: 'Monitoring konsumsi gas, tekanan, dan energi gas.'
};

const PRS = {
  prs1: {
    label: 'PRS 1',
    name: 'GD 6/7',
    usage: 'pakai_gd67_m3',
    pressure: 'tekanan_gd67_bar'
  },
  prs2: {
    label: 'PRS 2',
    name: 'GD 4',
    usage: 'pakai_gd4_m3',
    pressure: 'tekanan_gd4_bar'
  }
};

const PARAMETERS = {
  pemakaian: {
    label: 'Pemakaian',
    unit: 'm³'
  },
  mmbtu: {
    label: 'MMBTU',
    unit: 'MMBTU'
  },
  tekanan: {
    label: 'Tekanan',
    unit: 'bar'
  },
  cost: {
    label: 'Biaya Gas',
    unit: 'Rp'
  }
};

let rows = [];
let factors = [];
let period = {};

let trendChart = null;
let costChart = null;

let trendCategory = 'ALL';
let trendParameter = 'pemakaian';
let costCategory = 'ALL';

const fmt = (value, digits = 2) =>
  Number(value).toLocaleString('id-ID', {
    maximumFractionDigits: digits
  });

const esc = value =>
  String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));

// Harga PO Gas CNG No. 4400012388, 30 November 2026.
// Unit PO: MMB, tarif Rp252.076 per MMB (dipakai sebagai MMBTU).
const GAS_PRICE_PER_MMBTU = 252076;

const fmtIDR = value => Number(value || 0).toLocaleString('id-ID', {
  maximumFractionDigits: 0
});

// =====================================================
// VALIDASI DATA
// =====================================================

function validNumber(value) {
  return (
    value !== null &&
    value !== undefined &&
    value !== '' &&
    Number.isFinite(Number(value))
  );
}

function validConsumption(value) {
  return validNumber(value) && Number(value) >= 0;
}

// =====================================================
// FAKTOR MMBTU BERDASARKAN BULAN
// =====================================================

function getFactorByDate(date) {
  if (!date) return null;

  const month = String(date).slice(0, 7);

  const factor = factors.find(item =>
    String(item.bulan).slice(0, 7) === month
  );

  if (!factor) return null;

  const value = Number(factor.faktor_mmbtu);

  return Number.isFinite(value) && value > 0
    ? value
    : null;
}

function calculateMMBTU(row, prsKey) {
  const prs = PRS[prsKey];

  if (!row || !validConsumption(row[prs.usage])) {
    return null;
  }

  const factor = getFactorByDate(row.tanggal);

  if (factor === null) return null;

  // Faktor dari rekap pemakaian dinyatakan sebagai m³ per MMBTU,
  // sehingga konversi m³ ke MMBTU menggunakan pembagian.
  return Number(row[prs.usage]) / factor;
}

// =====================================================
// NILAI PARAMETER
// =====================================================

function getParameterValue(row, prsKey, parameter) {
  const prs = PRS[prsKey];

  if (!row) return null;

  if (parameter === 'pemakaian') {
    return validConsumption(row[prs.usage])
      ? Number(row[prs.usage])
      : null;
  }

  if (parameter === 'tekanan') {
    return validNumber(row[prs.pressure])
      ? Number(row[prs.pressure])
      : null;
  }

  if (parameter === 'mmbtu') {
    return calculateMMBTU(row, prsKey);
  }

  if (parameter === 'cost') {
    const mmbtu = calculateMMBTU(row, prsKey);
    return mmbtu === null ? null : mmbtu * GAS_PRICE_PER_MMBTU;
  }

  return null;
}

// =====================================================
// RECORD TERBARU YANG VALID
// =====================================================

function getLatestRecord(field, consumption = false) {
  return rows.find(row => {
    if (consumption) {
      return validConsumption(row[field]);
    }

    return validNumber(row[field]);
  }) || null;
}

// =====================================================
// AKUMULASI PEMAKAIAN GAS
// =====================================================

function sumConsumption(field) {
  const validRows = rows.filter(row =>
    validConsumption(row[field])
  );

  if (!validRows.length) return null;

  return validRows.reduce(
    (total, row) => total + Number(row[field]),
    0
  );
}

// =====================================================
// AKUMULASI MMBTU
// =====================================================

function sumMMBTU(prsKey) {
  const values = rows
    .map(row => calculateMMBTU(row, prsKey))
    .filter(value =>
      value !== null && Number.isFinite(value)
    );

  if (!values.length) return null;

  return values.reduce(
    (total, value) => total + value,
    0
  );
}

function sumGasCost(prsKey) {
  const mmbtu = sumMMBTU(prsKey);
  return mmbtu === null ? null : mmbtu * GAS_PRICE_PER_MMBTU;
}

function grandTotalGasCost() {
  const a = sumGasCost('prs1');
  const b = sumGasCost('prs2');
  return a === null && b === null ? null : (a || 0) + (b || 0);
}

// =====================================================
// RENDER UTAMA
// =====================================================

function render() {
  const pv = document.getElementById('pageView');

  pv.innerHTML = `
    <style>

      /* =========================================
         KPI GRID - FORMASI 3 : 3 : 2
      ========================================= */

      .um-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 14px;
        margin: 16px 0;
      }
      /* KPI utama ditumpuk vertikal agar setiap kelompok memakai lebar dashboard penuh */
      #umKpis.um-grid{display:block;margin:18px 0}
      .um-kpi-group{display:block;width:100%;margin:0 0 26px}
      .um-kpi-group:last-child{margin-bottom:18px}
      .um-kpi-group-head{display:flex;align-items:center;gap:12px;margin:0 0 14px}
      .um-kpi-group-mark{width:8px;height:32px;border-radius:8px;flex:0 0 8px}
      .um-kpi-group-title{font-size:13px;font-weight:800;letter-spacing:.045em;color:var(--text,#1e293b);margin:0;line-height:1.35}
      .um-kpi-group-subtitle{font-size:11px;color:var(--muted,#64748b);margin:4px 0 0;line-height:1.45}
      .um-kpi-group-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}
      .um-kpi-group.pressure .um-kpi-group-grid{grid-template-columns:repeat(2,minmax(0,1fr));max-width:calc((100% - 16px) * 2 / 3 + 16px)}
      .um-kpi-group.usage .um-kpi-group-mark{background:#2563eb}
      .um-kpi-group.energy .um-kpi-group-mark{background:#7c3aed}
      .um-kpi-group.pressure .um-kpi-group-mark{background:#0d9488}
      .um-kpi-group.usage .um-kpi{border-top:3px solid #2563eb}
      .um-kpi-group.energy .um-kpi{border-top:3px solid #7c3aed}
      .um-kpi-group.pressure .um-kpi{border-top:3px solid #0d9488}
      .um-kpi-group .um-kpi{min-height:112px}
      .um-factor-panel{margin-top:16px}
      .um-factor-form{display:grid;grid-template-columns:minmax(180px,1fr) minmax(180px,1fr) auto;gap:12px;align-items:end;margin:14px 0}
      .um-factor-form label{display:flex;flex-direction:column;gap:6px;font-size:12px;color:var(--muted,#64748b)}
      .um-factor-form input{width:100%;box-sizing:border-box;padding:10px 11px;border:1px solid var(--border,#e2e8f0);border-radius:9px;background:var(--card,#fff);color:inherit;font:inherit}
      .um-factor-save{padding:10px 16px;border:0;border-radius:9px;background:#4f46e5;color:#fff;font-weight:700;cursor:pointer}
      .um-factor-save:disabled{opacity:.6;cursor:wait}
      .um-factor-note{padding:10px 12px;border-radius:9px;background:#f0fdf4;color:#166534;font-size:11px;line-height:1.5}
      .um-factor-table-wrap{overflow:auto;margin-top:12px}
      .um-factor-table{width:100%;border-collapse:collapse;font-size:12px}
      .um-factor-table th,.um-factor-table td{padding:10px 12px;border-bottom:1px solid var(--border,#e2e8f0);text-align:left;white-space:nowrap}
      .um-factor-table th{color:var(--muted,#64748b);font-weight:700;background:var(--surface,#f8fafc)}
      .um-section-title{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin:22px 0 10px}
      .um-section-title h3{margin:0;font-size:16px;font-weight:750}
      .um-section-title p{margin:4px 0 0;color:var(--muted,#64748b);font-size:11px}
      .um-kpi.cost-total{border-color:#c7d2fe;background:linear-gradient(135deg,#f8faff,#eef2ff)}
      .um-kpi.cost-total strong{color:#4338ca}
      .um-panel h3{margin:0 0 6px;font-size:16px}
      .um-panel .panel-desc{font-size:11px;color:var(--muted,#64748b);margin:0 0 12px}

      .um-kpi,
      .um-panel {
        background: var(--card,#fff);
        border: 1px solid var(--border,#e2e8f0);
        border-radius: 13px;
        padding: 18px;
        min-width: 0;
      }

      .um-kpi {
        display: flex;
        flex-direction: column;
        justify-content: flex-start;
      }

      .um-kpi small {
        display: block;
        color: var(--muted,#64748b);
        margin-bottom: 10px;
        font-size: 13px;
      }

      .um-kpi strong {
        font-size: 25px;
        font-weight: 700;
        line-height: 1.3;
        overflow-wrap: anywhere;
      }

      .um-kpi .unit {
        font-size: 12px;
        font-weight: 400;
        white-space: nowrap;
      }

      .um-kpi .meta {
        font-size: 11px;
        color: var(--muted,#64748b);
        margin-top: 10px;
        line-height: 1.6;
      }

      /* Spacing dan keterbacaan kartu KPI */
      .um-kpi-group .um-kpi{
        box-sizing:border-box;
        min-height:126px;
        padding:20px;
        border-radius:14px;
      }
      .um-kpi-group .um-kpi small{
        margin:0 0 12px;
        font-size:12px;
        line-height:1.45;
        min-height:18px;
      }
      .um-kpi-group .um-kpi strong{
        font-size:clamp(21px, 1.8vw, 26px);
        line-height:1.25;
        white-space:normal;
        overflow-wrap:normal;
        word-break:normal;
      }
      .um-kpi-group .um-kpi .unit{
        font-size:12px;
        white-space:nowrap;
      }
      .um-kpi-group .um-kpi .meta{
        margin-top:12px;
        line-height:1.5;
      }

      /* =========================================
         FILTER TOOLBAR
      ========================================= */

      .um-toolbar {
        display: flex;
        gap: 12px;
        flex-wrap: wrap;
        margin: 12px 0;
      }

      .um-toolbar label {
        display: flex;
        flex-direction: column;
        gap: 5px;
        font-size: 12px;
        min-width: 180px;
      }

      .um-toolbar select {
        padding: 9px;
        border: 1px solid var(--border,#e2e8f0);
        border-radius: 8px;
        background: var(--card,#fff);
        color: inherit;
      }

      /* =========================================
         CHART
      ========================================= */

      .um-chart {
        height: 340px;
        position: relative;
      }

      .um-chart canvas {
        width: 100% !important;
        height: 100% !important;
      }

      /* =========================================
         RESPONSIVE TABLET
      ========================================= */

      @media(max-width: 900px) {
        .um-grid,.um-kpi-group-grid {
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 12px;
        }
        #umKpis.um-grid{display:block}
        .um-kpi-group.pressure .um-kpi-group-grid{max-width:none;grid-template-columns:repeat(2,minmax(0,1fr))}

        .um-kpi {
          padding: 15px;
        }

        .um-kpi strong {
          font-size: 22px;
        }
      }

      /* =========================================
         RESPONSIVE MOBILE
      ========================================= */

      @media(max-width: 480px) {
        .um-grid,.um-kpi-group-grid {
          grid-template-columns: 1fr;
          gap: 10px;
        }
        .um-kpi-group{margin-bottom:22px}
        .um-kpi-group-head{gap:10px;margin-bottom:12px}
        .um-kpi-group.pressure .um-kpi-group-grid{grid-template-columns:1fr}
        .um-kpi-group .um-kpi{min-height:0;padding:17px}

        .um-kpi {
          padding: 14px;
        }

        .um-kpi strong {
          font-size: 21px;
        }

        .um-chart {
          height: 270px;
        }

        .um-toolbar label { width: 100%; }
        .um-factor-form{grid-template-columns:1fr}
        .um-factor-save{width:100%}
      }

    </style>

    <div class="section-head">
      <div>
        <h2>${CFG.title}</h2>
        <p>${CFG.desc}</p>
      </div>
      <span class="tag">LIVE MONITORING</span>
    </div>

    <!-- KPI CARDS -->
    <section class="um-grid" id="umKpis"></section>

    <!-- PARAMETER TREND -->
    <section class="um-panel">
      <h3>Parameter Trend</h3>

      <div class="um-toolbar">

        <label>
          Kategori
          <select id="umCategory">
            <option value="ALL">Semua</option>
            <option value="prs1">PRS 1</option>
            <option value="prs2">PRS 2</option>
          </select>
        </label>

        <label>
          Parameter
          <select id="umParameter">
            <option value="pemakaian">Pemakaian</option>
            <option value="mmbtu">MMBTU</option>
            <option value="tekanan">Tekanan</option>
            <option value="cost">Biaya Gas (Rp)</option>
          </select>
        </label>

      </div>

      <div class="um-chart">
        <canvas id="umTrend"></canvas>
        <div class="chart-empty" id="umTrendEmpty">Belum ada data historis.</div>
      </div>
    </section>

    

    <div class="um-section-title">
      <div><h3>Gas Cost Monitoring</h3><p>Estimasi biaya berdasarkan MMBTU dan harga PO Gas CNG.</p></div>
    </div>
    <section class="um-grid" id="umCostKpis"></section>

    <section class="um-panel" style="margin-top:14px">
      <h3>Gas Cost Trend</h3>
      <p class="panel-desc">Tren estimasi biaya gas berdasarkan PRS 1 dan PRS 2.</p>
      <div class="um-toolbar">
        <label>Kategori
          <select id="umCostCategory">
            <option value="ALL">Semua</option>
            <option value="prs1">PRS 1 – GD 6/7</option>
            <option value="prs2">PRS 2 – GD 4</option>
          </select>
        </label>
      </div>
      <div class="um-chart">
        <canvas id="umCostTrend"></canvas>
        <div class="chart-empty" id="umCostTrendEmpty">Belum ada data biaya gas.</div>
      </div>
    </section>

    <div class="um-section-title um-factor-section-title">
      <div>
        <h3>Pengaturan Faktor MMBTU</h3>
        <p>Pengaturan administratif faktor konversi per bulan.</p>
      </div>
    </div>
    <section class="um-panel um-factor-panel">
      <h3>Pengaturan Faktor MMBTU Bulanan</h3>
      <p class="panel-desc">Admin dapat mengatur faktor konversi untuk bulan tertentu. Perubahan hanya berlaku untuk data pada bulan yang dipilih.</p>
      <div class="um-factor-form">
        <label>Bulan<input type="month" id="umFactorMonth"></label>
        <label>Faktor MMBTU<input type="number" id="umFactorValue" min="0.000001" step="0.000001" placeholder="Masukkan faktor MMBTU"></label>
        <button type="button" class="um-factor-save" id="umSaveFactor">Simpan Faktor</button>
      </div>
      <div class="um-factor-note">Faktor disimpan per bulan. Mengubah faktor satu bulan tidak mengubah faktor bulan lainnya. Data historis memakai faktor sesuai bulan tanggal pencatatannya.</div>
      <div class="um-factor-table-wrap"><table class="um-factor-table">
        <thead><tr><th>Bulan</th><th>Faktor MMBTU</th><th>Status</th></tr></thead>
        <tbody id="umFactorHistory"></tbody>
      </table></div>
      <div id="umFactorMessage" class="panel-desc" role="status" aria-live="polite"></div>
    </section>
  `;

  const categorySelect = document.getElementById('umCategory');
  const parameterSelect = document.getElementById('umParameter');

  categorySelect.value = trendCategory;
  parameterSelect.value = trendParameter;

  categorySelect.onchange = event => {
    trendCategory = event.target.value;
    drawTrend();
  };

  parameterSelect.onchange = event => {
    trendParameter = event.target.value;
    drawTrend();
  };
  document.getElementById('umCostCategory').value = costCategory;
  document.getElementById('umCostCategory').onchange = event => {
    costCategory = event.target.value;
    drawCostTrend();
  };

  const factorMonth = document.getElementById('umFactorMonth');
  const now = new Date();
  factorMonth.value = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
  factorMonth.onchange = () => {
    const current = factors.find(item => String(item.bulan).slice(0,7) === factorMonth.value);
    document.getElementById('umFactorValue').value = current ? current.faktor_mmbtu : '';
  };
  factorMonth.onchange();
  document.getElementById('umSaveFactor').onclick = saveMonthlyFactor;
  drawFactorHistory();

  drawKpis();
  drawTrend();
  drawCostKpis();
  drawCostTrend();
}

// =====================================================
// KPI CARDS
// =====================================================

function createKpi(title, value, unit, record, metaText = null) {
  const available =
    value !== null &&
    value !== undefined &&
    Number.isFinite(Number(value));

  return `
    <article class="um-kpi">

      <small>${esc(title)}</small>

      <strong>
        ${available ? fmt(value, 4) : '—'}
        <span class="unit">${esc(unit)}</span>
      </strong>

      ${
        metaText
          ? `<div class="meta">${esc(metaText)}</div>`
          : record
            ? `
              <div class="meta">
                Update: ${esc(record.tanggal || '—')},
                ${esc(String(record.jam || '').slice(0,5))}
                <br>
                Shift ${esc(record.shift ?? '—')}
                · PIC ${esc(record.pic ?? '—')}
              </div>
            `
            : `
              <div class="meta">Belum tersedia</div>
            `
      }

    </article>
  `;
}

// =====================================================
// DRAW KPI
// URUTAN 3 : 3 : 2
// =====================================================

function drawKpis() {
  const el = document.getElementById('umKpis');

  // -----------------------------------------
  // PEMAKAIAN GAS
  // -----------------------------------------

  const gd67UsageTotal = sumConsumption(PRS.prs1.usage);
  const gd4UsageTotal = sumConsumption(PRS.prs2.usage);

  const totalUsage =
    gd67UsageTotal === null && gd4UsageTotal === null
      ? null
      : (gd67UsageTotal || 0) + (gd4UsageTotal || 0);

  // -----------------------------------------
  // ENERGI GAS MMBTU
  // -----------------------------------------

  const gd67MMBTUTotal = sumMMBTU('prs1');
  const gd4MMBTUTotal = sumMMBTU('prs2');

  const totalMMBTU =
    gd67MMBTUTotal === null && gd4MMBTUTotal === null
      ? null
      : (gd67MMBTUTotal || 0) + (gd4MMBTUTotal || 0);

  // -----------------------------------------
  // TEKANAN GAS
  // -----------------------------------------

  const gd67Pressure = getLatestRecord(PRS.prs1.pressure);
  const gd4Pressure = getLatestRecord(PRS.prs2.pressure);

  const periodMeta =
    `${rows.length.toLocaleString('id-ID')} record pada periode terpilih`;

  const usageCards = [
    createKpi('Total Pemakaian Gas', totalUsage, 'm³', null, periodMeta),
    createKpi('Pemakaian Gas GD 6/7', gd67UsageTotal, 'm³', null, periodMeta),
    createKpi('Pemakaian Gas GD 4', gd4UsageTotal, 'm³', null, periodMeta)
  ].join('');

  const energyCards = [
    createKpi('Total Energi Gas', totalMMBTU, 'MMBTU', null, 'Akumulasi PRS 1 + PRS 2'),
    createKpi('Energi Gas GD 6/7', gd67MMBTUTotal, 'MMBTU', null, 'Akumulasi periode terpilih'),
    createKpi('Energi Gas GD 4', gd4MMBTUTotal, 'MMBTU', null, 'Akumulasi periode terpilih')
  ].join('');

  const pressureCards = [
    createKpi('Tekanan Gas GD 6/7', gd67Pressure?.[PRS.prs1.pressure] ?? null, 'bar', gd67Pressure),
    createKpi('Tekanan Gas GD 4', gd4Pressure?.[PRS.prs2.pressure] ?? null, 'bar', gd4Pressure)
  ].join('');

  el.innerHTML = `
    <section class="um-kpi-group usage">
      <div class="um-kpi-group-head">
        <span class="um-kpi-group-mark"></span>
        <div><h3 class="um-kpi-group-title">PEMAKAIAN GAS</h3><p class="um-kpi-group-subtitle">Volume gas yang digunakan pada periode terpilih</p></div>
      </div>
      <div class="um-kpi-group-grid">${usageCards}</div>
    </section>
    <section class="um-kpi-group energy">
      <div class="um-kpi-group-head">
        <span class="um-kpi-group-mark"></span>
        <div><h3 class="um-kpi-group-title">ENERGI GAS (MMBTU)</h3><p class="um-kpi-group-subtitle">Hasil konversi pemakaian gas berdasarkan faktor bulanan</p></div>
      </div>
      <div class="um-kpi-group-grid">${energyCards}</div>
    </section>
    <section class="um-kpi-group pressure">
      <div class="um-kpi-group-head">
        <span class="um-kpi-group-mark"></span>
        <div><h3 class="um-kpi-group-title">TEKANAN GAS</h3><p class="um-kpi-group-subtitle">Tekanan aktual terakhir pada masing-masing PRS</p></div>
      </div>
      <div class="um-kpi-group-grid">${pressureCards}</div>
    </section>
  `;
}

// =====================================================
// DATASET GRAFIK
// SEMUA KATEGORI = 2 GARIS
// PRS 1 / PRS 2 = 1 GARIS
// =====================================================

function getTrendDatasets() {
  const selectedPRS = trendCategory === 'ALL'
    ? ['prs1', 'prs2']
    : [trendCategory];

  return selectedPRS.map((prsKey, index) => {
    const prs = PRS[prsKey];

    const color = index === 0
      ? '#2563eb'
      : '#16a34a';

    return {
      label: `${prs.label} - ${prs.name}`,

      data: rows.map(row => {
        const value = getParameterValue(
          row,
          prsKey,
          trendParameter
        );

        return value === null ? null : value;
      }),

      borderColor: color,
      backgroundColor: color,
      pointBackgroundColor: color,
      pointRadius: 3,
      borderWidth: 2,
      tension: 0.25,
      spanGaps: false
    };
  });
}

// =====================================================
// PARAMETER TREND
// =====================================================

function drawTrend() {
  if (trendChart) {
    trendChart.destroy();
    trendChart = null;
  }

  const empty = document.getElementById('umTrendEmpty');

  if (!rows.length || !window.Chart) {
    empty.style.display = 'grid';
    return;
  }

  const chartRows = rows.slice().reverse();

  const datasets = getTrendDatasets();

  // Susun data mengikuti urutan waktu grafik.
  datasets.forEach(dataset => {
    dataset.data = chartRows.map(row => {
      const prsKey = dataset.label.startsWith('PRS 1')
        ? 'prs1'
        : 'prs2';

      return getParameterValue(
        row,
        prsKey,
        trendParameter
      );
    });
  });

  const hasData = datasets.some(dataset =>
    dataset.data.some(value => value !== null)
  );

  if (!hasData) {
    empty.style.display = 'grid';
    return;
  }

  empty.style.display = 'none';

  const parameter = PARAMETERS[trendParameter];

  trendChart = new Chart(
    document.getElementById('umTrend'),
    {
      type: 'line',

      data: {
        labels: chartRows.map(row =>
          `${row.tanggal || ''} ${String(row.jam || '').slice(0,5)}`
        ),

        datasets
      },

      options: {
        responsive: true,
        maintainAspectRatio: false,

        interaction: {
          mode: 'index',
          intersect: false
        },

        plugins: {
          legend: {
            display: true,
            position: 'bottom'
          },

          tooltip: {
            callbacks: {
              label: context => {
                const value = context.parsed.y;

                return parameter.unit === 'Rp'
                  ? `${context.dataset.label}: Rp ${value === null ? '—' : fmtIDR(value)}`
                  : `${context.dataset.label}: ${value === null ? '—' : fmt(value, 4)} ${parameter.unit}`;
              }
            }
          }
        },

        scales: {
          y: {
            title: {
              display: true,
              text: parameter.label + ' (' + parameter.unit + ')'
            }
          },

          x: {
            title: {
              display: true,
              text: 'Waktu'
            }
          }
        }
      }
    }
  );
}

// =====================================================
// =====================================================
// PENGELOLAAN FAKTOR MMBTU PER BULAN
// =====================================================
function monthLabel(value) {
  const date = new Date(`${String(value).slice(0,7)}-01T00:00:00`);
  return date.toLocaleDateString('id-ID',{month:'long',year:'numeric'});
}
function drawFactorHistory() {
  const body = document.getElementById('umFactorHistory');
  if (!body) return;
  const sorted = factors.slice().sort((a,b)=>String(b.bulan).localeCompare(String(a.bulan)));
  body.innerHTML = sorted.length ? sorted.map(item=>`
    <tr><td>${esc(monthLabel(item.bulan))}</td><td><strong>${fmt(Number(item.faktor_mmbtu),6)}</strong></td><td><span style="color:#15803d;font-weight:700">Tersimpan</span></td></tr>
  `).join('') : '<tr><td colspan="3">Belum ada faktor MMBTU.</td></tr>';
}
async function saveMonthlyFactor() {
  const month = document.getElementById('umFactorMonth').value;
  const input = document.getElementById('umFactorValue');
  const button = document.getElementById('umSaveFactor');
  const message = document.getElementById('umFactorMessage');
  const value = Number(input.value);
  if (!month || !/^\d{4}-\d{2}$/.test(month)) {
    message.textContent = 'Pilih bulan terlebih dahulu.'; message.style.color = '#b45309'; return;
  }
  if (!input.value || !Number.isFinite(value) || value <= 0) {
    message.textContent = 'Faktor MMBTU harus berupa angka lebih besar dari 0.'; message.style.color = '#b45309'; return;
  }
  button.disabled = true; button.textContent = 'Menyimpan...'; message.textContent = '';
  try {
    const db = getClient();
    const { error } = await db.from(CFG.factorTable)
      .upsert({ bulan: `${month}-01`, faktor_mmbtu: value }, { onConflict: 'bulan' });
    if (error) throw error;
    const { data, error: readError } = await db.from(CFG.factorTable)
      .select('bulan,faktor_mmbtu').order('bulan',{ascending:false});
    if (readError) throw readError;
    factors = data || [];
    message.textContent = `Faktor ${monthLabel(month)} berhasil disimpan. Faktor bulan lain tidak diubah.`;
    message.style.color = '#15803d';
    drawFactorHistory(); drawKpis(); drawTrend(); drawCostKpis(); drawCostTrend();
  } catch (error) {
    message.textContent = `Gagal menyimpan faktor: ${error.message || error}`;
    message.style.color = '#b91c1c';
  } finally {
    button.disabled = false; button.textContent = 'Simpan Faktor';
  }
}

// GAS COST KPI
// =====================================================

function drawCostKpis() {
  const el = document.getElementById('umCostKpis');
  const total = grandTotalGasCost();
  const prs1 = sumGasCost('prs1');
  const prs2 = sumGasCost('prs2');
  const meta = `Harga PO: Rp ${fmtIDR(GAS_PRICE_PER_MMBTU)} / MMBTU`;
  el.innerHTML = [
    createKpi('Total Estimasi Biaya Gas', total, 'Rp', null, meta),
    createKpi('Biaya Gas PRS 1 · GD 6/7', prs1, 'Rp', null, 'Berdasarkan MMBTU PRS 1'),
    createKpi('Biaya Gas PRS 2 · GD 4', prs2, 'Rp', null, 'Berdasarkan MMBTU PRS 2')
  ].map((html,i)=>i===0?html.replace('class="um-kpi"','class="um-kpi cost-total"'):html).join('');
}

function drawCostTrend() {
  if (costChart) { costChart.destroy(); costChart = null; }
  const empty = document.getElementById('umCostTrendEmpty');
  const selected = costCategory === 'ALL' ? ['prs1','prs2'] : [costCategory];
  const chartRows = rows.slice().reverse();
  const colors = ['#2563eb','#16a34a'];
  const datasets = selected.map((prsKey,index)=>({
    label: `${PRS[prsKey].label} - ${PRS[prsKey].name}`,
    data: chartRows.map(row=>{
      const mmbtu=calculateMMBTU(row,prsKey);
      return mmbtu===null?null:mmbtu*GAS_PRICE_PER_MMBTU;
    }),
    borderColor:colors[index],backgroundColor:colors[index],
    pointBackgroundColor:colors[index],pointRadius:chartRows.length>80?0:2,
    borderWidth:2,tension:.25,spanGaps:false
  }));
  const hasData=datasets.some(ds=>ds.data.some(v=>v!==null&&Number.isFinite(v)));
  if(!hasData||!window.Chart){empty.style.display='grid';return;}
  empty.style.display='none';
  costChart=new Chart(document.getElementById('umCostTrend'),{
    type:'line',
    data:{
      labels:chartRows.map(row=>`${row.tanggal||''} ${String(row.jam||'').slice(0,5)}`),
      datasets
    },
    options:{
      responsive:true,maintainAspectRatio:false,
      interaction:{mode:'index',intersect:false},
      plugins:{
        legend:{display:true,position:'bottom'},
        tooltip:{callbacks:{label:ctx=>`${ctx.dataset.label}: Rp ${ctx.parsed.y==null?'—':fmtIDR(ctx.parsed.y)}`}}
      },
      scales:{
        x:{title:{display:true,text:'Waktu'}},
        y:{beginAtZero:true,title:{display:true,text:'Estimasi Biaya (Rp)'},ticks:{callback:value=>{
          const n=Number(value);
          if(n>=1e9)return `Rp ${(n/1e9).toFixed(1)} M`;
          if(n>=1e6)return `Rp ${(n/1e6).toFixed(1)} jt`;
          if(n>=1e3)return `Rp ${(n/1e3).toFixed(0)} rb`;
          return `Rp ${fmtIDR(n)}`;
        }}}
      }
    }
  });
}

// =====================================================
// LOAD DATA SUPABASE
// =====================================================

export async function refresh_gas(getPeriod) {
  try {
    period = typeof getPeriod === 'function'
      ? getPeriod()
      : getPeriod || {};

    const db = getClient();

    let gasQuery = db
      .from(CFG.table)
      .select('*')
      .order('waktu_submit', { ascending: false })
      .limit(500);

    if (period.from) {
      gasQuery = gasQuery.gte('tanggal', period.from);
    }

    if (period.to) {
      gasQuery = gasQuery.lte('tanggal', period.to);
    }

    const [gasResult, factorResult] = await Promise.all([
      gasQuery,

      db
        .from(CFG.factorTable)
        .select('bulan,faktor_mmbtu')
        .order('bulan', { ascending: false })
    ]);

    if (gasResult.error) throw gasResult.error;
    if (factorResult.error) throw factorResult.error;

    rows = gasResult.data || [];
    factors = factorResult.data || [];

    render();

  } catch (e) {
    document.getElementById('pageView').innerHTML = `
      <section class="card panel">
        <h3>Gagal memuat ${CFG.title}</h3>
        <p>${esc(e.message || e)}</p>
      </section>
    `;

    console.error('Gas Monitoring Error:', e);
  }
}
