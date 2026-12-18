import { getClient } from '../services/supabase-client.js';

const TABLE = 'work_orders';
const STATUS_OPTIONS = [
  { value: 'OPEN', label: 'OPEN' },
  { value: 'CLOSED', label: 'CLOSED' },
  { value: 'WAITING MATERIAL', label: 'WAITING MATERIAL' },
  { value: 'OUT OF SCOPE', label: 'OUT OF SCOPE' }
];

let workOrders = [];
let searchText = '';
let statusFilter = 'ALL';
let savingIds = new Set();

const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));

function normalizeStatus(value) {
  const status = String(value || 'OPEN').trim().toUpperCase().replace(/[_-]+/g, ' ');
  if (status === 'WAITING MATERIAL' || status === 'WAITING FOR MATERIAL') return 'WAITING MATERIAL';
  if (status === 'OUT OF SCOPE') return 'OUT OF SCOPE';
  if (status === 'CLOSED' || status === 'CLOSE' || status === 'DONE') return 'CLOSED';
  return 'OPEN';
}

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return esc(value);
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: false
  }).format(date);
}

function renderStyles() {
  return `
    <style>
      .wo-page{display:grid;gap:16px}
      .wo-hero{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:19px 21px;background:linear-gradient(120deg,#111827,#1e3a5f);border-radius:15px;color:#fff}
      .wo-hero h2{margin:0;font-size:16px;letter-spacing:.02em}.wo-hero p{margin:6px 0 0;color:#cbd5e1;font-size:10px;line-height:1.6}
      .wo-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
      .wo-btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;padding:10px 13px;border:1px solid #dbe3ef;border-radius:9px;background:#fff;color:#334155;font-size:10px;font-weight:800;text-decoration:none;cursor:pointer;white-space:nowrap}
      .wo-btn.primary{background:#2563eb;border-color:#2563eb;color:#fff}.wo-btn:disabled{opacity:.55;cursor:wait}
      .wo-stats{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:11px}
      .wo-stat{padding:15px 16px;border:1px solid #e7ecf3;border-radius:13px;background:#fff;min-width:0;box-shadow:0 3px 12px #0f172a05}
      .wo-stat-label{display:flex;align-items:center;gap:7px;color:#64748b;font-size:9px;font-weight:800;letter-spacing:.04em;text-transform:uppercase}
      .wo-stat-dot{width:8px;height:8px;border-radius:50%;background:#94a3b8;flex:0 0 auto}.wo-stat strong{display:block;margin-top:9px;color:#172033;font-size:27px;line-height:1.1;font-weight:800}
      .wo-stat.total .wo-stat-dot{background:#64748b}.wo-stat.open .wo-stat-dot{background:#16a34a}.wo-stat.closed .wo-stat-dot{background:#06b6d4}.wo-stat.waiting .wo-stat-dot{background:#eab308}.wo-stat.scope .wo-stat-dot{background:#f97316}
      .wo-panel{background:#fff;border:1px solid #e7ecf3;border-radius:14px;overflow:hidden}
      .wo-panel-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:16px 18px;border-bottom:1px solid #edf0f5}
      .wo-panel-head h3{margin:0;color:#253149;font-size:12px}.wo-panel-head p{margin:5px 0 0;color:#94a3b8;font-size:9px}
      .wo-tools{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:12px 16px;border-bottom:1px solid #edf0f5;background:#fbfcfe}
      .wo-tools input,.wo-tools select{height:35px;min-width:160px;padding:0 10px;border:1px solid #dfe5ee;border-radius:8px;background:#fff;color:#334155;font:500 10px Inter,Arial,sans-serif;outline:none}
      .wo-tools input{flex:1;min-width:190px}.wo-tools input:focus,.wo-tools select:focus{border-color:#93b4ed;box-shadow:0 0 0 3px #2563eb12}
      .wo-table-wrap{width:100%;overflow:auto}
      .wo-table{width:100%;min-width:1000px;border-collapse:separate;border-spacing:0;font-size:10px}
      .wo-table th{position:sticky;top:0;z-index:1;padding:12px 11px;background:#f5f7fb;color:#64748b;text-align:left;font-size:9px;font-weight:800;white-space:nowrap;border-bottom:1px solid #e7ecf3}
      .wo-table td{padding:12px 11px;border-bottom:1px solid #edf0f5;color:#475569;vertical-align:top;line-height:1.55}
      .wo-table tbody tr:hover{background:#fafcff}.wo-table tbody tr:last-child td{border-bottom:0}
      .wo-requester b{display:block;color:#253149;font-size:10px}.wo-requester small,.wo-muted{display:block;margin-top:4px;color:#94a3b8;font-size:9px}
      .wo-issue b{display:block;color:#334155;font-size:10px}.wo-issue span{display:block;margin-top:4px;max-width:420px;white-space:normal;overflow-wrap:anywhere;color:#64748b}
      .wo-status-select{min-width:145px;height:34px;padding:0 9px;border:1px solid #dce4ee;border-radius:8px;background:#fff;font:800 9px Inter,Arial,sans-serif;cursor:pointer;outline:none}
      .wo-status-select.status-open{color:#15803d;background:#f0fdf4;border-color:#bbf7d0}.wo-status-select.status-closed{color:#0e7490;background:#ecfeff;border-color:#a5f3fc}.wo-status-select.status-waiting-material{color:#a16207;background:#fefce8;border-color:#fde68a}.wo-status-select.status-out-of-scope{color:#c2410c;background:#fff7ed;border-color:#fed7aa}
      .wo-empty{padding:35px 18px!important;text-align:center!important;color:#94a3b8!important}
      .wo-feedback{padding:10px 14px;font-size:10px;color:#64748b;background:#f8fafc;border-top:1px solid #edf0f5}
      .wo-error{padding:16px;border:1px solid #fecaca;border-radius:11px;background:#fff7f7;color:#b91c1c;font-size:11px;line-height:1.6}
      .wo-action-btn{padding:7px 9px;border:1px solid #dbe3ef;border-radius:7px;background:#fff;color:#334155;font-size:9px;font-weight:800;cursor:pointer;white-space:nowrap}.wo-action-btn:hover{border-color:#93b4ed;color:#1d4ed8}
      .wo-modal{position:fixed;inset:0;z-index:9999;display:none;align-items:center;justify-content:center;padding:18px;background:#0f172a80}.wo-modal.open{display:flex}.wo-modal-card{width:min(520px,100%);padding:20px;border-radius:14px;background:#fff;box-shadow:0 20px 60px #0003}.wo-modal-card h3{margin:0 0 5px;color:#1e293b;font-size:15px}.wo-modal-card p{margin:0 0 14px;color:#64748b;font-size:10px}.wo-modal-card label{display:block;margin:12px 0 6px;color:#475569;font-size:10px;font-weight:800}.wo-modal-card select,.wo-modal-card textarea,.wo-modal-card input{width:100%;padding:10px;border:1px solid #dbe3ef;border-radius:8px;font:500 11px Inter,Arial,sans-serif}.wo-modal-card textarea{min-height:100px;resize:vertical}.wo-modal-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:16px}
      @media(max-width:1050px){.wo-stats{grid-template-columns:repeat(3,minmax(0,1fr))}}
      @media(max-width:650px){.wo-hero{align-items:flex-start;flex-direction:column}.wo-actions{width:100%}.wo-actions .wo-btn{flex:1}.wo-stats{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.wo-stat{padding:12px}.wo-stat strong{font-size:23px}.wo-panel-head{align-items:flex-start;flex-direction:column}.wo-tools{align-items:stretch;flex-direction:column}.wo-tools input,.wo-tools select{width:100%;min-width:0}}
    </style>`;
}

function renderShell() {
  const root = document.getElementById('pageView');
  root.innerHTML = `${renderStyles()}
    <div class="wo-page">
      <section class="wo-hero">
        <div><h2>UTILITY JINNY · LOG PENGABULAN</h2><p>Monitoring permintaan pekerjaan dan pembaruan status oleh tim Utility.</p></div>
        <div class="wo-actions">
          <a class="wo-btn" href="request-wo.html" target="_blank" rel="noopener">＋ Request Work Order</a>
          <button class="wo-btn primary" id="woRefresh" type="button">↻ Refresh Data</button>
        </div>
      </section>
      <section class="wo-stats" id="woStats">
        ${['TOTAL ISSUE','OPEN','CLOSED','WAITING MATERIAL','OUT OF SCOPE'].map((label,i)=>`<article class="wo-stat ${['total','open','closed','waiting','scope'][i]}"><div class="wo-stat-label"><i class="wo-stat-dot"></i>${label}</div><strong>—</strong></article>`).join('')}
      </section>
      <section class="wo-panel">
        <div class="wo-panel-head"><div><h3>WORK ORDER LIST</h3><p>Ubah status pekerjaan melalui kolom Status. Perubahan akan langsung disimpan ke database.</p></div></div>
        <div class="wo-tools">
          <input id="woSearch" type="search" placeholder="Cari nama, MO number, lokasi, atau detail pekerjaan…" aria-label="Cari Work Order">
          <select id="woStatusFilter" aria-label="Filter status">
            <option value="ALL">Semua Status</option>
            ${STATUS_OPTIONS.map(s=>`<option value="${esc(s.value)}">${esc(s.label)}</option>`).join('')}
          </select>
        </div>
        <div class="wo-table-wrap"><table class="wo-table">
          <thead><tr><th>TIMESTAMP</th><th>STATUS</th><th>NAME</th><th>NO. WA</th><th>ISSUE + DETAIL LOKASI</th><th>LOKASI</th><th>CATATAN REQUESTER</th><th>PENGERJAAN</th></tr></thead>
          <tbody id="woRows"><tr><td colspan="8" class="wo-empty">Memuat Work Order…</td></tr></tbody>
        </table></div>
        <div class="wo-feedback" id="woFeedback">Memuat data Work Order dari Supabase…</div>
      </section>
      <div class="wo-modal" id="woEditModal" role="dialog" aria-modal="true" aria-labelledby="woModalTitle">
        <div class="wo-modal-card"><h3 id="woModalTitle">Update Pengerjaan</h3><p id="woModalSubtitle">Perbarui status dan catatan pekerjaan.</p>
          <form id="woEditForm"><input type="hidden" id="woEditId"><label for="woEditStatus">Status pekerjaan</label><select id="woEditStatus">${STATUS_OPTIONS.map(s=>`<option value="${esc(s.value)}">${esc(s.label)}</option>`).join('')}</select>
          <label for="woEditNotes">Catatan pengerjaan Team Utility</label><textarea id="woEditNotes" maxlength="4000" placeholder="Contoh: pengecekan dilakukan, kabel sudah dirapikan, menunggu material, dll."></textarea>
          <div class="wo-modal-actions"><button class="wo-btn" type="button" id="woCancelEdit">Batal</button><button class="wo-btn primary" type="submit" id="woSaveEdit">Simpan Update</button></div></form></div></div>
    </div>`;

  document.getElementById('woRefresh').addEventListener('click', () => refreshWorkOrders());
  document.getElementById('woSearch').addEventListener('input', event => {
    searchText = event.target.value.trim().toLowerCase();
    drawTable();
  });
  document.getElementById('woStatusFilter').addEventListener('change', event => {
    statusFilter = event.target.value;
    drawTable();
  });
  document.getElementById('woRows').addEventListener('change', handleStatusChange);
  document.getElementById('woRows').addEventListener('click', handleRowAction);
  document.getElementById('woCancelEdit').addEventListener('click', closeEditModal);
  document.getElementById('woEditModal').addEventListener('click', event => { if (event.target.id === 'woEditModal') closeEditModal(); });
  document.getElementById('woEditForm').addEventListener('submit', saveWorkUpdate);
}

function drawStats() {
  const counts = {
    total: workOrders.length,
    open: 0,
    closed: 0,
    waiting: 0,
    scope: 0
  };
  workOrders.forEach(row => {
    const status = normalizeStatus(row.status);
    if (status === 'OPEN') counts.open++;
    else if (status === 'CLOSED') counts.closed++;
    else if (status === 'WAITING MATERIAL') counts.waiting++;
    else if (status === 'OUT OF SCOPE') counts.scope++;
  });
  const values = [counts.total, counts.open, counts.closed, counts.waiting, counts.scope];
  document.getElementById('woStats').innerHTML = ['TOTAL ISSUE','OPEN','CLOSED','WAITING MATERIAL','OUT OF SCOPE'].map((label,i)=>
    `<article class="wo-stat ${['total','open','closed','waiting','scope'][i]}"><div class="wo-stat-label"><i class="wo-stat-dot"></i>${label}</div><strong>${values[i].toLocaleString('id-ID')}</strong></article>`
  ).join('');
}

function getFilteredRows() {
  return workOrders.filter(row => {
    const status = normalizeStatus(row.status);
    if (statusFilter !== 'ALL' && status !== statusFilter) return false;
    if (!searchText) return true;
    const haystack = [
      row.requester_wo_number, row.requester_name, row.requester_department,
      row.requester_phone, row.issue_category, row.issue_detail,
      row.location, row.additional_notes
    ].join(' ').toLowerCase();
    return haystack.includes(searchText);
  });
}

function statusClass(status) {
  return 'status-' + status.toLowerCase().replace(/\s+/g, '-');
}

function drawTable() {
  const tbody = document.getElementById('woRows');
  if (!tbody) return;
  const list = getFilteredRows();
  if (!list.length) {
    tbody.innerHTML = `<tr><td colspan="8" class="wo-empty">${workOrders.length ? 'Tidak ada Work Order yang sesuai dengan pencarian/filter.' : 'Belum ada Work Order yang masuk.'}</td></tr>`;
    document.getElementById('woFeedback').textContent = `Menampilkan 0 dari ${workOrders.length} Work Order.`;
    return;
  }

  tbody.innerHTML = list.map(row => {
    const status = normalizeStatus(row.status);
    const name = row.requester_name || '—';
    const mo = row.requester_wo_number || '';
    const category = row.issue_category || 'Work Order';
    const detail = row.issue_detail || '—';
    return `<tr>
      <td>${formatDate(row.created_at || row.inserted_at || row.timestamp || row.waktu_submit)}</td>
      <td><select class="wo-status-select ${statusClass(status)}" data-id="${esc(row.id)}" data-original="${esc(status)}" aria-label="Ubah status ${esc(mo || name)}" ${savingIds.has(String(row.id)) ? 'disabled' : ''}>
        ${STATUS_OPTIONS.map(option=>`<option value="${esc(option.value)}" ${status===option.value?'selected':''}>${esc(option.label)}</option>`).join('')}
      </select></td>
      <td class="wo-requester"><b>${esc(name)}</b>${mo ? `<small>MO: ${esc(mo)}</small>` : ''}<small>${esc(row.requester_department || '')}</small></td>
      <td>${row.requester_phone ? `<a href="https://wa.me/${esc(String(row.requester_phone).replace(/\D/g,''))}" target="_blank" rel="noopener">${esc(row.requester_phone)}</a>` : '—'}</td>
      <td class="wo-issue"><b>${esc(category)}</b><span>${esc(detail)}</span></td>
      <td>${esc(row.location || '—')}</td>
      <td>${esc(row.additional_notes || '—')}</td>
      <td><div>${esc(row.work_notes || 'Belum ada update')}</div><button type="button" class="wo-action-btn" data-action="edit" data-id="${esc(row.id)}">Update Pengerjaan</button></td>
    </tr>`;
  }).join('');
  document.getElementById('woFeedback').textContent = `Menampilkan ${list.length.toLocaleString('id-ID')} dari ${workOrders.length.toLocaleString('id-ID')} Work Order. Status dapat diperbarui langsung melalui dropdown.`;
}

async function handleStatusChange(event) {
  const select = event.target.closest('.wo-status-select');
  if (!select) return;
  const id = select.dataset.id;
  const newStatus = normalizeStatus(select.value);
  const oldStatus = select.dataset.original;
  if (!id || newStatus === oldStatus) return;

  select.disabled = true;
  document.getElementById('woFeedback').textContent = 'Menyimpan perubahan status…';
  try {
    const db = getClient();
    const { error } = await db.from(TABLE).update({ status: newStatus }).eq('id', id);
    if (error) throw error;
    const row = workOrders.find(item => String(item.id) === String(id));
    if (row) row.status = newStatus;
    drawStats();
    drawTable();
    document.getElementById('woFeedback').textContent = `Status berhasil diperbarui menjadi ${newStatus}.`;
  } catch (error) {
    select.value = oldStatus;
    select.className = `wo-status-select ${statusClass(oldStatus)}`;
    select.disabled = false;
    document.getElementById('woFeedback').textContent = `Gagal menyimpan status: ${error.message || error}`;
    console.error('Work Order status update error:', error);
  }
}

function handleRowAction(event) {
  const button = event.target.closest('[data-action="edit"]');
  if (!button) return;
  const row = workOrders.find(item => String(item.id) === String(button.dataset.id));
  if (!row) return;
  document.getElementById('woEditId').value = row.id;
  document.getElementById('woEditStatus').value = normalizeStatus(row.status);
  document.getElementById('woEditNotes').value = row.work_notes || '';
  document.getElementById('woModalSubtitle').textContent = `${row.requester_wo_number || 'Work Order'} · ${row.requester_name || 'Requester'}`;
  document.getElementById('woEditModal').classList.add('open');
}

function closeEditModal() {
  document.getElementById('woEditModal')?.classList.remove('open');
}

async function saveWorkUpdate(event) {
  event.preventDefault();
  const id = document.getElementById('woEditId').value;
  const status = normalizeStatus(document.getElementById('woEditStatus').value);
  const work_notes = document.getElementById('woEditNotes').value.trim() || null;
  const saveButton = document.getElementById('woSaveEdit');
  saveButton.disabled = true;
  saveButton.textContent = 'Menyimpan…';
  try {
    const db = getClient();
    const { error } = await db.from(TABLE).update({ status, work_notes }).eq('id', id);
    if (error) throw error;
    const row = workOrders.find(item => String(item.id) === String(id));
    if (row) { row.status = status; row.work_notes = work_notes; }
    closeEditModal();
    drawStats();
    drawTable();
    document.getElementById('woFeedback').textContent = 'Update pengerjaan berhasil disimpan.';
  } catch (error) {
    document.getElementById('woFeedback').textContent = `Gagal menyimpan update: ${error.message || error}`;
    console.error('Work Order work update error:', error);
  } finally {
    saveButton.disabled = false;
    saveButton.textContent = 'Simpan Update';
  }
}

export async function refreshWorkOrders() {
  try {
    if (!document.getElementById('woRows')) renderShell();
    const db = getClient();
    const { data, error } = await db.from(TABLE).select('*').order('created_at', { ascending: false });
    if (error) throw error;
    workOrders = data || [];
    drawStats();
    drawTable();
  } catch (error) {
    const tbody = document.getElementById('woRows');
    if (tbody) tbody.innerHTML = `<tr><td colspan="8" class="wo-empty">Gagal memuat Work Order: ${esc(error.message || error)}</td></tr>`;
    const feedback = document.getElementById('woFeedback');
    if (feedback) feedback.textContent = 'Periksa koneksi Supabase, struktur tabel work_orders, dan kebijakan akses (RLS).';
    console.error('Work Order load error:', error);
  }
}
