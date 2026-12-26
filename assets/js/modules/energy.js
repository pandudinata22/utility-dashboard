
import { getClient, fetchMasterLimits } from '../services/supabase-client.js';

const CFG = {
  table: 'energi',
  title: 'ENERGY MONITORING',
  desc: 'Monitoring pemakaian energi listrik dan power factor.'
};

// ==============================
// KONFIGURASI METER LISTRIK
// ==============================

const METERS = [
  {
    id: '147',
    title: 'Meter 147',
    wbp: 'pakai_147_wbp',
    lwbp: 'pakai_147_lwbp',
    multiplier: 50
  },
  {
    id: '197',
    title: 'Meter 197',
    wbp: 'pakai_197_wbp',
    lwbp: 'pakai_197_lwbp',
    multiplier: 60
  },
  {
    id: '555',
    title: 'Meter 555',
    wbp: 'pakai_555_wbp',
    lwbp: 'pakai_555_lwbp',
    multiplier: 2000
  }
];

// Tarif energi PLN berdasarkan tagihan November 2026.
// Tarif PTL per kWh, belum termasuk PBJT-TL.
const ENERGY_TARIFF = {
  '147': { lwbp: 972, wbp: 1458 },
  '197': { lwbp: 972, wbp: 1458 },
  '555': { lwbp: 1726.75, wbp: 1726.75 }
};
const PBJT_RATE = 0.03;

// ==============================
// KONFIGURASI POWER FACTOR
// ==============================

const PF_METERS = [
  {
    id: '125',
    title: 'PF Cap Bank 125',
    field: 'pf_cap125'
  },
  {
    id: '150',
    title: 'PF Cap Bank 150',
    field: 'pf_cap150'
  },
  {
    id: '300',
    title: 'PF Cap Bank 300',
    field: 'pf_cap300'
  }
];

const COLORS = [
  '#2563eb',
  '#16a34a',
  '#f59e0b'
];

let rows = [];
let limits = [];
let period = {};

let energyChart = null;
let costChart = null;
let pfChart = null;

let energyCategory = 'ALL';
let energyParameter = 'total';
let costCategory = 'ALL';
let pfCategory = 'ALL';

// ==============================
// HELPER
// ==============================

const fmt = v =>
  Number(v).toLocaleString('id-ID', {
    maximumFractionDigits: 2
  });

const esc = s =>
  String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));

function dateOf(r) {
  const raw = r?.waktu_submit ||
    (r?.tanggal && r?.jam
      ? `${r.tanggal}T${r.jam}`
      : null);

  if (!raw) return null;

  const d = new Date(raw);

  return Number.isNaN(d.getTime()) ? null : d;
}

function dateText(r) {
  const d = dateOf(r);

  return d
    ? d.toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      })
    : '—';
}

// ==============================
// MASTER BATAS / THRESHOLD PF
// ==============================

function rule(field) {
  return limits.find(x =>
    x.modul === CFG.table &&
    x.field === field
  );
}

function status(field, value) {
  const r = rule(field);

  if (
    value === null ||
    value === undefined ||
    value === ''
  ) return 'unknown';

  if (!r) return 'unknown';

  const n = Number(value);
  const direction = String(r.arah_alarm || '').toUpperCase();

  if (!Number.isFinite(n)) return 'unknown';

  if (direction === 'HIGH') {
    if (
      r.crit_threshold != null &&
      n > Number(r.crit_threshold)
    ) return 'critical';

    if (
      r.warn_threshold != null &&
      n > Number(r.warn_threshold)
    ) return 'warning';

    return 'normal';
  }

  if (direction === 'LOW') {
    if (
      r.crit_threshold != null &&
      n < Number(r.crit_threshold)
    ) return 'critical';

    if (
      r.warn_threshold != null &&
      n < Number(r.warn_threshold)
    ) return 'warning';

    return 'normal';
  }

  if (direction === 'RANGE') {
    let x = r.range_threshold;

    if (typeof x === 'string') {
      try {
        x = JSON.parse(x);
      } catch {
        return 'unknown';
      }
    }

    if (!x) return 'unknown';

    if (
      (x.crit_low != null && n < Number(x.crit_low)) ||
      (x.crit_high != null && n > Number(x.crit_high))
    ) return 'critical';

    if (
      (x.warn_low != null && n < Number(x.warn_low)) ||
      (x.warn_high != null && n > Number(x.warn_high))
    ) return 'warning';

    return 'normal';
  }

  return 'unknown';
}

function statusText(s) {
  return {
    normal: 'Normal',
    warning: 'Warning',
    critical: 'Critical',
    unknown: 'Belum ada batas'
  }[s] || s;
}

// ==============================
// PERHITUNGAN PEMAKAIAN KWH
// ==============================

// WBP dan LWBP dikalikan sesuai multiplier meter.
function getConsumption(record, meter, parameter) {
  const rawWBP = record[meter.wbp];
  const rawLWBP = record[meter.lwbp];

  const hasWBP =
    rawWBP !== null &&
    rawWBP !== undefined &&
    rawWBP !== '';

  const hasLWBP =
    rawLWBP !== null &&
    rawLWBP !== undefined &&
    rawLWBP !== '';

  const multiplier = Number(meter.multiplier || 1);

  const wbp = hasWBP
    ? Number(rawWBP) * multiplier
    : null;

  const lwbp = hasLWBP
    ? Number(rawLWBP) * multiplier
    : null;

  if (parameter === 'wbp') {
    return wbp !== null && Number.isFinite(wbp)
      ? wbp
      : null;
  }

  if (parameter === 'lwbp') {
    return lwbp !== null && Number.isFinite(lwbp)
      ? lwbp
      : null;
  }

  if (wbp === null && lwbp === null) {
    return null;
  }

  return (wbp !== null && Number.isFinite(wbp) ? wbp : 0) +
    (lwbp !== null && Number.isFinite(lwbp) ? lwbp : 0);
}

// Akumulasi pemakaian meter sesuai periode filter.
function totalConsumption(meter) {
  let total = 0;
  let found = false;

  rows.forEach(record => {
    const value = getConsumption(record, meter, 'total');

    if (value !== null && Number.isFinite(value)) {
      total += value;
      found = true;
    }
  });

  return found ? total : null;
}

// Total gabungan ketiga meter.
function grandTotalConsumption() {
  const values = METERS.map(meter =>
    totalConsumption(meter)
  );

  const available = values.filter(value =>
    value !== null && Number.isFinite(value)
  );

  if (!available.length) return null;

  return available.reduce((sum, value) => sum + value, 0);
}

// ==============================
// PERHITUNGAN ESTIMASI COST LISTRIK
// ==============================
const fmtIDR = value => Number(value || 0).toLocaleString('id-ID', { maximumFractionDigits: 0 });

function getElectricityCost(record, meter) {
  const tariff = ENERGY_TARIFF[meter.id];
  if (!tariff) return null;
  const wbp = getConsumption(record, meter, 'wbp');
  const lwbp = getConsumption(record, meter, 'lwbp');
  if (wbp === null && lwbp === null) return null;
  const ptl = (Number(wbp) || 0) * tariff.wbp + (Number(lwbp) || 0) * tariff.lwbp;
  const pbjt = ptl * PBJT_RATE;
  return { ptl, pbjt, total: ptl + pbjt };
}
function totalElectricityCost(meter) {
  let total = 0, found = false;
  rows.forEach(record => {
    const cost = getElectricityCost(record, meter);
    if (cost && Number.isFinite(cost.total)) { total += cost.total; found = true; }
  });
  return found ? total : null;
}
function grandTotalElectricityCost() {
  const values = METERS.map(totalElectricityCost).filter(v => v !== null && Number.isFinite(v));
  return values.length ? values.reduce((a,b)=>a+b,0) : null;
}

// ==============================
// DATA TERAKHIR POWER FACTOR
// ==============================

function latestPF(field) {
  return rows.find(record =>
    record[field] !== null &&
    record[field] !== undefined &&
    record[field] !== ''
  ) || null;
}

// Informasi update terakhir PF.
function updateMeta(record) {
  if (!record) {
    return `
      <div class="en-update">
        Belum ada data update
      </div>
    `;
  }

  return `
    <div class="en-update">
      <div>${esc(dateText(record))}</div>
      <div>
        Shift ${esc(record.shift ?? '—')}
        · PIC ${esc(record.pic || '—')}
      </div>
    </div>
  `;
}

// ==============================
// RENDER DASHBOARD
// ==============================

function render() {
  const pv = document.getElementById('pageView');

  pv.innerHTML = `
  <style>

    .en-section {
      background: var(--card,#fff);
      border: 1px solid var(--border,#e2e8f0);
      border-radius: 13px;
      padding: 15px;
      margin-top: 14px;
    }

    .en-grid {
      display: grid;
      grid-template-columns: repeat(4,minmax(0,1fr));
      gap: 12px;
      margin: 14px 0;
    }

    .en-card {
      background: var(--card,#fff);
      border: 1px solid var(--border,#e2e8f0);
      border-radius: 12px;
      padding: 14px;
      min-width: 0;
    }

    .en-card small {
      display: block;
      color: var(--muted,#64748b);
      font-size: 11px;
      margin-bottom: 8px;
    }

    .en-card strong {
      font-size: 23px;
      overflow-wrap: anywhere;
    }

    .en-unit {
      font-size: 12px;
      color: var(--muted,#64748b);
      font-weight: 400;
    }

    .en-update {
      font-size: 10px;
      line-height: 1.6;
      color: var(--muted,#64748b);
      margin-top: 9px;
      padding-top: 8px;
      border-top: 1px solid var(--border,#e2e8f0);
    }

    .en-pill {
      display: inline-block;
      padding: 4px 8px;
      border-radius: 20px;
      font-size: 10px;
      margin-top: 8px;
      background: #e2e8f0;
      color: #475569;
    }

    .en-pill.normal {
      background: #dcfce7;
      color: #166534;
    }

    .en-pill.warning {
      background: #fef3c7;
      color: #92400e;
    }

    .en-pill.critical {
      background: #fee2e2;
      color: #991b1b;
    }

    .en-toolbar {
      display: flex;
      gap: 12px;
      flex-wrap: wrap;
      margin: 12px 0;
    }

    .en-toolbar label {
      display: flex;
      flex-direction: column;
      gap: 5px;
      font-size: 12px;
      min-width: 170px;
    }

    .en-toolbar select {
      padding: 9px;
      border: 1px solid var(--border,#e2e8f0);
      border-radius: 8px;
      background: var(--card,#fff);
      color: inherit;
    }

    .en-chart {
      height: 300px;
      position: relative;
    }

    .en-chart canvas {
      width: 100% !important;
      height: 100% !important;
    }

    .en-heading {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }

    .en-heading h3 {
      margin: 0;
    }

    @media(max-width:760px) {
      .en-grid {
        grid-template-columns: repeat(2,minmax(0,1fr));
      }
    }

    @media(max-width:480px) {
      .en-grid {
        grid-template-columns: 1fr;
      }

      .en-chart {
        height: 250px;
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

  <!-- ENERGY CONSUMPTION -->
  <section>
    <h3>Energy Consumption</h3>

    <p style="font-size:11px;color:var(--muted)">
      Total pemakaian listrik berdasarkan periode yang dipilih.
    </p>

    <div class="en-grid" id="enConsumptionCards"></div>
  </section>

  <!-- ENERGY TREND -->
  <section class="en-section">

    <div class="en-heading">
      <h3>Energy Consumption Trend</h3>
    </div>

    <div class="en-toolbar">

      <label>
        Category
        <select id="enCategory">
          <option value="ALL">Semua</option>
          <option value="147">147</option>
          <option value="197">197</option>
          <option value="555">555</option>
        </select>
      </label>

      <label>
        Parameter
        <select id="enParameter">
          <option value="total">Total</option>
          <option value="wbp">WBP</option>
          <option value="lwbp">LWBP</option>
        </select>
      </label>

    </div>

    <div class="en-chart">
      <canvas id="enTrend"></canvas>

      <div class="chart-empty" id="enTrendEmpty">
        Belum ada data historis.
      </div>
    </div>

  </section>

  <!-- ELECTRICITY COST MONITORING -->
  <section style="margin-top:18px">
    <div class="en-heading"><div>
      <h3>Electricity Cost Monitoring</h3>
      <p style="font-size:11px;color:var(--muted);margin:5px 0 0">Estimasi biaya berdasarkan kWh WBP/LWBP, tarif PLN, dan PBJT-TL 3%.</p>
    </div></div>
    <div class="en-grid" id="enCostCards"></div>
  </section>
  <section class="en-section">
    <div class="en-heading"><div>
      <h3>Electricity Cost Trend</h3>
      <p style="font-size:11px;color:var(--muted);margin:5px 0 0">Tren estimasi biaya per pencatatan berdasarkan pengali meter dan tarif.</p>
    </div></div>
    <div class="en-toolbar"><label>Category
      <select id="enCostCategory">
        <option value="ALL">Semua Meter</option><option value="147">Meter 147</option>
        <option value="197">Meter 197</option><option value="555">Meter 555</option>
      </select>
    </label></div>
    <div class="en-chart"><canvas id="enCostTrend"></canvas><div class="chart-empty" id="enCostEmpty">Belum ada data biaya listrik.</div></div>
  </section>

  <!-- POWER FACTOR CARDS -->
  <section style="margin-top:18px">

    <h3>Power Factor Monitoring</h3>

    <p style="font-size:11px;color:var(--muted)">
      Menampilkan nilai PF terakhir yang tersedia.
    </p>

    <div class="en-grid" id="enPFCards"></div>

  </section>

  <!-- POWER FACTOR TREND -->
  <section class="en-section">

    <div class="en-heading">
      <h3>Power Factor Trend</h3>
    </div>

    <div class="en-toolbar">

      <label>
        Category
        <select id="enPFCategory">
          <option value="ALL">Semua</option>
          <option value="125">125</option>
          <option value="150">150</option>
          <option value="300">300</option>
        </select>
      </label>

    </div>

    <div class="en-chart">
      <canvas id="enPFTrend"></canvas>

      <div class="chart-empty" id="enPFEmpty">
        Belum ada data PF historis.
      </div>
    </div>

  </section>
  `;

  // Set filter sesuai pilihan terakhir.
  document.getElementById('enCategory').value = energyCategory;
  document.getElementById('enParameter').value = energyParameter;
  document.getElementById('enPFCategory').value = pfCategory;
  document.getElementById('enCostCategory').value = costCategory;

  // Event filter Energy.
  document.getElementById('enCategory').onchange = e => {
    energyCategory = e.target.value;
    drawEnergyTrend();
  };

  document.getElementById('enParameter').onchange = e => {
    energyParameter = e.target.value;
    drawEnergyTrend();
  };

  // Event filter cost.
  document.getElementById('enCostCategory').onchange = e => {
    costCategory = e.target.value;
    drawCostTrend();
  };

  // Event filter PF.
  document.getElementById('enPFCategory').onchange = e => {
    pfCategory = e.target.value;
    drawPFTrend();
  };

  drawConsumptionCards();
  drawPFCards();
  drawEnergyTrend();
  drawCostCards();
  drawCostTrend();
  drawPFTrend();
}

// ==============================
// KARTU ENERGY CONSUMPTION
// ==============================

function drawConsumptionCards() {
  const el = document.getElementById('enConsumptionCards');

  // Hitung masing-masing meter.
  const meterTotals = METERS.map(meter => ({
    meter,
    value: totalConsumption(meter)
  }));

  // Hitung total gabungan ketiga meter.
  const grandTotal = grandTotalConsumption();

  el.innerHTML = `

    <!-- KARTU PERTAMA: TOTAL KWH -->
    <article class="en-card">

      <small>Total Pemakaian Listrik</small>

      <strong>
        ${grandTotal === null ? '—' : fmt(grandTotal)}
        <span class="en-unit">kWh</span>
      </strong>

      <div style="margin-top:8px;font-size:10px;color:var(--muted)">
        Total 147 + 197 + 555
      </div>

    </article>

    <!-- KARTU MASING-MASING METER -->
    ${meterTotals.map(({ meter, value }) => `

      <article class="en-card">

        <small>Total Pemakaian ${meter.title}</small>

        <strong>
          ${value === null ? '—' : fmt(value)}
          <span class="en-unit">kWh</span>
        </strong>

      </article>

    `).join('')}

  `;
}

// ==============================
// KARTU ELECTRICITY COST
// ==============================
function drawCostCards() {
  const el = document.getElementById('enCostCards');
  const total = grandTotalElectricityCost();
  el.innerHTML = `
    <article class="en-card en-cost-total">
      <small>Estimasi Total Biaya Listrik</small>
      <strong><span class="en-unit">Rp</span> ${total === null ? '—' : fmtIDR(total)}</strong>
      <div style="margin-top:8px;font-size:10px;color:var(--muted)">Termasuk estimasi PBJT-TL 3%</div>
    </article>
    ${METERS.map(meter => {
      const value = totalElectricityCost(meter);
      return `<article class="en-card">
        <small>Estimasi Biaya ${meter.title}</small>
        <strong><span class="en-unit">Rp</span> ${value === null ? '—' : fmtIDR(value)}</strong>
        <div style="margin-top:8px;font-size:10px;color:var(--muted)">PTL + PBJT-TL 3%</div>
      </article>`;
    }).join('')}
  `;
}

// ==============================
// ELECTRICITY COST TREND
// ==============================
function drawCostTrend() {
  if (costChart) { costChart.destroy(); costChart = null; }
  const selectedMeters = costCategory === 'ALL' ? METERS : METERS.filter(m => m.id === costCategory);
  const sortedRows = rows.filter(record => dateOf(record)).slice().sort((a,b)=>dateOf(a)-dateOf(b));
  const datasets = selectedMeters.map((meter,index) => ({
    label: `Meter ${meter.id}`,
    data: sortedRows.map(record => {
      const cost = getElectricityCost(record,meter);
      return cost ? cost.total : null;
    }),
    borderColor: COLORS[index], backgroundColor: COLORS[index],
    borderWidth: 2, pointRadius: sortedRows.length > 80 ? 0 : 2,
    pointHoverRadius: 4, tension: 0.25, fill: false, spanGaps: true
  }));
  const hasData = datasets.some(ds => ds.data.some(v => v !== null && Number.isFinite(v)));
  const empty = document.getElementById('enCostEmpty');
  if (!hasData || !window.Chart) { empty.style.display = 'grid'; return; }
  empty.style.display = 'none';
  costChart = new Chart(document.getElementById('enCostTrend'), {
    type:'line',
    data:{
      labels:sortedRows.map(record=>dateOf(record).toLocaleString('id-ID',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})),
      datasets
    },
    options:{
      responsive:true, maintainAspectRatio:false,
      interaction:{mode:'index',intersect:false},
      plugins:{
        legend:{display:true,position:'bottom'},
        tooltip:{callbacks:{label:ctx=>`${ctx.dataset.label}: Rp ${ctx.parsed.y==null?'—':fmtIDR(ctx.parsed.y)}`}}
      },
      scales:{
        x:{title:{display:true,text:'Waktu'},ticks:{maxTicksLimit:10,maxRotation:0,autoSkip:true}},
        y:{beginAtZero:true,title:{display:true,text:'Estimasi Biaya (Rp)'},ticks:{callback:value=>{
          const n=Number(value);
          if(n>=1000000)return `Rp ${(n/1000000).toFixed(1)} jt`;
          if(n>=1000)return `Rp ${(n/1000).toFixed(0)} rb`;
          return `Rp ${fmtIDR(n)}`;
        }}}
      }
    }
  });
}

// ==============================

// KARTU POWER FACTOR
// ==============================

function drawPFCards() {
  const el = document.getElementById('enPFCards');

  el.innerHTML = PF_METERS.map(meter => {

    const record = latestPF(meter.field);
    const value = record?.[meter.field];

    const s = status(meter.field, value);

    return `

      <article class="en-card">

        <small>${meter.title}</small>

        <strong>
          ${value == null ? '—' : fmt(value)}
          <span class="en-unit">PF</span>
        </strong>

        <div>
          <span class="en-pill ${s}">
            ${statusText(s)}
          </span>
        </div>

        ${updateMeta(record)}

      </article>

    `;

  }).join('');
}

// ==============================
// ENERGY CONSUMPTION TREND
// ==============================

function drawEnergyTrend() {

  if (energyChart) {
    energyChart.destroy();
    energyChart = null;
  }

  const selectedMeters = energyCategory === 'ALL'
    ? METERS
    : METERS.filter(meter => meter.id === energyCategory);

  const sortedRows = rows
    .filter(record => dateOf(record))
    .slice()
    .sort((a, b) => dateOf(a) - dateOf(b));

  const datasets = selectedMeters.map((meter, index) => {

    const values = sortedRows.map(record =>
      getConsumption(record, meter, energyParameter)
    );

    return {
      label: `Meter ${meter.id}`,

      data: values,

      borderColor: COLORS[index],
      backgroundColor: COLORS[index],

      borderWidth: 2,

      pointRadius: sortedRows.length > 80 ? 0 : 2,
      pointHoverRadius: 4,

      tension: 0.25,
      fill: false,
      spanGaps: true
    };

  });

  const hasData = datasets.some(ds =>
    ds.data.some(value =>
      value !== null && Number.isFinite(value)
    )
  );

  const empty = document.getElementById('enTrendEmpty');

  if (!hasData || !window.Chart) {
    empty.style.display = 'grid';
    return;
  }

  empty.style.display = 'none';

  const parameterLabel = {
    total: 'Total Pemakaian',
    wbp: 'Pemakaian WBP',
    lwbp: 'Pemakaian LWBP'
  }[energyParameter];

  energyChart = new Chart(
    document.getElementById('enTrend'),
    {
      type: 'line',

      data: {
        labels: sortedRows.map(record => {

          const d = dateOf(record);

          return d.toLocaleString('id-ID', {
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
              label: context =>
                `${context.dataset.label}: ${
                  context.parsed.y == null
                    ? '—'
                    : fmt(context.parsed.y) + ' kWh'
                }`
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
              text: `${parameterLabel} (kWh)`
            }
          }

        }

      }
    }
  );
}

// ==============================
// POWER FACTOR TREND
// ==============================

function drawPFTrend() {

  if (pfChart) {
    pfChart.destroy();
    pfChart = null;
  }

  const selectedMeters = pfCategory === 'ALL'
    ? PF_METERS
    : PF_METERS.filter(meter => meter.id === pfCategory);

  const sortedRows = rows
    .filter(record => dateOf(record))
    .slice()
    .sort((a, b) => dateOf(a) - dateOf(b));

  const datasets = selectedMeters.map((meter, index) => ({

    label: meter.title,

    data: sortedRows.map(record => {

      const value = record[meter.field];

      return value === null ||
        value === undefined ||
        value === ''
          ? null
          : Number(value);

    }),

    borderColor: COLORS[index],
    backgroundColor: COLORS[index],

    borderWidth: 2,

    pointRadius: sortedRows.length > 80 ? 0 : 2,
    pointHoverRadius: 4,

    tension: 0.25,
    fill: false,
    spanGaps: true

  }));

  const hasData = datasets.some(ds =>
    ds.data.some(value =>
      value !== null && Number.isFinite(value)
    )
  );

  const empty = document.getElementById('enPFEmpty');

  if (!hasData || !window.Chart) {
    empty.style.display = 'grid';
    return;
  }

  empty.style.display = 'none';

  pfChart = new Chart(
    document.getElementById('enPFTrend'),
    {
      type: 'line',

      data: {

        labels: sortedRows.map(record => {

          const d = dateOf(record);

          return d.toLocaleString('id-ID', {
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
              text: 'Power Factor'
            }
          }

        }

      }
    }
  );
}

// ==============================
// REFRESH DATA SUPABASE
// ==============================

export async function refresh_energy(getPeriod) {

  try {

    period = typeof getPeriod === 'function'
      ? getPeriod()
      : getPeriod || {};

    const db = getClient();

    let q = db
      .from(CFG.table)
      .select('*')
      .order('waktu_submit', { ascending: false })
      .limit(5000);

    if (period.from) {
      q = q.gte('tanggal', period.from);
    }

    if (period.to) {
      q = q.lte('tanggal', period.to);
    }

    const [res, lim] = await Promise.all([
      q,
      fetchMasterLimits()
    ]);

    if (res.error) throw res.error;

    rows = (res.data || [])
      .slice()
      .sort((a, b) =>
        (dateOf(b)?.getTime() || 0) -
        (dateOf(a)?.getTime() || 0)
      );

    limits = lim || [];

    render();

  } catch (e) {

    const pv = document.getElementById('pageView');

    if (pv) {
      pv.innerHTML = `
        <section class="card panel">
          <h3>Gagal memuat ${CFG.title}</h3>
          <p>${esc(e?.message || e)}</p>
        </section>
      `;
    }

    console.error(e);

  }

}
