
import { getClient } from '../services/supabase-client.js';

const CFG = {
  table: 'air',
  title: 'WATER MONITORING',
  desc: 'Monitoring meter air dan konsumsi air per titik penggunaan.'
};

// =====================================
// KONFIGURASI METER AIR
// =====================================

const METERS = [
  { id: '1', title: 'Sibel 1', field: 'pakai_sibel1', unit: 'm³' },
  { id: '2', title: 'Sibel 2', field: 'pakai_sibel2', unit: 'm³' },
  { id: '3', title: 'Sibel 3', field: 'pakai_sibel3', unit: 'm³' },
  { id: '4', title: 'Sibel 4', field: 'pakai_sibel4', unit: 'm³' },
  { id: '5', title: 'Sibel 5', field: 'pakai_sibel5', unit: 'm³' },
  { id: '6', title: 'Sibel 6', field: 'pakai_sibel6', unit: 'm³' }
];

const COLORS = [
  '#2563eb',
  '#16a34a',
  '#f59e0b',
  '#9333ea',
  '#0891b2',
  '#e11d48'
];

let rows = [];
let period = {};

let trendChart = null;
let trendField = 'ALL';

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

function hasValue(value) {
  return value !== null &&
    value !== undefined &&
    value !== '';
}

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

// =====================================
// DATA TERAKHIR SETIAP METER
// =====================================

function latestRecord(field) {
  return rows.find(record =>
    hasValue(record[field])
  ) || null;
}

// =====================================
// UPDATE WAKTU, SHIFT, PIC
// =====================================

function updateInfo(record) {
  if (!record) {
    return `
      <div class="water-update">
        Belum ada data update
      </div>
    `;
  }

  return `
    <div class="water-update">
      <div>Update: ${esc(dateText(record))}</div>
      <div>
        Shift ${esc(record.shift ?? '—')}
        · PIC ${esc(record.pic || '—')}
      </div>
    </div>
  `;
}

// =====================================
// PERHITUNGAN PEMAKAIAN PERIODE
// =====================================

// Menjumlahkan seluruh pemakaian pada periode terpilih.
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
// TOTAL PEMAKAIAN SEMUA METER
// =====================================

function grandTotalUsage() {
  const values = METERS.map(meter =>
    totalUsage(meter.field)
  );

  const available = values.filter(value =>
    value !== null && Number.isFinite(value)
  );

  if (!available.length) return null;

  return available.reduce((sum, value) => sum + value, 0);
}

// =====================================
// RENDER DASHBOARD
// =====================================

function render() {
  const pv = document.getElementById('pageView');

  pv.innerHTML = `
    <style>

      .water-grid {
        display: grid;
        grid-template-columns: repeat(4,minmax(0,1fr));
        gap: 12px;
        margin: 14px 0;
      }

      .water-card,
      .water-panel {
        background: var(--card,#fff);
        border: 1px solid var(--border,#e2e8f0);
        border-radius: 13px;
        padding: 15px;
        min-width: 0;
      }

      .water-card small {
        display: block;
        color: var(--muted,#64748b);
        font-size: 11px;
        margin-bottom: 8px;
      }

      .water-card strong {
        font-size: 24px;
        overflow-wrap: anywhere;
      }

      .water-unit {
        font-size: 12px;
        font-weight: 400;
        color: var(--muted,#64748b);
      }

      .water-update {
        font-size: 10px;
        line-height: 1.6;
        color: var(--muted,#64748b);
        margin-top: 10px;
        padding-top: 8px;
        border-top: 1px solid var(--border,#e2e8f0);
      }

      .water-toolbar {
        display: flex;
        gap: 12px;
        flex-wrap: wrap;
        margin: 12px 0;
      }

      .water-toolbar label {
        display: flex;
        flex-direction: column;
        gap: 5px;
        font-size: 12px;
        min-width: 180px;
      }

      .water-toolbar select {
        padding: 9px;
        border: 1px solid var(--border,#e2e8f0);
        border-radius: 8px;
        background: var(--card,#fff);
        color: inherit;
      }

      .water-chart {
        height: 320px;
        position: relative;
      }

      .water-chart canvas {
        width: 100% !important;
        height: 100% !important;
      }

      .water-empty {
        display: none;
        position: absolute;
        inset: 0;
        place-items: center;
        color: var(--muted,#64748b);
        font-size: 12px;
        pointer-events: none;
      }

      @media(max-width:900px) {
        .water-grid {
          grid-template-columns: repeat(3,minmax(0,1fr));
        }
      }

      @media(max-width:640px) {
        .water-grid {
          grid-template-columns: repeat(2,minmax(0,1fr));
        }

        .water-chart {
          height: 260px;
        }
      }

      @media(max-width:420px) {
        .water-grid {
          grid-template-columns: 1fr;
        }
      }

    </style>

    <!-- HEADER -->
    <div class="section-head">
      <div>
        <h2>${CFG.title}</h2>
        <p>${CFG.desc}</p>
      </div>
      <span class="tag">LIVE MONITORING</span>
    </div>

    <!-- ================================= -->
    <!-- WATER MONITORING CARDS -->
    <!-- ================================= -->

    <section>

      <h3>Water Monitoring</h3>

      <p style="font-size:11px;color:var(--muted)">
        Total pemakaian air berdasarkan periode yang dipilih.
      </p>

      <div class="water-grid" id="waterKpis"></div>

    </section>

    <!-- ================================= -->
    <!-- PARAMETER TREND -->
    <!-- ================================= -->

    <section class="water-panel">

      <h3>Parameter Trend</h3>

      <div class="water-toolbar">

        <label>
          Parameter

          <select id="waterField">

            <option value="ALL">
              Semua
            </option>

            ${METERS.map(meter => `
              <option value="${meter.field}">
                Pemakaian ${meter.title}
              </option>
            `).join('')}

          </select>
        </label>

      </div>

      <div class="water-chart">

        <canvas id="waterTrend"></canvas>

        <div class="water-empty" id="waterTrendEmpty">
          Belum ada data historis.
        </div>

      </div>

    </section>
  `;

  const select = document.getElementById('waterField');

  select.value = trendField;

  select.onchange = event => {
    trendField = event.target.value;
    drawTrend();
  };

  drawKpis();
  drawTrend();
}

// =====================================
// KARTU PEMAKAIAN AIR
// =====================================

function drawKpis() {
  const el = document.getElementById('waterKpis');

  // Total masing-masing meter.
  const meterTotals = METERS.map(meter => ({
    meter,
    value: totalUsage(meter.field),
    record: latestRecord(meter.field)
  }));

  // Total gabungan Sibel 1 sampai 6.
  const grandTotal = grandTotalUsage();

  el.innerHTML = `

    <!-- KARTU TOTAL PEMAKAIAN -->
    <article class="water-card">

      <small>Total Pemakaian Air</small>

      <strong>
        ${grandTotal === null ? '—' : fmt(grandTotal)}
        <span class="water-unit">m³</span>
      </strong>

      <div style="font-size:10px;color:var(--muted);margin-top:8px">
        Total Sibel 1 sampai Sibel 6
      </div>

    </article>

    <!-- KARTU MASING-MASING SIBEL -->
    ${meterTotals.map(({ meter, value, record }) => `

      <article class="water-card">

        <small>Pemakaian ${meter.title}</small>

        <strong>
          ${value === null ? '—' : fmt(value)}
          <span class="water-unit">${meter.unit}</span>
        </strong>

        ${updateInfo(record)}

      </article>

    `).join('')}

  `;
}

// =====================================
// PARAMETER TREND
// =====================================

function drawTrend() {

  if (trendChart) {
    trendChart.destroy();
    trendChart = null;
  }

  // Semua = 6 garis.
  // Pilihan satu Sibel = 1 garis.
  const selectedMeters = trendField === 'ALL'
    ? METERS
    : METERS.filter(meter =>
        meter.field === trendField
      );

  // Urutkan data dari waktu paling lama ke terbaru.
  const sortedRows = rows
    .filter(record => dateOf(record))
    .slice()
    .sort((a, b) =>
      dateOf(a).getTime() - dateOf(b).getTime()
    );

  // Buat dataset masing-masing meter.
  const datasets = selectedMeters.map(meter => {

    const colorIndex = METERS.findIndex(item =>
      item.id === meter.id
    );

    return {

      label: `Pemakaian ${meter.title}`,

      data: sortedRows.map(record => {

        const raw = record[meter.field];

        if (!hasValue(raw)) {
          return null;
        }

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

      // Menyambungkan garis saat terdapat data kosong.
      spanGaps: true

    };

  });

  const hasData = datasets.some(dataset =>
    dataset.data.some(value =>
      value !== null && Number.isFinite(value)
    )
  );

  const empty = document.getElementById('waterTrendEmpty');

  if (!hasData || !window.Chart) {
    empty.style.display = 'grid';
    return;
  }

  empty.style.display = 'none';

  trendChart = new Chart(
    document.getElementById('waterTrend'),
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

                const value = context.parsed.y;

                return `${context.dataset.label}: ${
                  value === null
                    ? '—'
                    : fmt(value) + ' m³'
                }`;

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

            beginAtZero: false,

            title: {
              display: true,
              text: 'Pemakaian (m³)'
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

export async function refresh_water(getPeriod) {

  try {

    period = typeof getPeriod === 'function'
      ? getPeriod()
      : getPeriod || {};

    const db = getClient();

    let q = db
      .from(CFG.table)
      .select('*')
      .order('waktu_submit', {
        ascending: false
      })
      .limit(5000);

    // Filter tanggal awal.
    if (period.from) {
      q = q.gte('tanggal', period.from);
    }

    // Filter tanggal akhir.
    if (period.to) {
      q = q.lte('tanggal', period.to);
    }

    const res = await q;

    if (res.error) {
      throw res.error;
    }

    rows = (res.data || [])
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
