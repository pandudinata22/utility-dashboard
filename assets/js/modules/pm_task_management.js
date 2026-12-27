import { getClient } from '../services/supabase-client.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = (value, unit) => `${Number(value || 0).toLocaleString('id-ID')} ${unit === 'RUNNING_HOUR' ? 'RH' : unit === 'DAY' ? 'hari' : unit === 'WEEK' ? 'minggu' : unit === 'MONTH' ? 'bulan' : unit === 'YEAR' ? 'tahun' : ''}`.trim();

export async function refreshPmTaskManagement() {
  const root = document.getElementById('pageView');
  if (!root) return;
  root.innerHTML = `<section class="pm-task-page">
    <header class="pm-task-hero"><div><span class="pm-task-eyebrow">KOBE UTILITY · PREVENTIVE MAINTENANCE · COMPRESSOR</span><h2>Compressor Task Management</h2><p>Kelola standar pekerjaan PM untuk empat unit Air Compressor.</p></div><button class="pm-task-primary" id="pmTaskAdd">＋ Tambah Task</button></header>
    <div class="pm-task-stats" id="pmTaskStats"><article><small>Master Task</small><b>—</b></article><article><small>Equipment Aktif</small><b>—</b></article><article><small>Task Assignment</small><b>—</b></article></div>
    <section class="pm-task-panel"><div class="pm-task-toolbar"><div><h3>Master Task Compressor</h3><p>Satu master task dapat diterapkan ke beberapa equipment.</p></div><input id="pmTaskSearch" type="search" placeholder="Cari nama task…"></div>
      <div class="pm-task-filters"><select id="pmTaskCategory"><option value="">Semua kategori</option><option value="IR">IR · Inspection</option><option value="TBM">TBM · Time Based Maintenance</option><option value="CBM">CBM · Condition Based Maintenance</option></select><select id="pmTaskStatus"><option value="true">Aktif</option><option value="false">Nonaktif</option><option value="all">Semua status</option></select></div>
      <div class="pm-task-table-wrap"><table class="pm-task-table"><thead><tr><th>TASK</th><th>SUB-EQUIPMENT</th><th>KATEGORI</th><th>FREKUENSI</th><th>ASSIGNED EQUIPMENT</th><th>STATUS</th><th>AKSI</th></tr></thead><tbody id="pmTaskRows"><tr><td colspan="7" class="pm-task-empty">Memuat data…</td></tr></tbody></table></div>
    </section>
    <div id="pmTaskModal" class="pm-task-modal" aria-hidden="true"><form id="pmTaskForm" class="pm-task-dialog"><div class="pm-task-dialog-head"><div><span class="pm-task-eyebrow">COMPRESSOR MASTER CONFIGURATION</span><h3 id="pmTaskModalTitle">Tambah Master Task</h3></div><button type="button" class="pm-task-close" id="pmTaskClose" aria-label="Tutup">×</button></div><input type="hidden" id="pmTaskId"><div class="pm-task-form-grid"><label>Nama Task<input id="pmTaskTitle" required maxlength="140" placeholder="Contoh: Change Oil Filter"></label><label>Sub-equipment<select id="pmTaskSub" required><option value="Fan Motor">Fan Motor</option><option value="Compressor">Compressor</option></select></label><label>Kategori<select id="pmTaskCat" required><option value="TBM">TBM · Time Based Maintenance</option><option value="IR">IR · Inspection</option><option value="CBM">CBM · Condition Based Maintenance</option></select></label><label>Tipe Frekuensi<select id="pmTaskFreqType"><option value="RUNNING_HOUR">Running Hour</option><option value="DAY">Calendar · Hari</option><option value="WEEK">Calendar · Minggu</option><option value="MONTH">Calendar · Bulan</option><option value="YEAR">Calendar · Tahun</option><option value="CONDITION">Condition Trigger</option></select></label><label class="pm-task-frequency-field">Nilai Frekuensi<input id="pmTaskFreqValue" type="number" min="0.01" step="0.01" placeholder="3000"></label><label>Status<select id="pmTaskActive"><option value="true">Active</option><option value="false">Inactive</option></select></label></div><label class="pm-task-full">Deskripsi / Catatan<textarea id="pmTaskDescription" rows="3" placeholder="Ruang lingkup pekerjaan, metode, atau referensi OEM"></textarea></label><div class="pm-task-dialog-foot"><span id="pmTaskFormMessage">Perubahan master task tidak mengubah histori pekerjaan yang sudah selesai.</span><button type="button" class="pm-task-secondary" id="pmTaskCancel">Batal</button><button type="submit" class="pm-task-primary" id="pmTaskSave">Simpan Task</button></div></form></div>
  </section>`;

  const db = getClient();
  const state = { tasks: [], assignments: [], equipment: [] };
  const rows = root.querySelector('#pmTaskRows');
  const modal = root.querySelector('#pmTaskModal');
  const form = root.querySelector('#pmTaskForm');
  const notify = msg => { root.querySelector('#pmTaskFormMessage').textContent = msg; };
  const close = () => { modal.classList.remove('show'); modal.setAttribute('aria-hidden','true'); };
  const open = task => {
    form.reset();
    root.querySelector('#pmTaskId').value = task?.id || '';
    root.querySelector('#pmTaskTitle').value = task?.task_title || '';
    root.querySelector('#pmTaskSub').value = task?.sub_equipment || 'Compressor';
    root.querySelector('#pmTaskCat').value = task?.category || 'TBM';
    root.querySelector('#pmTaskFreqType').value = task?.frequency_type || 'RUNNING_HOUR';
    root.querySelector('#pmTaskFreqValue').value = task?.frequency_value ?? '';
    root.querySelector('#pmTaskActive').value = String(task?.active ?? true);
    root.querySelector('#pmTaskDescription').value = task?.description || '';
    root.querySelector('#pmTaskModalTitle').textContent = task ? 'Edit Master Task' : 'Tambah Master Task';
    root.querySelector('.pm-task-frequency-field').hidden = root.querySelector('#pmTaskFreqType').value === 'CONDITION';
    notify('Frekuensi schedule akan diintegrasikan pada tahap berikutnya.');
    modal.classList.add('show'); modal.setAttribute('aria-hidden','false');
  };
  const render = () => {
    const q = root.querySelector('#pmTaskSearch').value.trim().toLowerCase();
    const cat = root.querySelector('#pmTaskCategory').value;
    const active = root.querySelector('#pmTaskStatus').value;
    const list = state.tasks.filter(t => (!q || `${t.task_title} ${t.sub_equipment||''} ${t.description||''}`.toLowerCase().includes(q)) && (!cat || t.category === cat) && (active === 'all' || String(t.active) === active));
    root.querySelector('#pmTaskStats').innerHTML = `<article><small>Master Task</small><b>${state.tasks.length}</b></article><article><small>Equipment Aktif</small><b>${state.equipment.length}</b></article><article><small>Task Assignment</small><b>${state.assignments.length}</b></article>`;
    rows.innerHTML = list.length ? list.map(t => {
      const assigned = state.assignments.filter(a => a.task_id === t.id && a.active !== false).map(a => state.equipment.find(e => e.id === a.equipment_id)?.nama).filter(Boolean);
      return `<tr><td><b>${esc(t.task_title)}</b><small>${esc(t.task_code)}</small></td><td>${esc(t.sub_equipment || '—')}</td><td><span class="pm-task-chip ${esc(t.category).toLowerCase()}">${esc(t.category)}</span></td><td>${t.frequency_type === 'CONDITION' ? 'Condition trigger' : esc(fmt(t.frequency_value,t.frequency_type))}</td><td><div class="pm-task-equipment-list">${assigned.length ? assigned.map(n=>`<span>${esc(n)}</span>`).join('') : '<span>Belum ada assignment</span>'}</div></td><td><span class="pm-task-state ${t.active?'active':'inactive'}">${t.active?'Active':'Inactive'}</span></td><td><div class="pm-task-row-actions"><button type="button" data-edit="${t.id}">Edit</button><button type="button" data-toggle="${t.id}">${t.active?'Nonaktifkan':'Aktifkan'}</button></div></td></tr>`;
    }).join('') : `<tr><td colspan="7" class="pm-task-empty">Tidak ada master task sesuai filter.</td></tr>`;
    rows.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click',()=>open(state.tasks.find(t=>t.id===b.dataset.edit))));
    rows.querySelectorAll('[data-toggle]').forEach(b => b.addEventListener('click',async()=>{
      const t=state.tasks.find(x=>x.id===b.dataset.toggle); if(!t)return;
      if(!confirm(`${t.active?'Nonaktifkan':'Aktifkan'} task “${t.task_title}”?`))return;
      const {error}=await db.from('pm_task_master').update({active:!t.active,updated_at:new Date().toISOString()}).eq('id',t.id);
      if(error){alert(`Gagal memperbarui task: ${error.message}`);return;} await load();
    }));
  };
  async function load(){
    rows.innerHTML='<tr><td colspan="7" class="pm-task-empty">Memuat data…</td></tr>';
    const [t,a,e]=await Promise.all([
      db.from('pm_task_master').select('*').order('sub_equipment').order('task_title'),
      db.from('pm_task_assignments').select('id,task_id,equipment_id,active'),
      db.from('master_unit').select('id,nama,gedung,modul,aktif,urutan').eq('modul','kompresor').eq('aktif',true).order('urutan')
    ]);
    const error=t.error||a.error||e.error;
    if(error){rows.innerHTML=`<tr><td colspan="7" class="pm-task-empty pm-task-error">${esc(error.message)}<br><small>Periksa tabel pm_task_master, pm_task_assignments, dan akses Supabase.</small></td></tr>`;return;}
    state.tasks=t.data||[];state.assignments=a.data||[];state.equipment=e.data||[];render();
  }
  root.querySelector('#pmTaskAdd').addEventListener('click',()=>open(null));
  root.querySelector('#pmTaskClose').addEventListener('click',close);root.querySelector('#pmTaskCancel').addEventListener('click',close);
  modal.addEventListener('click',e=>{if(e.target===modal)close();});
  root.querySelector('#pmTaskFreqType').addEventListener('change',e=>{root.querySelector('.pm-task-frequency-field').hidden=e.target.value==='CONDITION';});
  ['pmTaskSearch','pmTaskCategory','pmTaskStatus'].forEach(id=>root.querySelector('#'+id).addEventListener(id==='pmTaskSearch'?'input':'change',render));
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    const id=root.querySelector('#pmTaskId').value;
    const frequencyType=root.querySelector('#pmTaskFreqType').value;
    const value=root.querySelector('#pmTaskFreqValue').value;
    if(frequencyType!=='CONDITION'&&(!value||Number(value)<=0)){notify('Masukkan frekuensi lebih besar dari 0.');return;}
    const payload={task_title:root.querySelector('#pmTaskTitle').value.trim(),sub_equipment:root.querySelector('#pmTaskSub').value,category:root.querySelector('#pmTaskCat').value,frequency_type:frequencyType,frequency_value:frequencyType==='CONDITION'?null:Number(value),description:root.querySelector('#pmTaskDescription').value.trim()||null,active:root.querySelector('#pmTaskActive').value==='true',updated_at:new Date().toISOString()};
    if(!id) payload.task_code=`CMP-UI-${Date.now()}`;
    const save=root.querySelector('#pmTaskSave');save.disabled=true;save.textContent='Menyimpan…';
    const result=id?await db.from('pm_task_master').update(payload).eq('id',id):await db.from('pm_task_master').insert(payload);
    save.disabled=false;save.textContent='Simpan Task';
    if(result.error){notify(`Gagal menyimpan: ${result.error.message}`);return;}
    close();await load();
  });
  await load();
}
