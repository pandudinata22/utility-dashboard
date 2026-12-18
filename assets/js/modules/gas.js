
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
  }
};

let rows = [];
let factors = [];
let period = {};

let trendChart = null;

let trendCategory = 'ALL';
let trendParameter = 'pemakaian';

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

  return Number(row[prs.usage]) * factor;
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
        height: 340px;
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
          height: 270px;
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

  drawKpis();
  drawTrend();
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

function drawKpis() {
  const el = document.getElementById('umKpis');

  // PEMAKAIAN GAS
  const gd67Usage = sumConsumption(PRS.prs1.usage);
  const gd4Usage = sumConsumption(PRS.prs2.usage);

  const totalUsage =
    gd67Usage === null && gd4Usage === null
      ? null
      : (gd67Usage || 0) + (gd4Usage || 0);

  // ENERGI GAS
  const gd67MMBTU = sumMMBTU('prs1');
  const gd4MMBTU = sumMMBTU('prs2');

  const totalMMBTU =
    gd67MMBTU === null && gd4MMBTU === null
      ? null
      : (gd67MMBTU || 0) + (gd4MMBTU || 0);

  // TEKANAN GAS: NILAI TERAKHIR
  const gd67Pressure = getLatestRecord(PRS.prs1.pressure);
  const gd4Pressure = getLatestRecord(PRS.prs2.pressure);

  const periodMeta =
    `${rows.length.toLocaleString('id-ID')} record pada periode terpilih`;

  el.innerHTML = [

    // KELOMPOK 1: PEMAKAIAN GAS

    createKpi(
      'Total Pemakaian Gas',
      totalUsage,
      'm³',
      null,
      periodMeta
    ),

    createKpi(
      'Pemakaian Gas GD 6/7',
      gd67Usage,
      'm³',
      null,
      periodMeta
    ),

    createKpi(
      'Pemakaian Gas GD 4',
      gd4Usage,
      'm³',
      null,
      periodMeta
    ),

    // KELOMPOK 2: MMBTU

    createKpi(
      'Total MMBTU',
      totalMMBTU,
      'MMBTU',
      null,
      'Akumulasi GD 6/7 + GD 4'
    ),

    createKpi(
      'MMBTU GD 6/7',
      gd67MMBTU,
      'MMBTU',
      null,
      'Akumulasi periode terpilih'
    ),

    createKpi(
      'MMBTU GD 4',
      gd4MMBTU,
      'MMBTU',
      null,
      'Akumulasi periode terpilih'
    ),

    // KELOMPOK 3: TEKANAN GAS

    createKpi(
      'Tekanan Gas GD 6/7',
      gd67Pressure?.[PRS.prs1.pressure] ?? null,
      'bar',
      gd67Pressure
    ),

    createKpi(
      'Tekanan Gas GD 4',
      gd4Pressure?.[PRS.prs2.pressure] ?? null,
      'bar',
      gd4Pressure
    )

  ].join('');
}

// =====================================================
// DATASET GRAFIK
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

  datasets.forEach(dataset => {
    const prsKey = dataset.label.startsWith('PRS 1')
      ? 'prs1'
      : 'prs2';

    dataset.data = chartRows.map(row =>
      getParameterValue(
        row,
        prsKey,
        trendParameter
      )
    );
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

                return `${context.dataset.label}: ${
                  value === null ? '—' : fmt(value, 4)
                } ${parameter.unit}`;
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
