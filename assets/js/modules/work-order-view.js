import { getClient } from '../services/supabase-client.js';

const STATUS = ['OPEN', 'CLOSED', 'WAITING MATERIAL', 'OUT OF SCOPE'];
const GROUPS = ['ALL', 'Group A', 'Group B', 'Group C'];
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[ch]));

let records = [];

function statusClass(status) {
  return ({
    'OPEN': 'status-open',
    'CLOSED': 'status-closed',
    'WAITING MATERIAL': 'status-waiting',
    'OUT OF SCOPE': 'status-oos'
  })[status] || 'status-unknown';
}

function renderRows() {
  const body = document.getElementById('viewerRows');
  if (!body) return;

  const term = (document.getElementById('viewerSearch')?.value || '').trim().toLowerCase();
  const statusFilter = document.getElementById('viewerStatus')?.value || 'ALL';
  const groupFilter = document.getElementById('viewerGroup')?.value || 'ALL';

  const rows = records.filter(row => {
    const matchesStatus = statusFilter === 'ALL' || row.status === statusFilter;
    const matchesGroup = groupFilter === 'ALL' || row.assigned_group === groupFilter;
    const searchable = [
      row.requester_wo_number,
      row.requester_name,
      row.requester_department,
      row.location,
      row.issue_category,
      row.issue_detail,
      row.additional_notes,
      row.assigned_group,
      row.work_notes
    ].join(' ').toLowerCase();
    return matchesStatus && matchesGroup && searchable.includes(term);
  });

  if (!rows.length) {
    body.innerHTML = '<tr><td colspan="8" class="empty">Tidak ada Work Order yang sesuai.</td></tr>';
    return;
  }

  body.innerHTML = rows.map(row => `
    <tr>
      <td><strong>${esc(row.requester_wo_number || '—')}</strong></td>
      <td>${esc(row.requester_name || '—')}<br><span class="muted">${esc(row.requester_department || '—')}</span></td>
      <td>${esc(row.location || '—')}<br><span class="category">${esc(row.issue_category || '—')}</span></td>
      <td class="description">${esc(row.issue_detail || '—')}${row.additional_notes ? `<br><span class="muted">${esc(row.additional_notes)}</span>` : ''}</td>
      <td>${row.created_at ? new Date(row.created_at).toLocaleDateString('id-ID') : '—'}</td>
      <td>${row.assigned_group ? `<span class="group-label">${esc(row.assigned_group)}</span>` : '<span class="muted">Belum dipilih</span>'}</td>
      <td><span class="status-badge ${statusClass(row.status)}">${esc(row.status || '—')}</span></td>
      <td class="notes">${row.work_notes ? esc(row.work_notes).replace(/\n/g, '<br>') : '<span class="muted">Belum ada catatan</span>'}</td>
    </tr>
  `).join('');
}

async function loadWorkOrders() {
  const body = document.getElementById('viewerRows');
  const message = document.getElementById('viewerMessage');
  const refresh = document.getElementById('viewerRefresh');
  if (body) body.innerHTML = '<tr><td colspan="8" class="empty">Memuat data Work Order...</td></tr>';
  if (message) { message.textContent = ''; message.hidden = true; }
  if (refresh) refresh.disabled = true;

  try {
    const db = getClient();
    const allRows = [];
    const pageSize = 1000;
    for (let from = 0; ; from += pageSize) {
      const { data, error } = await db
        .from('work_orders')
        .select('id,requester_wo_number,requester_name,requester_department,location,issue_category,issue_detail,additional_notes,assigned_group,status,work_notes,created_at')
        .order('created_at', { ascending: false })
        .range(from, from + pageSize - 1);
      if (error) throw error;
      allRows.push(...(data || []));
      if (!data || data.length < pageSize) break;
    }
    records = allRows;
    renderRows();
    const count = document.getElementById('viewerCount');
    if (count) count.textContent = `${records.length} Work Order`;
    const updated = document.getElementById('viewerUpdated');
    if (updated) updated.textContent = `Terakhir diperbarui ${new Date().toLocaleString('id-ID')}`;
  } catch (error) {
    records = [];
    renderRows();
    if (message) { message.textContent = `Gagal memuat data Work Order: ${error.message}`; message.hidden = false; }
    if (body) body.innerHTML = '<tr><td colspan="8" class="empty">Data belum dapat ditampilkan. Periksa koneksi Supabase atau izin baca tabel.</td></tr>';
  } finally {
    if (refresh) refresh.disabled = false;
  }
}

function init() {
  document.getElementById('viewerSearch')?.addEventListener('input', renderRows);
  document.getElementById('viewerStatus')?.addEventListener('change', renderRows);
  document.getElementById('viewerGroup')?.addEventListener('change', renderRows);
  document.getElementById('viewerRefresh')?.addEventListener('click', loadWorkOrders);
  loadWorkOrders();
}

document.addEventListener('DOMContentLoaded', init);
