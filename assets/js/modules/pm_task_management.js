import { refreshPmSchedule } from './pm_schedule.js';
import { refreshPmExecution } from './pm_execution.js';
import { getClient } from '../services/supabase-client.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = (value, type) => {
  const n = Number(value || 0).toLocaleString('id-ID');
  return type === 'RUNNING_HOUR' ? `${n} RH` : type === 'DAY' ? `${n} hari` : type === 'WEEK' ? `${n} minggu` : type === 'MONTH' ? `${n} bulan` : type === 'YEAR' ? `${n} tahun` : 'Condition Based';
};

export async function refreshPmTaskManagement() {
  const root = document.getElementById('pageView');
  if (!root) return;
  const db = getClient();

  root.innerHTML = `
    <section class="pm-workspace pm-workspace-v2">
      <header class="pm-workspace-head">
        <div>
          <span class="pm-workspace-kicker">KOBE UTILITY / MAINTENANCE WORKSPACE</span>
          <h2>Preventive Maintenance</h2>
          <p>Pengelolaan standar pekerjaan dan equipment Preventive Maintenance seluruh area Utility.</p>
        </div>
        <div class="pm-workspace-head-mark"><span class="pm-mark-icon">✣</span><span><b>PM WORKSPACE</b><small>Utility Maintenance</small></span></div>
      </header>

      <nav class="pm-module-tabs" aria-label="Navigasi Preventive Maintenance">
        <button type="button" class="pm-module-tab" id="pmOpenSchedule">PM Schedule</button>
        <button type="button" class="pm-module-tab" id="pmOpenExecution">PM Execution</button>
        <button type="button" class="pm-module-tab" disabled title="Akan dikembangkan pada tahap berikutnya">Punctuality <small>Coming soon</small></button>
        <button type="button" class="pm-module-tab active" aria-current="page">Task Management</button>
      </nav>

      <main class="pm-workspace-content">
        <div id="pmWorkspaceContent"><div class="pm-loading">Memuat data Preventive Maintenance…</div></div>
      </main>
      <div id="pmWorkspaceModal" class="pm-task-modal" aria-hidden="true"></div>
      <div id="pmToast" class="pm-toast" role="status" aria-live="polite"></div>
    </section>`;

  root.querySelector('#pmOpenSchedule').addEventListener('click', refreshPmSchedule);
  root.querySelector('#pmOpenExecution').addEventListener('click', refreshPmExecution);

  const state = { units: [], equipment: [], tasks: [], assignments: [], page: 1, pageSize: 10 };
  const content = root.querySelector('#pmWorkspaceContent');
  const modal = root.querySelector('#pmWorkspaceModal');
  const toastEl = root.querySelector('#pmToast');
  const toast = (message, error = false) => {
    toastEl.textContent = message;
    toastEl.classList.toggle('error', error);
    toastEl.classList.add('show');
    clearTimeout(toastEl._timer);
    toastEl._timer = setTimeout(() => toastEl.classList.remove('show'), 3200);
  };
  const activeCount = rows => rows.filter(row => row.active !== false).length;
  const getUnit = id => state.units.find(unit => String(unit.id) === String(id));
  const getEquipment = id => state.equipment.find(item => String(item.id) === String(id));
  const taskAssignments = taskId => state.assignments.filter(row => row.task_id === taskId && row.active !== false && row.pm_equipment_id);
  const assignedEquipment = taskId => taskAssignments(taskId).map(row => getEquipment(row.pm_equipment_id)).filter(Boolean);

  async function loadAll() {
    content.innerHTML = '<div class="pm-loading">Memuat data…</div>';
    const [units, equipment, tasks, assignments] = await Promise.all([
      db.from('pm_units').select('*').order('sort_order').order('unit_name'),
      db.from('pm_equipment').select('*').order('equipment_name'),
      db.from('pm_task_master').select('*').order('task_title'),
      db.from('pm_task_assignments').select('id,task_id,equipment_id,pm_equipment_id,active')
    ]);
    const error = units.error || equipment.error || tasks.error || assignments.error;
    if (error) {
      content.innerHTML = `<div class="pm-error-card"><b>Data PM belum dapat dimuat</b><p>${esc(error.message)}</p><small>Periksa migration pm_units, pm_equipment, kolom pm_equipment_id, dan izin akses Supabase.</small></div>`;
      return;
    }
    state.units = units.data || [];
    state.equipment = equipment.data || [];
    state.tasks = tasks.data || [];
    state.assignments = assignments.data || [];
    render();
  }

  function render() {
    const activeAssignments = state.assignments.filter(row => row.active !== false && row.pm_equipment_id).length;
    content.innerHTML = `
      <div class="pm-kpi-grid pm-kpi-grid-v2">
        <article><span>Master Unit Aktif</span><b>${activeCount(state.units)}</b><small>${state.units.length} kategori terdaftar</small></article>
        <article><span>Equipment Aktif</span><b>${activeCount(state.equipment)}</b><small>${state.equipment.length} equipment terdaftar</small></article>
        <article><span>Master Task Aktif</span><b>${activeCount(state.tasks)}</b><small>${state.tasks.length} task tersimpan</small></article>
        <article><span>Task Assignment</span><b>${activeAssignments}</b><small>Relasi task dan equipment</small></article>
      </div>
      <section class="pm-content-panel pm-task-main-panel">
        <div class="pm-content-toolbar">
          <div><span class="pm-section-eyebrow">PREVENTIVE MAINTENANCE / CONFIGURATION</span><h3>Task Management</h3><p>Kelola Unit, Equipment, Master Task, dan assignment melalui satu form terpadu.</p></div>
          <button class="pm-action-primary" id="pmAddTask">＋ Tambah Task</button>
        </div>
        <div class="pm-list-filters pm-list-filters-v2">
          <input id="pmTaskSearch" type="search" placeholder="Cari nama task, unit, atau equipment…" aria-label="Cari task">
          <select id="pmTaskUnit"><option value="">Semua Unit</option>${state.units.map(unit => `<option value="${esc(unit.id)}">${esc(unit.unit_name)}</option>`).join('')}</select>
          <select id="pmTaskSubEquipment"><option value="">Semua Sub-equipment</option></select>
          <select id="pmTaskCategory"><option value="">Semua kategori</option><option value="IR">IR · Inspection</option><option value="TBM">TBM · Time Based Maintenance</option><option value="CBM">CBM · Condition Based Maintenance</option></select>
          <select id="pmTaskStatus"><option value="true">Active</option><option value="false">Inactive</option><option value="all">Semua status</option></select>
        </div>
        <div class="pm-table-wrap"><table class="pm-data-table pm-task-table-v2">
          <thead><tr><th>MASTER TASK</th><th>UNIT</th><th>SUB-EQUIPMENT</th><th>KATEGORI</th><th>FREKUENSI</th><th>EQUIPMENT</th><th>STATUS</th><th class="pm-action-col">AKSI</th></tr></thead>
          <tbody id="pmTaskRows"></tbody>
        </table></div>
        <div class="pm-pagination" id="pmTaskPagination" aria-label="Navigasi halaman"></div>
        <div class="pm-table-foot"><span id="pmTaskCount"></span><span><i></i> Data tersimpan di Supabase</span></div>
      </section>`;

    const rows = content.querySelector('#pmTaskRows');
    const unitFilter = content.querySelector('#pmTaskUnit');
    const subEquipmentFilter = content.querySelector('#pmTaskSubEquipment');
    const pagination = content.querySelector('#pmTaskPagination');

    const updateSubEquipmentOptions = (preserve = true) => {
      const previous = preserve ? subEquipmentFilter.value : '';
      const selectedUnit = unitFilter.value;
      const values = [...new Set(state.tasks
        .filter(task => {
          if (!selectedUnit) return true;
          return assignedEquipment(task.id).some(item => String(item.unit_id) === String(selectedUnit));
        })
        .map(task => String(task.sub_equipment || '').trim())
        .filter(Boolean))].sort((a, b) => a.localeCompare(b, 'id'));
      subEquipmentFilter.innerHTML = '<option value="">Semua Sub-equipment</option>' +
        values.map(value => `<option value="${esc(value)}">${esc(value)}</option>`).join('');
      if (values.includes(previous)) subEquipmentFilter.value = previous;
    };

    const pageButtons = (totalPages) => {
      if (totalPages <= 1) return '';
      const current = state.page;
      const pages = new Set([1, totalPages, current - 1, current, current + 1]);
      for (let n = Math.max(1, current - 2); n <= Math.min(totalPages, current + 2); n++) pages.add(n);
      const ordered = [...pages].filter(n => n >= 1 && n <= totalPages).sort((a, b) => a - b);
      let html = `<button type="button" data-page="${Math.max(1, current - 1)}" ${current === 1 ? 'disabled' : ''} aria-label="Halaman sebelumnya">‹</button>`;
      let previous = 0;
      ordered.forEach(n => {
        if (previous && n - previous > 1) html += '<span class="pm-page-ellipsis">…</span>';
        html += `<button type="button" data-page="${n}" class="${n === current ? 'active' : ''}" ${n === current ? 'aria-current="page"' : ''}>${n}</button>`;
        previous = n;
      });
      html += `<button type="button" data-page="${Math.min(totalPages, current + 1)}" ${current === totalPages ? 'disabled' : ''} aria-label="Halaman berikutnya">›</button>`;
      return html;
    };

    const draw = () => {
      const query = content.querySelector('#pmTaskSearch').value.trim().toLowerCase();
      const unitId = unitFilter.value;
      const subEquipment = subEquipmentFilter.value;
      const category = content.querySelector('#pmTaskCategory').value;
      const status = content.querySelector('#pmTaskStatus').value;
      const filtered = state.tasks.filter(task => {
        const equipment = assignedEquipment(task.id);
        const unitIds = [...new Set(equipment.map(item => String(item.unit_id)))];
        const haystack = `${task.task_title} ${task.task_code} ${task.sub_equipment || ''} ${task.description || ''} ${equipment.map(item => item.equipment_name).join(' ')}`.toLowerCase();
        return (!query || haystack.includes(query)) && (!unitId || unitIds.includes(String(unitId))) && (!subEquipment || String(task.sub_equipment || '').trim() === subEquipment) && (!category || task.category === category) && (status === 'all' || String(task.active !== false) === status);
      });
      const totalPages = Math.max(1, Math.ceil(filtered.length / state.pageSize));
      state.page = Math.min(Math.max(1, state.page), totalPages);
      const start = (state.page - 1) * state.pageSize;
      const pageRows = filtered.slice(start, start + state.pageSize);
      rows.innerHTML = pageRows.length ? pageRows.map(task => {
        const equipment = assignedEquipment(task.id);
        const units = [...new Set(equipment.map(item => getUnit(item.unit_id)?.unit_name).filter(Boolean))];
        const pills = equipment.slice(0, 3).map(item => `<span title="${esc(item.equipment_name)}">${esc(item.equipment_name)}</span>`).join('');
        const more = equipment.length > 3 ? `<span class="pm-more-pill">+${equipment.length - 3} lainnya</span>` : '';
        return `<tr>
          <td><b>${esc(task.task_title)}</b><small>${esc(task.task_code || 'Master Task')}</small></td>
          <td>${units.map(esc).join(', ') || '—'}</td>
          <td>${esc(task.sub_equipment || '—')}</td>
          <td><span class="pm-category ${esc(task.category).toLowerCase()}">${esc(task.category)}</span></td>
          <td>${esc(fmt(task.frequency_value, task.frequency_type))}</td>
          <td><div class="pm-equipment-pills">${pills || '—'}${more}</div></td>
          <td><span class="pm-status ${task.active !== false ? 'on' : 'off'}">${task.active !== false ? 'Active' : 'Inactive'}</span></td>
          <td class="pm-action-col"><div class="pm-row-actions"><button class="pm-icon-action" data-edit-task="${esc(task.id)}" title="Edit task" aria-label="Edit ${esc(task.task_title)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg></button><button class="pm-icon-action danger" data-delete-task="${esc(task.id)}" title="Hapus task" aria-label="Hapus ${esc(task.task_title)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6"/></svg></button></div></td>
        </tr>`;
      }).join('') : '<tr><td colspan="8" class="pm-empty">Tidak ada Master Task sesuai filter.</td></tr>';
      content.querySelector('#pmTaskCount').textContent = filtered.length
        ? `Menampilkan ${start + 1}–${Math.min(start + state.pageSize, filtered.length)} dari ${filtered.length} Master Task (total ${state.tasks.length})`
        : `Menampilkan 0 dari ${state.tasks.length} Master Task`;
      pagination.innerHTML = pageButtons(totalPages);
      pagination.querySelectorAll('[data-page]').forEach(button => button.addEventListener('click', () => {
        if (button.disabled) return;
        state.page = Number(button.dataset.page);
        draw();
      }));
      rows.querySelectorAll('[data-edit-task]').forEach(button => button.addEventListener('click', () => openTask(state.tasks.find(task => String(task.id) === button.dataset.editTask))));
      rows.querySelectorAll('[data-delete-task]').forEach(button => button.addEventListener('click', () => deleteTask(button.dataset.deleteTask)));
    };
    ['pmTaskSearch', 'pmTaskUnit', 'pmTaskSubEquipment', 'pmTaskCategory', 'pmTaskStatus'].forEach(id => content.querySelector('#' + id).addEventListener(id === 'pmTaskSearch' ? 'input' : 'change', event => {
      if (id === 'pmTaskUnit') updateSubEquipmentOptions(false);
      state.page = 1;
      draw();
    }));
    updateSubEquipmentOptions(false);
    content.querySelector('#pmAddTask').addEventListener('click', () => openTask());
    draw();
  }

  function showModal(task, body) {
    modal.innerHTML = `<form class="pm-work-dialog pm-work-dialog-v2" id="pmWorkForm">
      <div class="pm-dialog-head"><div><span class="pm-section-eyebrow">PREVENTIVE MAINTENANCE / TASK CONFIGURATION</span><h3>${task ? 'Edit Task' : 'Tambah Task Baru'}</h3><p>Unit, equipment, dan standar pekerjaan diatur dalam satu form.</p></div><button type="button" class="pm-dialog-close" data-close-modal aria-label="Tutup">×</button></div>
      ${body}
      <div class="pm-dialog-foot"><span id="pmDialogMessage">Periksa kembali data sebelum disimpan.</span><button type="button" class="pm-action-secondary" data-close-modal>Batal</button><button type="submit" class="pm-action-primary" id="pmDialogSave">${task ? 'Simpan Perubahan' : 'Simpan Task'}</button></div>
    </form>`;
    modal.classList.add('show');
    modal.setAttribute('aria-hidden', 'false');
    modal.querySelectorAll('[data-close-modal]').forEach(button => button.addEventListener('click', closeModal));
    modal.addEventListener('click', event => { if (event.target === modal) closeModal(); }, { once: true });
  }
  function closeModal() { modal.classList.remove('show'); modal.setAttribute('aria-hidden', 'true'); modal.innerHTML = ''; }

  async function saveForm(form, save) {
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const button = form.querySelector('#pmDialogSave');
      const message = form.querySelector('#pmDialogMessage');
      button.disabled = true;
      button.textContent = 'Menyimpan…';
      message.classList.remove('error');
      try {
        await save(new FormData(form));
        closeModal();
        await loadAll();
        toast('Data berhasil disimpan.');
      } catch (error) {
        message.textContent = error?.message || String(error);
        message.classList.add('error');
        button.disabled = false;
        button.textContent = form.dataset.editing === 'true' ? 'Simpan Perubahan' : 'Simpan Task';
      }
    });
  }

  function equipmentMarkup(unitId, selectedIds) {
    const available = state.equipment.filter(item => String(item.unit_id) === String(unitId) && (item.active !== false || selectedIds.includes(String(item.id))));
    if (!available.length) return '<div class="pm-empty-inline">Belum ada equipment pada Unit ini. Tambahkan equipment baru di bawah.</div>';
    return available.map(item => `<label class="pm-check-option"><input type="checkbox" name="equipment_ids" value="${esc(item.id)}" ${selectedIds.includes(String(item.id)) ? 'checked' : ''}><span><b>${esc(item.equipment_name)}</b><small>${esc(item.building || 'Lokasi belum diisi')}</small></span></label>`).join('');
  }

  function openTask(task = null) {
    const assigned = task ? taskAssignments(task.id).map(row => String(row.pm_equipment_id)) : [];
    const firstEquipment = assigned.length ? getEquipment(assigned[0]) : null;
    const initialUnit = firstEquipment?.unit_id || state.units.find(unit => unit.unit_code === 'COMPRESSOR')?.id || state.units.find(unit => unit.active !== false)?.id || '';
    const unitOptions = state.units.filter(unit => unit.active !== false || String(unit.id) === String(initialUnit)).map(unit => `<option value="${esc(unit.id)}" ${String(unit.id) === String(initialUnit) ? 'selected' : ''}>${esc(unit.unit_name)}</option>`).join('');
    const type = task?.frequency_type || 'RUNNING_HOUR';
    showModal(task, `
      <div class="pm-form-section"><div class="pm-form-section-title"><span>01</span><div><b>Unit & Equipment</b><small>Pilih Unit dan tentukan equipment yang akan menggunakan task ini.</small></div></div>
        <div class="pm-form-grid">
          <label>Unit<select name="unit_id" id="pmTaskUnitSelect" required><option value="">Pilih Unit</option>${unitOptions}<option value="__new__">＋ Tambah Unit Baru</option></select></label>
          <label id="pmNewUnitNameWrap" hidden>Nama Unit Baru<input name="new_unit_name" id="pmNewUnitName" maxlength="100" placeholder="Contoh: Cooling Tower"></label>
          <label id="pmNewUnitCodeWrap" hidden>Kode Unit<input name="new_unit_code" id="pmNewUnitCode" maxlength="40" placeholder="Contoh: COOLING_TOWER"></label>
        </div>
        <div class="pm-equipment-box"><div class="pm-equipment-box-head"><div><b>Equipment Assignment</b><small>Pilih satu atau beberapa equipment. Jadwal dan eksekusi setiap equipment tetap independen.</small></div><button type="button" class="pm-mini-button" id="pmSelectAllEquipment">Pilih Semua</button></div>
          <div class="pm-equipment-check-grid" id="pmTaskEquipmentChoices">${equipmentMarkup(initialUnit, assigned)}</div>
          <div class="pm-add-equipment-inline"><label>Tambah equipment baru<input id="pmNewEquipmentName" type="text" maxlength="140" placeholder="Contoh: Air Compressor 05"></label><label>Gedung / Lokasi<input id="pmNewEquipmentBuilding" type="text" maxlength="100" placeholder="Contoh: Gedung 6"></label><button type="button" class="pm-mini-button primary" id="pmAddEquipmentInline">＋ Tambahkan</button></div>
          <div id="pmPendingEquipmentList" class="pm-pending-equipment"></div>
        </div>
      </div>
      <div class="pm-form-section"><div class="pm-form-section-title"><span>02</span><div><b>Master Task</b><small>Definisikan standar pekerjaan Preventive Maintenance.</small></div></div>
        <div class="pm-form-grid">
          <label class="full">Nama Task<input name="task_title" required maxlength="140" value="${esc(task?.task_title || '')}" placeholder="Contoh: Change Oil"></label>
          <label>Sub-equipment<input name="sub_equipment" maxlength="100" value="${esc(task?.sub_equipment || '')}" placeholder="Contoh: Fan Motor, Pump, Compressor"></label>
          <label>Kategori<select name="category"><option value="IR" ${task?.category === 'IR' ? 'selected' : ''}>IR · Inspection</option><option value="TBM" ${task?.category === 'TBM' || !task ? 'selected' : ''}>TBM · Time Based Maintenance</option><option value="CBM" ${task?.category === 'CBM' ? 'selected' : ''}>CBM · Condition Based Maintenance</option></select></label>
          <label>Tipe Frekuensi<select name="frequency_type" id="pmTaskFrequencyType"><option value="RUNNING_HOUR" ${type === 'RUNNING_HOUR' ? 'selected' : ''}>Running Hour</option><option value="DAY" ${type === 'DAY' ? 'selected' : ''}>Calendar · Hari</option><option value="WEEK" ${type === 'WEEK' ? 'selected' : ''}>Calendar · Minggu</option><option value="MONTH" ${type === 'MONTH' ? 'selected' : ''}>Calendar · Bulan</option><option value="YEAR" ${type === 'YEAR' ? 'selected' : ''}>Calendar · Tahun</option><option value="CONDITION" ${type === 'CONDITION' ? 'selected' : ''}>Condition Based</option></select></label>
          <label id="pmTaskFrequencyValueWrap" ${type === 'CONDITION' ? 'hidden' : ''}>Nilai Frekuensi<input name="frequency_value" type="number" min="0.01" step="0.01" value="${task?.frequency_value ?? ''}" placeholder="Contoh: 3000"></label>
          <label>Status<select name="active"><option value="true" ${task?.active !== false ? 'selected' : ''}>Active</option><option value="false" ${task?.active === false ? 'selected' : ''}>Inactive</option></select></label>
          <label class="full">Deskripsi / Catatan<textarea name="description" rows="3" placeholder="Ruang lingkup pekerjaan, metode, atau referensi OEM">${esc(task?.description || '')}</textarea></label>
        </div>
      </div>`);

    const form = modal.querySelector('#pmWorkForm');
    form.dataset.editing = task ? 'true' : 'false';
    const unitSelect = form.querySelector('#pmTaskUnitSelect');
    const choices = form.querySelector('#pmTaskEquipmentChoices');
    const pending = [];
    const newUnitNameWrap = form.querySelector('#pmNewUnitNameWrap');
    const newUnitCodeWrap = form.querySelector('#pmNewUnitCodeWrap');
    const pendingList = form.querySelector('#pmPendingEquipmentList');

    const drawPending = () => {
      pendingList.innerHTML = pending.map((item, index) => `<span>${esc(item.name)} <button type="button" data-remove-pending="${index}" aria-label="Hapus ${esc(item.name)}">×</button></span>`).join('');
      pendingList.querySelectorAll('[data-remove-pending]').forEach(button => button.addEventListener('click', () => { pending.splice(Number(button.dataset.removePending), 1); drawPending(); }));
    };
    unitSelect.addEventListener('change', () => {
      const isNew = unitSelect.value === '__new__';
      newUnitNameWrap.hidden = !isNew;
      newUnitCodeWrap.hidden = !isNew;
      choices.innerHTML = isNew ? '<div class="pm-empty-inline">Simpan Unit baru bersama task ini, lalu equipment baru akan ditambahkan.</div>' : equipmentMarkup(unitSelect.value, []);
      pending.splice(0, pending.length);
      drawPending();
    });
    form.querySelector('#pmSelectAllEquipment').addEventListener('click', () => choices.querySelectorAll('input[name="equipment_ids"]').forEach(input => { input.checked = true; }));
    form.querySelector('#pmAddEquipmentInline').addEventListener('click', () => {
      const nameInput = form.querySelector('#pmNewEquipmentName');
      const buildingInput = form.querySelector('#pmNewEquipmentBuilding');
      const name = nameInput.value.trim();
      if (!name) { nameInput.focus(); toast('Nama equipment wajib diisi.', true); return; }
      if (pending.some(item => item.name.toLowerCase() === name.toLowerCase())) { toast('Equipment tersebut sudah ditambahkan.', true); return; }
      pending.push({ name, building: buildingInput.value.trim() || null });
      nameInput.value = '';
      buildingInput.value = '';
      drawPending();
    });
    form.querySelector('#pmTaskFrequencyType').addEventListener('change', event => { form.querySelector('#pmTaskFrequencyValueWrap').hidden = event.target.value === 'CONDITION'; });

    saveForm(form, async fd => {
      const unitChoice = String(fd.get('unit_id') || '');
      const unitName = String(fd.get('new_unit_name') || '').trim();
      const frequencyType = String(fd.get('frequency_type'));
      const rawFrequency = fd.get('frequency_value');
      const selected = [...form.querySelectorAll('input[name="equipment_ids"]:checked')].map(input => input.value);
      if (!unitChoice) throw new Error('Pilih Unit terlebih dahulu.');
      if (unitChoice === '__new__' && !unitName) throw new Error('Nama Unit baru wajib diisi.');
      if (frequencyType !== 'CONDITION' && (!rawFrequency || Number(rawFrequency) <= 0)) throw new Error('Nilai frekuensi harus lebih besar dari 0.');
      if (!selected.length && !pending.length) throw new Error('Pilih atau tambahkan minimal satu equipment.');

      let unitId = unitChoice;
      if (unitChoice === '__new__') {
        let unitCode = String(fd.get('new_unit_code') || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '_');
        if (!unitCode) unitCode = unitName.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '');
        const inserted = await db.from('pm_units').insert({ unit_name: unitName, unit_code: unitCode, active: true, sort_order: state.units.length + 1 }).select('id').single();
        if (inserted.error) throw inserted.error;
        unitId = inserted.data.id;
      }

      const equipmentIds = [...selected];
      for (const item of pending) {
        const inserted = await db.from('pm_equipment').insert({ unit_id: unitId, equipment_name: item.name, building: item.building, active: true, sort_order: state.equipment.filter(eq => String(eq.unit_id) === String(unitId)).length + equipmentIds.length + 1 }).select('id').single();
        if (inserted.error) throw inserted.error;
        equipmentIds.push(inserted.data.id);
      }
      const payload = {
        task_title: String(fd.get('task_title') || '').trim(),
        sub_equipment: String(fd.get('sub_equipment') || '').trim() || null,
        category: String(fd.get('category')),
        frequency_type: frequencyType,
        frequency_value: frequencyType === 'CONDITION' ? null : Number(rawFrequency),
        description: String(fd.get('description') || '').trim() || null,
        active: fd.get('active') === 'true',
        updated_at: new Date().toISOString()
      };
      if (!payload.task_title) throw new Error('Nama Task wajib diisi.');

      let taskId = task?.id;
      if (task) {
        const updated = await db.from('pm_task_master').update(payload).eq('id', task.id);
        if (updated.error) throw updated.error;
      } else {
        payload.task_code = await generateTaskCode(unitId);
        const inserted = await db.from('pm_task_master').insert(payload).select('id').single();
        if (inserted.error) throw inserted.error;
        taskId = inserted.data.id;
      }

      const existing = state.assignments.filter(row => row.task_id === taskId);
      const existingByEquipment = new Map(existing.filter(row => row.pm_equipment_id).map(row => [String(row.pm_equipment_id), row]));
      const selectedSet = new Set(equipmentIds.map(String));
      const deactivate = existing.filter(row => row.pm_equipment_id && !selectedSet.has(String(row.pm_equipment_id)) && row.active !== false).map(row => row.id);
      if (deactivate.length) {
        const result = await db.from('pm_task_assignments').update({ active: false, updated_at: new Date().toISOString() }).in('id', deactivate);
        if (result.error) throw result.error;
      }
      const reactivate = equipmentIds.map(id => existingByEquipment.get(String(id))).filter(row => row && row.active === false).map(row => row.id);
      if (reactivate.length) {
        const result = await db.from('pm_task_assignments').update({ active: true, updated_at: new Date().toISOString() }).in('id', reactivate);
        if (result.error) throw result.error;
      }
      const add = equipmentIds.filter(id => !existingByEquipment.has(String(id)));
      if (add.length) {
        const records = add.map(id => ({ task_id: taskId, pm_equipment_id: id, equipment_id: getEquipment(id)?.source_master_unit_id ?? null, active: true }));
        const result = await db.from('pm_task_assignments').insert(records);
        if (result.error) throw result.error;
      }
    });
  }

  async function generateTaskCode(unitId) {
    const unit = getUnit(unitId);
    if (!unit) throw new Error('Unit tidak ditemukan untuk membuat Task Code.');
    const knownPrefixes = {
      COMPRESSOR: 'CMP', N2: 'N2', N2_GENERATOR: 'N2', WTP: 'WTP',
      BOILER: 'BLR', AC: 'AC', TANDON: 'TDN',
      COOLING_TOWER: 'CT', CHILLER: 'CHL'
    };
    const normalized = String(unit.unit_code || '').trim().toUpperCase();
    const prefix = knownPrefixes[normalized] || normalized.replace(/[^A-Z0-9]+/g, '').slice(0, 5);
    if (!prefix) throw new Error('Kode Unit belum tersedia. Lengkapi kode Unit terlebih dahulu.');

    // Ambil kode dengan prefix yang sama, lalu lanjutkan nomor terbesar.
    const { data, error } = await db.from('pm_task_master')
      .select('task_code').like('task_code', `${prefix}-%`);
    if (error) throw error;
    const maxNumber = (data || []).reduce((max, row) => {
      const match = String(row.task_code || '').match(new RegExp(`^${prefix}-(\d+)$`));
      return match ? Math.max(max, Number(match[1])) : max;
    }, 0);
    return `${prefix}-${String(maxNumber + 1).padStart(3, '0')}`;
  }

  async function deleteTask(id) {
    const task = state.tasks.find(row => String(row.id) === String(id));
    if (!task) return;
    if (task.active !== false) {
      toast('Nonaktifkan task terlebih dahulu sebelum menghapusnya.', true);
      return;
    }

    if (!window.confirm(`Hapus permanen task Inactive “${task.task_title}” beserta assignment, checklist, material, dan version history-nya? Tindakan ini tidak dapat dibatalkan.`)) return;

    // Hapus seluruh data turunan terlebih dahulu agar foreign key tidak menghalangi.
    // Berlaku hanya setelah task dipastikan Inactive.
    const childDeletes = await Promise.all([
      db.from('pm_task_checklists').delete().eq('task_id', task.id),
      db.from('pm_task_materials').delete().eq('task_id', task.id),
      db.from('pm_task_versions').delete().eq('task_id', task.id),
      db.from('pm_task_assignments').delete().eq('task_id', task.id)
    ]);
    const childError = childDeletes.find(item => item.error);
    if (childError) { toast(`Gagal menghapus data terkait: ${childError.error.message}`, true); return; }

    const taskDelete = await db.from('pm_task_master').delete().eq('id', task.id);
    if (taskDelete.error) { toast(taskDelete.error.message, true); return; }

    await loadAll();
    toast('Task Inactive dan assignment-nya berhasil dihapus.');
  }

  await loadAll();
}
