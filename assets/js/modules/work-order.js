
import { getClient } from '../services/supabase-client.js';

const STATUS = ['OPEN', 'CLOSED', 'WAITING MATERIAL', 'OUT OF SCOPE'];

const esc = value =>
  String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));

function ensureLayout(root) {
  if (root.dataset.ready) return;
  root.dataset.ready = '1';

  root.innerHTML = `
    <style>
      .wo-wrap {
        display: grid;
        gap: 18px;
      }

      .wo-head {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
        flex-wrap: wrap;
      }

      .wo-head h2 {
        margin: 0;
        font-size: 22px;
        color: #172033;
      }

      .wo-head p {
        margin: 6px 0 0;
        color: #7b8798;
        font-size: 12px;
      }

      .wo-actions {
        display: flex;
        gap: 9px;
        flex-wrap: wrap;
      }

      .wo-btn {
        border: 0;
        border-radius: 9px;
        padding: 10px 14px;
        background: #514fe5;
        color: #fff;
        font-weight: 700;
        cursor: pointer;
      }

      .wo-btn.secondary {
        background: #eef0f7;
        color: #344054;
      }

      .wo-btn:disabled {
        opacity: .6;
        cursor: not-allowed;
      }

      .wo-kpis {
        display: grid;
        grid-template-columns: repeat(5, minmax(130px, 1fr));
        gap: 12px;
      }

      .wo-kpi,
      .wo-panel {
        background: #fff;
        border: 1px solid #e8ebf2;
        border-radius: 14px;
        padding: 17px;
        box-shadow: 0 5px 18px #18233b08;
      }

      .wo-kpi small {
        display: block;
        color: #7b8798;
        font-size: 11px;
      }

      .wo-kpi strong {
        display: block;
        font-size: 26px;
        margin-top: 8px;
        color: #172033;
      }

      .wo-toolbar {
        display: flex;
        gap: 10px;
        flex-wrap: wrap;
        margin-bottom: 14px;
      }

      .wo-toolbar input,
      .wo-toolbar select,
      .wo-table select,
      .wo-notes {
        border: 1px solid #dce2ec;
        border-radius: 8px;
        padding: 9px 10px;
        background: #fff;
        color: #344054;
      }

      .wo-toolbar input {
        min-width: 220px;
        flex: 1;
      }

      /* STATUS DROPDOWN */

      .wo-status-select {
        font-weight: 700;
        min-width: 155px;
        cursor: pointer;
        transition: background .15s, border-color .15s;
      }

      .wo-status-open {
        background: #DCFCE7 !important;
        border-color: #86EFAC !important;
        color: #166534 !important;
      }

      .wo-status-closed {
        background: #DBEAFE !important;
        border-color: #93C5FD !important;
        color: #1D4ED8 !important;
      }

      .wo-status-waiting {
        background: #FFEDD5 !important;
        border-color: #FDBA74 !important;
        color: #9A3412 !important;
      }

      .wo-status-oos {
        background: #FEE2E2 !important;
        border-color: #FCA5A5 !important;
        color: #B91C1C !important;
      }

      .wo-status-select option {
        background: #fff;
        color: #344054;
      }

      .wo-table-wrap {
        overflow: auto;
      }

      .wo-table {
        width: 100%;
        border-collapse: collapse;
        min-width: 850px;
      }

      .wo-table th,
      .wo-table td {
        text-align: left;
        padding: 12px 10px;
        border-bottom: 1px solid #edf0f5;
        font-size: 12px;
        vertical-align: top;
      }

      .wo-table th {
        font-size: 10px;
        color: #7b8798;
        letter-spacing: .06em;
      }

      .wo-pill {
        display: inline-block;
        padding: 5px 8px;
        border-radius: 20px;
        background: #eef2ff;
        color: #4945c7;
        font-size: 10px;
        font-weight: 800;
      }

      .wo-muted {
        color: #8993a3;
      }

      .wo-detail {
        min-width: 180px;
        max-width: 250px;
        white-space: normal;
      }

      .wo-notes {
        width: 190px;
        min-height: 56px;
        resize: vertical;
        font: inherit;
        font-size: 11px;
      }

      .wo-error {
        padding: 13px;
        border-radius: 10px;
        background: #fff1f0;
        color: #b42318;
        font-size: 12px;
      }

      .wo-empty {
        text-align: center;
        padding: 30px;
        color: #8993a3;
        font-size: 12px;
      }

      @media(max-width: 900px) {
        .wo-kpis {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
      }
    </style>

    <div class="wo-wrap">

      <div class="wo-head">
        <div>
          <h2>Work Order Management</h2>
          <p>Monitoring permintaan pekerjaan dan progres penanganan Utility Team.</p>
        </div>

        <div class="wo-actions">
          <button class="wo-btn secondary" id="woRefresh">
            ↻ Refresh Data
          </button>

          <button class="wo-btn" id="woRequest">
            ＋ Request Work Order
          </button>
        </div>
      </div>

      <section class="wo-kpis">
        <article class="wo-kpi">
          <small>Total Issue</small>
          <strong id="woTotal">—</strong>
        </article>

        <article class="wo-kpi">
          <small>Open</small>
          <strong id="woOpen">—</strong>
        </article>

        <article class="wo-kpi">
          <small>Closed</small>
          <strong id="woClosed">—</strong>
        </article>

        <article class="wo-kpi">
          <small>Waiting Material</small>
          <strong id="woWaiting">—</strong>
        </article>

        <article class="wo-kpi">
          <small>Out of Scope</small>
          <strong id="woOut">—</strong>
        </article>
      </section>

      <section class="wo-panel">

        <div class="wo-toolbar">
          <input
            id="woSearch"
            type="search"
            placeholder="Cari MO, requester, lokasi, atau deskripsi..."
          >

          <select id="woFilter">
            <option value="ALL">Semua Status</option>
            ${STATUS.map(s => `<option value="${s}">${s}</option>`).join('')}
          </select>
        </div>

        <div id="woMessage"></div>

        <div class="wo-table-wrap">
          <table class="wo-table">
            <thead>
              <tr>
                <th>MO NUMBER</th>
                <th>REQUESTER</th>
                <th>LOCATION / CATEGORY</th>
                <th>DESCRIPTION</th>
                <th>CREATED</th>
                <th>STATUS</th>
                <th>WORK NOTES</th>
                <th>ACTION</th>
              </tr>
            </thead>

            <tbody id="woRows">
              <tr>
                <td colspan="8" class="wo-empty">
                  Memuat data Work Order...
                </td>
              </tr>
            </tbody>
          </table>
        </div>

      </section>
    </div>
  `;

  root.querySelector('#woRequest').addEventListener('click', () => {
    window.open('request-wo.html', '_blank', 'noopener');
  });

  root.querySelector('#woRefresh').addEventListener('click', () => {
    refreshWorkOrder();
  });

  root.querySelector('#woSearch').addEventListener('input', renderRows);
  root.querySelector('#woFilter').addEventListener('change', renderRows);

  root.addEventListener('change', event => {
    if (event.target.matches('[data-status]')) {
      applyStatusColor(event.target);
    }
  });

  root.addEventListener('click', async event => {
    const btn = event.target.closest('[data-save-wo]');
    if (!btn) return;

    const id = btn.dataset.saveWo;
    const row = records.find(x => x.id === id);
    if (!row) return;

    const tr = btn.closest('tr');
    const status = tr.querySelector('[data-status]').value;
    const notes = tr.querySelector('[data-notes]').value.trim();

    btn.disabled = true;
    btn.textContent = 'Saving...';

    try {
      const { error } = await getClient()
        .from('work_orders')
        .update({
          status,
          work_notes: notes
        })
        .eq('id', id);

      if (error) throw error;

      await refreshWorkOrder();

    } catch (err) {
      showMessage(`Gagal menyimpan: ${err.message}`, true);
      btn.disabled = false;
      btn.textContent = 'Simpan';
    }
  });
}

let records = [];

function applyStatusColor(select) {
  if (!select) return;

  select.classList.remove(
    'wo-status-open',
    'wo-status-closed',
    'wo-status-waiting',
    'wo-status-oos'
  );

  const classes = {
    'OPEN': 'wo-status-open',
    'CLOSED': 'wo-status-closed',
    'WAITING MATERIAL': 'wo-status-waiting',
    'OUT OF SCOPE': 'wo-status-oos'
  };

  if (classes[select.value]) {
    select.classList.add(classes[select.value]);
  }
}

function showMessage(message, error = false) {
  const el = document.getElementById('woMessage');

  if (el) {
    el.innerHTML = message
      ? `<div class="${error ? 'wo-error' : 'wo-muted'}">${esc(message)}</div>`
      : '';
  }
}

function renderRows() {
  const body = document.getElementById('woRows');
  if (!body) return;

  const term = (
    document.getElementById('woSearch')?.value || ''
  ).toLowerCase();

  const filter = document.getElementById('woFilter')?.value || 'ALL';

  const rows = records.filter(r =>
    (filter === 'ALL' || r.status === filter) &&
    [
      r.requester_wo_number,
      r.requester_name,
      r.requester_department,
      r.location,
      r.issue_category,
      r.issue_detail
    ].some(v => String(v || '').toLowerCase().includes(term))
  );

  if (!rows.length) {
    body.innerHTML = `
      <tr>
        <td colspan="8" class="wo-empty">
          Tidak ada Work Order yang sesuai.
        </td>
      </tr>
    `;
    return;
  }

  body.innerHTML = rows.map(r => `
    <tr>
      <td>
        <b>${esc(r.requester_wo_number)}</b>
      </td>

      <td>
        ${esc(r.requester_name)}
        <br>
        <span class="wo-muted">
          ${esc(r.requester_department)}
        </span>
      </td>

      <td>
        ${esc(r.location)}
        <br>
        <span class="wo-pill">
          ${esc(r.issue_category)}
        </span>
      </td>

      <td class="wo-detail">
        ${esc(r.issue_detail)}
        ${r.additional_notes
          ? `<br><span class="wo-muted">${esc(r.additional_notes)}</span>`
          : ''
        }
      </td>

      <td>
        ${r.created_at
          ? new Date(r.created_at).toLocaleDateString('id-ID')
          : '—'
        }
      </td>

      <td>
        <select class="wo-status-select" data-status>
          ${STATUS.map(s => `
            <option value="${s}" ${r.status === s ? 'selected' : ''}>
              ${s}
            </option>
          `).join('')}
        </select>
      </td>

      <td>
        <textarea
          class="wo-notes"
          data-notes
          placeholder="Catatan pengerjaan..."
        >${esc(r.work_notes || '')}</textarea>
      </td>

      <td>
        <button class="wo-btn" data-save-wo="${esc(r.id)}">
          Simpan
        </button>
      </td>
    </tr>
  `).join('');

  // Terapkan warna langsung saat tabel selesai dirender
  body.querySelectorAll('[data-status]').forEach(select => {
    applyStatusColor(select);
  });
}

export async function refreshWorkOrder() {
  const root = document.getElementById('workOrderMount');
  if (!root) return;

  ensureLayout(root);
  showMessage('');

  const body = document.getElementById('woRows');

  if (body) {
    body.innerHTML = `
      <tr>
        <td colspan="8" class="wo-empty">
          Memuat data...
        </td>
      </tr>
    `;
  }

  try {
    const { data, error } = await getClient()
      .from('work_orders')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;

    records = data || [];

    document.getElementById('woTotal').textContent = records.length;

    document.getElementById('woOpen').textContent =
      records.filter(r => r.status === 'OPEN').length;

    document.getElementById('woClosed').textContent =
      records.filter(r => r.status === 'CLOSED').length;

    document.getElementById('woWaiting').textContent =
      records.filter(r => r.status === 'WAITING MATERIAL').length;

    document.getElementById('woOut').textContent =
      records.filter(r => r.status === 'OUT OF SCOPE').length;

    renderRows();

  } catch (error) {
    records = [];
    renderRows();

    showMessage(
      `Tidak dapat memuat Work Order: ${error.message}. Pastikan tabel public.work_orders tersedia dan policy Supabase mengizinkan akses.`,
      true
    );
  }
}
