
import { getClient } from '../services/supabase-client.js';

const CFG = {
  table: 'gas',
  title: 'GAS MONITORING',
  desc: 'Monitoring konsumsi gas dan tekanan gas.'
};

// =====================================
// KONFIGURASI PARAMETER GAS
// =====================================

const PARAMS = [
  {
    field: 'pakai_gd67_m3',
    label: 'Pemakaian Gas GD 6/7',
    shortLabel: 'Pemakaian Gas GD 6/7',
    unit: 'm³',
    type: 'pemakaian'
  },
  {
    field: 'tekanan_gd67_bar',
    label: 'Tekanan Gas GD 6/7',
    shortLabel: 'Tekanan Gas GD 6/7',
    unit: 'bar',
    type: 'tekanan'
  },
  {
    field: 'pakai_gd4_m3',
    label: 'Pemakaian Gas GD 4',
    shortLabel: 'Pemakaian Gas GD 4',
    unit: 'm³',
    type: 'pemakaian'
  },
  {
    field: 'tekanan_gd4_bar',
    label: 'Tekanan Gas GD 4',
    shortLabel: 'Tekanan Gas GD 4',
    unit: 'bar',
    type: 'tekanan'
  }
];

const COLORS = [
  '#2563eb',
  '#16a34a',
  '#f59e0b',
  '#9333ea'
];

let rows = [];
let latestRows = [];

let period = {};

let trendChart = null;

let trendCategory = 'ALL';
let trendType = 'ALL';

// =====================================
// HELPER
// =====================================

const fmt = value =>
  Number(value).toLocaleString('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  });

const esc = value =>
  String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));

function dateOf(record) {
  const raw = record?.waktu_submit ||
    (
      record?.tanggal && record?.jam
        ? `${record.tanggal}T${record.jam}`
        : null
    );

  if (!raw) return null;

  const date = new Date(raw);

  return Number.isNaN(date.getTime())
    ? null
    : date;
}

function dateText(record) {
  const date = dateOf(record);

  if (!date) return '—';

  return date.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function hasValue(value) {
  return value !== null &&
    value !== undefined &&
    value !== '';
}

// =====================================
// MENCARI DATA TERAKHIR
// =====================================

function latestRecord(field, data = rows) {
  return data.find(record =>
    hasValue(record[field])
  ) || null;
}

// =====================================
// INFORMASI UPDATE
// =====================================

function updateInfo(record) {
  if (!record) {
    return `
      <div class="gas-update">
        Belum ada data update
      </div>
    `;
  }

  return `
    <div class="gas-update">
      <div>Update: ${esc(dateText(record))}</div>
      <div>
        Shift ${esc(record.shift ?? '—')}
        · PIC ${esc(record.pic || '—')}
      </div>
    </div>
  `;
}

// =====================================
// PERHITUNGAN TOTAL PEMAKAIAN GAS
// =====================================

function totalUsage(field) {
  let total = 0;
  let found = false;

  rows.forEach(record => {
    const raw = record[field];

    if (!hasValue(raw)) return;

    const value = Number(raw);

    if (!Number.isFinite(value)) return;

    total += value;
    found = true;
  });

  return found ? total : null;
}

// =====================================
// RENDER DASHBOARD
// =====================================

function render() {
  const pv = document.getElementById('pageView');

  pv.innerHTML = `
    <style>

      .gas-grid {
        display: grid;
        grid-template-columns: repeat(4,minmax(0,1fr));
        gap: 12px;
        margin: 14px 0;
      }

      .gas-card,
      .gas-panel {
        background: var(--card,#fff);
        border: 1px solid var(--border,#e2e8f0);
        border-radius: 13px;
        padding: 15px;
        min-width: 0;
      }

      .gas-card small {
        display: block;
        color: var(--muted,#64748b);
        font-size: 11px;
        margin-bottom: 8px;
      }

      .gas-card strong {
        font-size: 24px;
        overflow-wrap: anywhere;
      }

      .gas-unit {
        font-size: 12px;
        font-weight: 400;
        color: var(--muted,#64748b);
      }

      .gas-update {
        font-size: 10px;
        line-height: 1.6;
        color: var(--muted,#64748b);
        margin-top: 10px;
        padding-top: 8px;
        border-top: 1px solid var(--border,#e2e8f0);
      }

      .gas-toolbar {
        display: flex;
        gap: 12px;
        flex-wrap: wrap;
        margin: 12px 0;
      }

      .gas-toolbar label {
        display: flex;
        flex-direction: column;
        gap: 5px;
        font-size: 12px;
        min-width: 180px;
      }

      .gas-toolbar select {
        padding: 9px;
        border: 1px solid var(--border,#e2e8f0);
        border-radius: 8px;
        background: var(--card,#fff);
        color: inherit;
      }

      .gas-chart {
        height: 320px;
        position: relative;
      }

      .gas-chart canvas {
        width: 100% !important;
        height: 100% !important;
      }

      .gas-heading {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
      }

      .gas-heading h3 {
        margin: 0;
      }

      .gas-empty {
        display: none;
        position: absolute;
        inset: 0;
        place-items: center;
        color: var(--muted,#64748b);
        font-size: 12px;
        pointer-events: none;
      }

      @media(max-width:760px) {
        .gas-grid {
          grid-template-columns: repeat(2,minmax(0,1fr));
        }
      }

      @media(max-width:480px) {
        .gas-grid {
          grid-template-columns: 1fr;
        }

        .gas-chart {
          height: 260px;
        }
      }

    </style>

    <div class="section-head">
      <div>
        <h2>${CFG.title}</h2>
        <p>${CFG.desc}</p>
      </div>
      <span class="tag">LIVE MONITORING</span>
    </div>

    <!-- ================================= -->
    <!-- GAS MONITORING CARDS -->
    <!-- ================================= -->

    <section>
      <h3>Gas Monitoring</h3>

      <p style="font-size:11px;color:var(--muted)">
        Pemakaian mengikuti periode filter.
        Tekanan menampilkan data terakhir yang tersedia.
      </p>

      <div class="gas-grid" id="gasKpis"></div>
    </section>

    <!-- ================================= -->
    <!-- PARAMETER TREND -->
    <!-- ================================= -->

    <section class="gas-panel">

      <div class="gas-heading">
        <h3>Parameter Trend</h3>
      </div>

      <div class="gas-toolbar">

        <label>
          Category

          <select id="gasCategory">
            <option value="ALL">Semua</option>

            <option value="pakai_gd67_m3">
              Pemakaian Gas GD 6/7
            </option>

            <option value="pakai_gd4_m3">
              Pemakaian Gas GD 4
            </option>

            <option value="tekanan_gd67_bar">
              Tekanan Gas GD 6/7
            </option>

            <option value="tekanan_gd4_bar">
              Tekanan Gas GD 4
            </option>
          </select>
        </label>

        <label>
          Parameter

          <select id="gasType">
            <option value="ALL">Semua</option>
            <option value="pemakaian">Pemakaian</option>
            <option value="tekanan">Tekanan</option>
          </select>
        </label>

      </div>

      <div class="gas-chart">
        <canvas id="gasTrend"></canvas>

        <div class="gas-empty" id="gasTrendEmpty">
          Belum ada data historis.
        </div>
      </div>

    </section>
  `;

  // =====================================
  // FILTER CATEGORY
  // =====================================

  const categorySelect =
    document.getElementById('gasCategory');

  categorySelect.value = trendCategory;

  categorySelect.onchange = event => {
    trendCategory = event.target.value;
    drawTrend();
  };

  // =====================================
  // FILTER PEMAKAIAN / TEKANAN
  // =====================================

  const typeSelect =
    document.getElementById('gasType');

  typeSelect.value = trendType;

  typeSelect.onchange = event => {
    trendType = event.target.value;
    drawTrend();
  };

  drawKpis();
  drawTrend();
}

// =====================================
// RENDER 4 KARTU GAS
// =====================================

function drawKpis() {
  const el = document.getElementById('gasKpis');

  const cards = PARAMS.map(param => {

    // Pemakaian mengikuti periode filter.
    if (param.type === 'pemakaian') {

      const value = totalUsage(param.field);

      const record = latestRecord(param.field, rows);

      return `
        <article class="gas-card">

          <small>${esc(param.label)}</small>

          <strong>
            ${value === null ? '—' : fmt(value)}
            <span class="gas-unit">
              ${esc(param.unit)}
            </span>
          </strong>

          ${updateInfo(record)}

        </article>
      `;
    }

    // Tekanan menggunakan data terakhir yang tersedia.
    const record = latestRecord(param.field, latestRows);

    const value = record?.[param.field];

    return `
      <article class="gas-card">

        <small>${esc(param.label)}</small>

        <strong>
          ${value == null ? '—' : fmt(value)}
          <span class="gas-unit">
            ${esc(param.unit)}
          </span>
        </strong>

        ${updateInfo(record)}

      </article>
    `;

  });

  el.innerHTML = cards.join('');
}

// =====================================
// PARAMETER TREND
// =====================================

function drawTrend() {

  if (trendChart) {
    trendChart.destroy();
    trendChart = null;
  }

  // Filter berdasarkan Category.
  let selectedParams = PARAMS.filter(param =>
    trendCategory === 'ALL' ||
    param.field === trendCategory
  );

  // Filter berdasarkan jenis parameter.
  if (trendType !== 'ALL') {
    selectedParams = selectedParams.filter(param =>
      param.type === trendType
    );
  }

  // Urutkan data berdasarkan waktu.
  const sortedRows = rows
    .filter(record => dateOf(record))
    .slice()
    .sort((a, b) =>
      dateOf(a).getTime() - dateOf(b).getTime()
    );

  // Dataset grafik.
  const datasets = selectedParams.map(param => {

    const colorIndex = PARAMS.findIndex(p =>
      p.field === param.field
    );

    return {
      label: param.label,

      data: sortedRows.map(record => {

        const raw = record[param.field];

        if (!hasValue(raw)) return null;

        const value = Number(raw);

        return Number.isFinite(value)
          ? value
          : null;

      }),

      borderColor: COLORS[colorIndex],
      backgroundColor: COLORS[colorIndex],

      borderWidth: 2,

      pointRadius: sortedRows.length > 80 ? 0 : 2,
      pointHoverRadius: 4,

      tension: 0.25,
      fill: false,
      spanGaps: true
    };
  });

  const hasData = datasets.some(dataset =>
    dataset.data.some(value =>
      value !== null && Number.isFinite(value)
    )
  );

  const empty = document.getElementById('gasTrendEmpty');

  if (!hasData || !window.Chart) {
    empty.style.display = 'grid';
    return;
  }

  empty.style.display = 'none';

  trendChart = new Chart(
    document.getElementById('gasTrend'),
    {
      type: 'line',

      data: {
        labels: sortedRows.map(record => {

          const date = dateOf(record);

          return date.toLocaleString('id-ID', {
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute: '2-digit'
          });

        }),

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

                const param = selectedParams.find(p =>
                  p.label === context.dataset.label
                );

                const value = context.parsed.y;

                return `${context.dataset.label}: ${
                  value == null ? '—' : fmt(value)
                } ${param?.unit || ''}`;

              }
            }
          }

        },

        scales: {

          x: {
            title: {
              display: true,
              text: 'Waktu'
            },

            ticks: {
              maxTicksLimit: 10,
              maxRotation: 0,
              autoSkip: true
            }
          },

          y: {
            beginAtZero: true,

            title: {
              display: true,
              text: 'Nilai Parameter'
            }
          }

        }

      }
    }
  );
}

// =====================================
// REFRESH DATA SUPABASE
// =====================================

export async function refresh_gas(getPeriod) {

  try {

    period = typeof getPeriod === 'function'
      ? getPeriod()
      : getPeriod || {};

    const db = getClient();

    // =================================
    // QUERY DATA SESUAI PERIODE
    // =================================

    let periodQuery = db
      .from(CFG.table)
      .select('*')
      .order('waktu_submit', {
        ascending: false
      })
      .limit(5000);

    if (period.from) {
      periodQuery = periodQuery.gte(
        'tanggal',
        period.from
      );
    }

    if (period.to) {
      periodQuery = periodQuery.lte(
        'tanggal',
        period.to
      );
    }

    // =================================
    // QUERY DATA TERAKHIR TANPA FILTER
    // Untuk kartu tekanan.
    // =================================

    const latestQuery = db
      .from(CFG.table)
      .select('*')
      .order('waktu_submit', {
        ascending: false
      })
      .limit(500);

    const [periodResult, latestResult] =
      await Promise.all([
        periodQuery,
        latestQuery
      ]);

    if (periodResult.error) {
      throw periodResult.error;
    }

    if (latestResult.error) {
      throw latestResult.error;
    }

    // Data sesuai periode untuk pemakaian dan trend.
    rows = (periodResult.data || [])
      .slice()
      .sort((a, b) =>
        (dateOf(b)?.getTime() || 0) -
        (dateOf(a)?.getTime() || 0)
      );

    // Data terbaru tanpa filter periode untuk tekanan.
    latestRows = (latestResult.data || [])
      .slice()
      .sort((a, b) =>
        (dateOf(b)?.getTime() || 0) -
        (dateOf(a)?.getTime() || 0)
      );

    render();

  } catch (error) {

    const pv = document.getElementById('pageView');

    if (pv) {
      pv.innerHTML = `
        <section class="card panel">
          <h3>Gagal memuat ${CFG.title}</h3>
          <p>${esc(error?.message || error)}</p>
        </section>
      `;
    }

    console.error(error);

  }
}
