
import { getClient } from '../services/supabase-client.js';

const CFG = {
  table: 'gas',
  factorTable: 'gas_mmbtu_factor',
  title: 'GAS MONITORING',
  desc: 'Monitoring konsumsi gas, tekanan, dan energi gas.',
  params: [
    ['pakai_gd67_m3', 'Pemakaian Gas GD 6/7', 'm³'],
    ['tekanan_gd67_bar', 'Tekanan Gas GD 6/7', 'bar'],
    ['pakai_gd4_m3', 'Pemakaian Gas GD 4', 'm³'],
    ['tekanan_gd4_bar', 'Tekanan Gas GD 4', 'bar']
  ]
};

const CONSUMPTION_FIELDS = [
  'pakai_gd67_m3',
  'pakai_gd4_m3'
];

let rows = [];
let factors = [];
let period = {};
let trendChart = null;
let trendField = CFG.params[0][0];

const fmt = (v, digits = 2) =>
  Number(v).toLocaleString('id-ID', {
    maximumFractionDigits: digits
  });

const esc = s =>
  String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));

function validNumber(value) {
  if (value === null || value === undefined || value === '') {
    return false;
  }

  return Number.isFinite(Number(value));
}

function isValidConsumption(value) {
  return validNumber(value) && Number(value) >= 0;
}

// Mengambil faktor berdasarkan bulan data gas.
function getFactorByDate(date) {
  if (!date) return null;

  const month = String(date).slice(0, 7);

  const factor = factors.find(item =>
    String(item.bulan).slice(0, 7) === month
  );

  return factor ? Number(factor.faktor_mmbtu) : null;
}

// Mengambil record terbaru yang memiliki nilai valid.
function getLatestRecord(field) {
  return rows.find(row => {
    if (CONSUMPTION_FIELDS.includes(field)) {
      return isValidConsumption(row[field]);
    }

    return validNumber(row[field]);
  }) || null;
}

// Menghitung MMBTU berdasarkan tanggal record.
function calculateMMBTU(field) {
  const record = getLatestRecord(field);

  if (!record) {
    return null;
  }

  const factor = getFactorByDate(record.tanggal);

  if (factor === null || !Number.isFinite(factor)) {
    return null;
  }

  return Number(record[field]) * factor;
}

// =====================================================
// RENDER UTAMA
// =====================================================

function render() {
  const pv = document.getElementById('pageView');

  pv.innerHTML = `
    <style>
      .um-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit,minmax(190px,1fr));
        gap: 12px;
        margin: 14px 0;
      }

      .um-kpi,
      .um-panel {
        background: var(--card,#fff);
        border: 1px solid var(--border,#e2e8f0);
        border-radius: 13px;
        padding: 16px;
      }

      .um-kpi small {
        display: block;
        color: var(--muted,#64748b);
        margin-bottom: 8px;
      }

      .um-kpi strong {
        font-size: 24px;
        font-weight: 700;
      }

      .um-kpi .unit {
        font-size: 12px;
        font-weight: 400;
      }

      .um-kpi .meta {
        font-size: 10px;
        color: var(--muted,#64748b);
        margin-top: 8px;
        line-height: 1.5;
      }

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

      .um-chart {
        height: 320px;
        position: relative;
      }

      .um-chart canvas {
        width: 100% !important;
        height: 100% !important;
      }

      @media(max-width:640px) {
        .um-grid {
          grid-template-columns: repeat(2,minmax(0,1fr));
        }

        .um-kpi {
          padding: 12px;
        }

        .um-kpi strong {
          font-size: 19px;
        }

        .um-chart {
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

    <section class="um-grid" id="umKpis"></section>

    <section class="um-panel">
      <h3>Parameter Trend</h3>

      <div class="um-toolbar">
        <label>
          Parameter
          <select id="umField">
            ${CFG.params.map(([f,n]) =>
              `<option value="${f}">${n}</option>`
            ).join('')}
          </select>
        </label>
      </div>

      <div class="um-chart">
        <canvas id="umTrend"></canvas>

        <div class="chart-empty" id="umTrendEmpty">
          Belum ada data historis.
        </div>
      </div>
    </section>
  `;

  document.getElementById('umField').value = trendField;

  document.getElementById('umField').onchange = e => {
    trendField = e.target.value;
    drawTrend();
  };

  drawKpis();
  drawTrend();
}

// =====================================================
// KPI CARDS
// =====================================================

function drawKpis() {
  const el = document.getElementById('umKpis');

  const gd67Usage = getLatestRecord('pakai_gd67_m3');
  const gd67Pressure = getLatestRecord('tekanan_gd67_bar');
  const gd4Usage = getLatestRecord('pakai_gd4_m3');
  const gd4Pressure = getLatestRecord('tekanan_gd4_bar');

  const gd67MMBTU = calculateMMBTU('pakai_gd67_m3');
  const gd4MMBTU = calculateMMBTU('pakai_gd4_m3');

  const cards = [
    {
      title: 'Pemakaian Gas GD 6/7',
      value: gd67Usage?.pakai_gd67_m3,
      unit: 'm³',
      record: gd67Usage
    },
    {
      title: 'Tekanan Gas GD 6/7',
      value: gd67Pressure?.tekanan_gd67_bar,
      unit: 'bar',
      record: gd67Pressure
    },
    {
      title: 'MMBTU GD 6/7',
      value: gd67MMBTU,
      unit: 'MMBTU',
      record: gd67Usage
    },
    {
      title: 'Pemakaian Gas GD 4',
      value: gd4Usage?.pakai_gd4_m3,
      unit: 'm³',
      record: gd4Usage
    },
    {
      title: 'Tekanan Gas GD 4',
      value: gd4Pressure?.tekanan_gd4_bar,
      unit: 'bar',
      record: gd4Pressure
    },
    {
      title: 'MMBTU GD 4',
      value: gd4MMBTU,
      unit: 'MMBTU',
      record: gd4Usage
    }
  ];

  el.innerHTML = cards.map(card => {
    const available =
      card.value !== null &&
      card.value !== undefined &&
      Number.isFinite(Number(card.value));

    const date = card.record?.tanggal || '—';
    const jam = String(card.record?.jam || '').slice(0, 5);

    return `
      <article class="um-kpi">
        <small>${esc(card.title)}</small>

        <strong>
          ${available ? fmt(card.value, 4) : '—'}
          <span class="unit">${esc(card.unit)}</span>
        </strong>

        ${
          card.record
            ? `
              <div class="meta">
                Update: ${esc(date)}, ${esc(jam)}
                <br>
                Shift ${esc(card.record.shift ?? '—')}
                · PIC ${esc(card.record.pic ?? '—')}
              </div>
            `
            : `
              <div class="meta">Belum tersedia</div>
            `
        }
      </article>
    `;
  }).join('');
}

// =====================================================
// PARAMETER TREND
// Nilai pemakaian negatif tidak ditampilkan.
// =====================================================

function drawTrend() {
  if (trendChart) {
    trendChart.destroy();
    trendChart = null;
  }

  const isConsumption =
    CONSUMPTION_FIELDS.includes(trendField);

  const list = rows
    .filter(row => {
      if (!validNumber(row[trendField])) {
        return false;
      }

      if (
        isConsumption &&
        Number(row[trendField]) < 0
      ) {
        return false;
      }

      return true;
    })
    .slice()
    .reverse();

  const empty = document.getElementById('umTrendEmpty');

  if (!list.length || !window.Chart) {
    empty.style.display = 'grid';
    return;
  }

  empty.style.display = 'none';

  trendChart = new Chart(
    document.getElementById('umTrend'),
    {
      type: 'line',

      data: {
        labels: list.map(row =>
          `${row.tanggal || ''} ${String(row.jam || '').slice(0,5)}`
        ),

        datasets: [{
          label:
            CFG.params.find(x => x[0] === trendField)?.[1] ||
            trendField,

          data: list.map(row => Number(row[trendField])),

          borderColor: '#2563eb',
          backgroundColor: 'rgba(37,99,235,.12)',
          fill: true,
          tension: 0.25
        }]
      },

      options: {
        responsive: true,
        maintainAspectRatio: false,

        plugins: {
          legend: {
            display: true
          },

          tooltip: {
            callbacks: {
              label: context =>
                `${context.dataset.label}: ${fmt(context.parsed.y, 4)}`
            }
          }
        }
      }
    }
  );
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

    // Ambil data gas dan seluruh riwayat faktor bulanan.
    const [gasResult, factorResult] = await Promise.all([
      gasQuery,

      db
        .from(CFG.factorTable)
        .select('bulan,faktor_mmbtu')
        .order('bulan', { ascending: false })
    ]);

    if (gasResult.error) {
      throw gasResult.error;
    }

    if (factorResult.error) {
      throw factorResult.error;
    }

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
