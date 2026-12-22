
import { getClient } from '../services/supabase-client.js';

const STATUS = [
  'OPEN',
  'CLOSED',
  'WAITING MATERIAL',
  'OUT OF SCOPE'
];

const GROUPS = [
  'Group A',
  'Group B',
  'Group C',
  'ALL'
];

const GROUP_INFO = [
  {
    name: 'Group A',
    leader: 'Rifqi (TL)',
    members: 'Akmal, Nico, Khalid, Fathan, Tito',
    color: 'blue'
  },
  {
    name: 'Group B',
    leader: 'Heru (TL)',
    members: 'Kalim, Ojan, Faqih, Amin, Juan',
    color: 'green'
  },
  {
    name: 'Group C',
    leader: 'Maul (TL)',
    members: 'Hasabi, Revan, Fachrul, Anggra, Taufiq',
    color: 'orange'
  },
  {
    name: 'ALL',
    leader: 'Kerja sama antar-shift',
    members: 'Pekerjaan yang membutuhkan kolaborasi lintas shift',
    color: 'purple'
  }
];

const esc = value =>
  String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));

let records = [];
let currentPage = 1;
const PAGE_SIZE = 10;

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

      .wo-groups {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 12px;
      }

      .wo-group-info {
        border: 1px solid #e8ebf2;
        border-radius: 12px;
        padding: 14px;
        background: #fff;
        min-width: 0;
      }

      .wo-group-info h4 {
        margin: 0 0 5px;
        font-size: 14px;
      }

      .wo-group-info p {
        margin: 3px 0;
        color: #667085;
        font-size: 11px;
        line-height: 1.5;
      }

      .wo-group-info.blue {
        border-top: 4px solid #3b82f6;
      }

      .wo-group-info.green {
        border-top: 4px solid #10b981;
      }

      .wo-group-info.orange {
        border-top: 4px solid #f59e0b;
      }

      .wo-group-info.purple {
        border-top: 4px solid #8b5cf6;
      }

      .wo-group-distribution { margin-top: 12px; padding-top: 10px; border-top: 1px solid #edf0f4; }
      .wo-group-distribution-top { display:flex; align-items:center; justify-content:space-between; gap:8px; }
      .wo-group-distribution-top strong { font-size:22px; line-height:1; color:#172033; }
      .wo-group-distribution-track { height:10px; margin:10px 0 6px; border-radius:99px; background:#edf0f4; overflow:hidden; }
      .wo-group-distribution-fill { display:block; height:100%; width:0; border-radius:99px; transition:width .25s ease; }
      .wo-group-info.blue .wo-group-distribution-fill { background:#3b82f6; }
      .wo-group-info.green .wo-group-distribution-fill { background:#10b981; }
      .wo-group-info.orange .wo-group-distribution-fill { background:#f59e0b; }
      .wo-group-distribution small { color:#8491a3; font-size:11px; }
      @media(max-width:900px){ .wo-groups{grid-template-columns:repeat(2,minmax(0,1fr));} }
      @media(max-width:560px){ .wo-groups{grid-template-columns:1fr;} }

      .wo-progress-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 12px;
      }

      .wo-progress-card,
      .wo-distribution-card {
        background: #fff;
        border: 1px solid #e8ebf2;
        border-radius: 12px;
        padding: 16px;
        min-width: 0;
      }

      .wo-progress-top {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
      }

      .wo-progress-top b {
        font-size: 13px;
        color: #344054;
      }

      .wo-progress-pct {
        font-size: 23px;
        font-weight: 800;
        color: #172033;
      }

      .wo-progress-track {
        height: 10px;
        background: #edf0f5;
        border-radius: 20px;
        overflow: hidden;
        margin: 12px 0 7px;
      }

      .wo-progress-fill,
      .wo-distribution-fill {
        height: 100%;
        border-radius: 20px;
        transition: width .25s;
      }

      .wo-progress-fill.blue,
      .wo-distribution-fill.blue {
        background: #3b82f6;
      }

      .wo-progress-fill.green,
      .wo-distribution-fill.green {
        background: #10b981;
      }

      .wo-progress-fill.orange,
      .wo-distribution-fill.orange {
        background: #f59e0b;
      }

      .wo-progress-meta {
        font-size: 11px;
        color: #7b8798;
      }

      .wo-distribution-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 12px;
      }

      .wo-distribution-count {
        color: #7b8798;
        font-size: 11px;
        font-weight: 600;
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

      .wo-toolbar select {
        min-width: 145px;
      }

      .wo-table-wrap {
        overflow: auto;
      }

      .wo-table {
        width: 100%;
        border-collapse: collapse;
        min-width: 1100px;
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
        width: 180px;
        min-height: 56px;
        resize: vertical;
        font: inherit;
        font-size: 11px;
      }

      .wo-group-select {
        min-width: 125px;
        font-weight: 700;
        cursor: pointer;
      }

      .wo-group-select:invalid {
        color: #8993a3;
        border-color: #f59e0b;
        background: #fffbeb;
      }

      .wo-status-select {
        font-weight: 700;
        min-width: 155px;
        cursor: pointer;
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

      .wo-error {
        padding: 13px;
        border-radius: 10px;
        background: #fff1f0;
        color: #b42318;
        font-size: 12px;
        margin-bottom: 10px;
      }

      .wo-success {
        padding: 13px;
        border-radius: 10px;
        background: #ecfdf3;
        color: #027a48;
        font-size: 12px;
        margin-bottom: 10px;
      }

      .wo-empty {
        text-align: center;
        padding: 30px;
        color: #8993a3;
        font-size: 12px;
      }

      .wo-section-title {
        margin: 0 0 12px;
        font-size: 15px;
        color: #253047;
      }

      .wo-section-subtitle {
        margin: -6px 0 14px;
        color: #8993a3;
        font-size: 11px;
      }

      @media(max-width:1000px) {
        .wo-kpis {
          grid-template-columns: repeat(2, minmax(130px, 1fr));
        }

        .wo-groups {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }

        .wo-progress-grid,
        .wo-distribution-grid {
          grid-template-columns: 1fr;
        }
      }

      @media(max-width:560px) {
        .wo-groups {
          grid-template-columns: 1fr;
        }

        .wo-kpis {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
      }

      .wo-pagination{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-top:16px;padding-top:14px;border-top:1px solid #edf0f4}
      .wo-pagination-info{font-size:12px;color:#7b8798}
      .wo-pagination-pages{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
      .wo-page-btn{min-width:34px;height:34px;padding:0 10px;border:1px solid #dce2ec;border-radius:8px;background:#fff;color:#344054;font-weight:650;cursor:pointer}
      .wo-page-btn:hover:not(:disabled){border-color:#514fe5;color:#514fe5}
      .wo-page-btn.active{background:#514fe5;border-color:#514fe5;color:#fff}
      .wo-page-btn:disabled{opacity:.4;cursor:not-allowed}
      @media(max-width:560px){.wo-pagination{align-items:flex-start}.wo-pagination-pages{gap:4px}.wo-page-btn{min-width:30px;height:32px;padding:0 8px}}
    </style>

    <div class="wo-wrap">

      <div class="wo-head">
        <div>
          <h2>Work Order Management</h2>
          <p>Monitoring permintaan pekerjaan, PIC Group, dan progres penanganan Utility Team.</p>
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
        <h3 class="wo-section-title">PIC / Work Group</h3>
        <p class="wo-section-subtitle">
          Pembagian tanggung jawab pengerjaan Work Order.
        </p>

        <div class="wo-groups">
          ${GROUP_INFO.map(g => `
            <article class="wo-group-info ${g.color}">
              <h4>${esc(g.name)}</h4>
              <p><b>${esc(g.leader)}</b></p>
              <p>${esc(g.members)}</p>
              ${g.name !== 'ALL' ? `
                <div class="wo-group-distribution">
                  <div class="wo-group-distribution-top">
                    <span></span>
                    <strong id="woGroupPct${g.name.slice(-1)}">0%</strong>
                  </div>
                  <div class="wo-group-distribution-track">
                    <i class="wo-group-distribution-fill" id="woGroupBar${g.name.slice(-1)}"></i>
                  </div>
                  <small id="woGroupCount${g.name.slice(-1)}">0 WO</small>
                </div>
              ` : ''}
            </article>
          `).join('')}
        </div>
      </section>

      <section class="wo-panel">

        <div class="wo-toolbar">
          <input
            id="woSearch"
            type="search"
            placeholder="Cari MO, requester, lokasi, atau deskripsi..."
          >

          <select id="woFilter">
            <option value="__ALL__">Semua Status</option>
            ${STATUS.map(s => `
              <option value="${esc(s)}">${esc(s)}</option>
            `).join('')}
          </select>

          <select id="woGroupFilter">
            ${GROUPS.map(g => `
              <option
                value="${esc(g)}"
                ${g === 'ALL' ? 'selected' : ''}
              >
                ${esc(g)}
              </option>
            `).join('')}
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
                <th>PIC GROUP</th>
                <th>STATUS</th>
                <th>WORK NOTES</th>
                <th>ACTION</th>
              </tr>
            </thead>

            <tbody id="woRows">
              <tr>
                <td colspan="9" class="wo-empty">
                  Memuat data Work Order...
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div id="woPagination" class="wo-pagination"></div>

      </section>
    </div>
  `;

  root.querySelector('#woRequest').addEventListener('click', () => {
    window.open('request-wo.html', '_blank', 'noopener');
  });

  root.querySelector('#woRefresh').addEventListener(
    'click',
    refreshWorkOrder
  );

  root.querySelector('#woSearch').addEventListener(
    'input',
    () => { currentPage = 1; renderRows(); }
  );

  root.querySelector('#woFilter').addEventListener(
    'change',
    () => { currentPage = 1; renderRows(); }
  );

  root.querySelector('#woGroupFilter').addEventListener(
    'change',
    () => { currentPage = 1; renderRows(); }
  );

  root.addEventListener('change', event => {
    if (event.target.matches('[data-status]')) {
      applyStatusColor(event.target);
    }
  });

  root.addEventListener('click', async event => {
    const pageButton = event.target.closest('[data-wo-page]');
    if (pageButton) {
      const requestedPage = Number(pageButton.dataset.woPage);
      if (Number.isInteger(requestedPage) && requestedPage > 0) {
        currentPage = requestedPage;
        renderRows();
      }
      return;
    }

    const btn = event.target.closest('[data-save-wo]');
    if (!btn) return;

    const id = btn.dataset.saveWo;
    const tr = btn.closest('tr');

    const groupSelect = tr.querySelector('[data-group]');
    const statusSelect = tr.querySelector('[data-status]');
    const notesInput = tr.querySelector('[data-notes]');

    const assignedGroup = groupSelect.value;
    const status = statusSelect.value;
    const notes = notesInput.value.trim();

    if (!assignedGroup) {
      showMessage(
        'Silakan pilih PIC Group terlebih dahulu sebelum menyimpan.',
        true
      );

      groupSelect.focus();
      return;
    }

    if (!GROUPS.includes(assignedGroup)) {
      showMessage('Pilihan PIC Group tidak valid.', true);
      groupSelect.focus();
      return;
    }

    if (!STATUS.includes(status)) {
      showMessage('Status Work Order tidak valid.', true);
      statusSelect.focus();
      return;
    }

    btn.disabled = true;
    btn.textContent = 'Saving...';

    try {
      const { error } = await getClient()
        .from('work_orders')
        .update({
          assigned_group: assignedGroup,
          status: status,
          work_notes: notes
        })
        .eq('id', id);

      if (error) throw error;

      await refreshWorkOrder();

      showMessage(
        'PIC Group, status, dan catatan berhasil disimpan.'
      );

    } catch (err) {
      showMessage(
        `Gagal menyimpan: ${err.message}`,
        true
      );

      btn.disabled = false;
      btn.textContent = 'Simpan';
    }
  });
}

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

  if (!el) return;

  el.innerHTML = message
    ? `
      <div class="${error ? 'wo-error' : 'wo-success'}">
        ${esc(message)}
      </div>
    `
    : '';
}

function renderDistribution() {
  const groups = GROUP_INFO.filter(g => g.name !== 'ALL');
  const counts = groups.map(group => ({
    ...group,
    count: records.filter(r => r.assigned_group === group.name).length
  }));
  const total = counts.reduce((sum, group) => sum + group.count, 0);

  // Largest remainder: persentase Group A+B+C selalu tepat 100% bila ada WO ber-PIC.
  const percentages = counts.map(group => {
    const exact = total ? (group.count / total) * 100 : 0;
    return { value: Math.floor(exact), remainder: exact - Math.floor(exact) };
  });

  if (total > 0) {
    let remaining = 100 - percentages.reduce((sum, item) => sum + item.value, 0);
    const order = percentages.map((item, index) => ({ index, remainder: item.remainder }))
      .sort((a, b) => b.remainder - a.remainder);
    for (let i = 0; i < remaining; i++) percentages[order[i].index].value += 1;
  }

  counts.forEach((group, index) => {
    const code = group.name.slice(-1);
    const pct = total ? percentages[index].value : 0;
    const pctEl = document.getElementById(`woGroupPct${code}`);
    const barEl = document.getElementById(`woGroupBar${code}`);
    const countEl = document.getElementById(`woGroupCount${code}`);
    if (pctEl) pctEl.textContent = `${pct}%`;
    if (barEl) barEl.style.width = `${total ? (group.count / total) * 100 : 0}%`;
    if (countEl) countEl.textContent = `${group.count} WO`;
  });
}

function renderRows() {
  const body = document.getElementById('woRows');
  const pagination = document.getElementById('woPagination');
  if (!body) return;

  const term = (
    document.getElementById('woSearch')?.value || ''
  ).toLowerCase();

  const statusFilter =
    document.getElementById('woFilter')?.value || '__ALL__';

  const groupFilter =
    document.getElementById('woGroupFilter')?.value || 'ALL';

  const rows = records.filter(r => {
    const matchStatus =
      statusFilter === '__ALL__' || r.status === statusFilter;
    const matchGroup =
      groupFilter === 'ALL' || r.assigned_group === groupFilter;
    const matchSearch = [
      r.requester_wo_number,
      r.requester_name,
      r.requester_department,
      r.requester_phone,
      r.location,
      r.issue_category,
      r.issue_detail,
      r.assigned_group
    ].some(value => String(value || '').toLowerCase().includes(term));

    return matchStatus && matchGroup && matchSearch;
  });

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  currentPage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = (currentPage - 1) * PAGE_SIZE;
  const pageRows = rows.slice(startIndex, startIndex + PAGE_SIZE);

  if (!rows.length) {
    body.innerHTML = `
      <tr>
        <td colspan="9" class="wo-empty">Tidak ada Work Order yang sesuai.</td>
      </tr>
    `;
  } else {
    body.innerHTML = pageRows.map(r => `
      <tr>
        <td><b>${esc(r.requester_wo_number)}</b></td>
        <td>
          ${esc(r.requester_name)}<br>
          <span class="wo-muted">${esc(r.requester_department)}</span><br>
          <span style="font-size:11px;display:inline-block;margin-top:5px;">
            ☎ ${r.requester_phone
              ? `<a href="https://wa.me/${esc(r.requester_phone.replace(/\D/g, '').replace(/^0/, '62'))}" target="_blank" rel="noopener" style="color:#16a34a;text-decoration:none;font-weight:600;">${esc(r.requester_phone)}</a>`
              : '<span class="wo-muted">Nomor tidak tersedia</span>'}
          </span>
        </td>
        <td>
          ${esc(r.location)}<br>
          <span class="wo-pill">${esc(r.issue_category)}</span>
        </td>
        <td class="wo-detail">
          ${esc(r.issue_detail)}
          ${r.additional_notes ? `<br><span class="wo-muted">${esc(r.additional_notes)}</span>` : ''}
        </td>
        <td>${r.created_at ? new Date(r.created_at).toLocaleDateString('id-ID') : '—'}</td>
        <td>
          <select class="wo-group-select" data-group required>
            <option value="" ${!r.assigned_group ? 'selected' : ''} disabled>Pilih PIC</option>
            ${GROUPS.map(g => `<option value="${esc(g)}" ${r.assigned_group === g ? 'selected' : ''}>${esc(g)}</option>`).join('')}
          </select>
        </td>
        <td>
          <select class="wo-status-select" data-status>
            ${STATUS.map(status => `<option value="${esc(status)}" ${r.status === status ? 'selected' : ''}>${esc(status)}</option>`).join('')}
          </select>
        </td>
        <td><textarea class="wo-notes" data-notes placeholder="Catatan pengerjaan...">${esc(r.work_notes || '')}</textarea></td>
        <td><button class="wo-btn" data-save-wo="${esc(r.id)}">Simpan</button></td>
      </tr>
    `).join('');
  }

  body.querySelectorAll('[data-status]').forEach(applyStatusColor);

  if (pagination) {
    if (!rows.length) {
      pagination.innerHTML = '';
    } else {
      const from = startIndex + 1;
      const to = Math.min(startIndex + PAGE_SIZE, rows.length);
      const pageButtons = Array.from({ length: totalPages }, (_, index) => {
        const page = index + 1;
        return `<button type="button" class="wo-page-btn ${page === currentPage ? 'active' : ''}" data-wo-page="${page}" ${page === currentPage ? 'aria-current="page"' : ''}>${page}</button>`;
      }).join('');
      pagination.innerHTML = `
        <span class="wo-pagination-info">Menampilkan ${from}–${to} dari ${rows.length} WO</span>
        <div class="wo-pagination-pages">
          <button type="button" class="wo-page-btn" data-wo-page="${currentPage - 1}" ${currentPage === 1 ? 'disabled' : ''}>‹</button>
          ${pageButtons}
          <button type="button" class="wo-page-btn" data-wo-page="${currentPage + 1}" ${currentPage === totalPages ? 'disabled' : ''}>›</button>
        </div>
      `;
    }
  }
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
        <td colspan="9" class="wo-empty">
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

    document.getElementById('woTotal').textContent =
      records.length;

    document.getElementById('woOpen').textContent =
      records.filter(r => r.status === 'OPEN').length;

    document.getElementById('woClosed').textContent =
      records.filter(r => r.status === 'CLOSED').length;

    document.getElementById('woWaiting').textContent =
      records.filter(r => r.status === 'WAITING MATERIAL').length;

    document.getElementById('woOut').textContent =
      records.filter(r => r.status === 'OUT OF SCOPE').length;

    renderDistribution();
    renderRows();

  } catch (error) {
    records = [];

    renderDistribution();
    renderRows();

    showMessage(
      `Tidak dapat memuat Work Order: ${error.message}. Periksa koneksi Supabase, kolom database, dan RLS.`,
      true
    );
  }
}
