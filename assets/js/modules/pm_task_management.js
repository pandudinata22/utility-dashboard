import { getClient } from '../services/supabase-client.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = (value, unit) => {
  const n = Number(value || 0).toLocaleString('id-ID');
  return unit === 'RUNNING_HOUR' ? `${n} RH` : unit === 'DAY' ? `${n} hari` : unit === 'WEEK' ? `${n} minggu` : unit === 'MONTH' ? `${n} bulan` : unit === 'YEAR' ? `${n} tahun` : 'Condition trigger';
};
const unitLabel = u => u?.unit_name || '—';

export async function refreshPmTaskManagement() {
  const root = document.getElementById('pageView');
  if (!root) return;
  const db = getClient();
  root.innerHTML = `
  <section class="pm-workspace">
    <header class="pm-workspace-head">
      <div><span class="pm-workspace-kicker">KOBE UTILITY / MAINTENANCE WORKSPACE</span><h2>Preventive Maintenance</h2><p>Pusat pengelolaan unit, equipment, dan standar pekerjaan PM seluruh area Utility.</p></div>
      <div class="pm-workspace-head-mark"><span class="pm-mark-icon">✣</span><span><b>PM WORKSPACE</b><small>Task Management</small></span></div>
    </header>
    <div class="pm-workspace-layout">
      <aside class="pm-inner-nav">
        <div class="pm-inner-nav-label">WORKSPACE MENU</div>
        <button class="pm-inner-link active" data-pm-tab="tasks"><span>☷</span><b>Task Management</b><i>›</i></button>
        <div class="pm-inner-nav-sub">
          <button class="pm-inner-sublink" data-pm-tab="units">Master Unit</button>
          <button class="pm-inner-sublink" data-pm-tab="equipment">Master Equipment</button>
          <button class="pm-inner-sublink" data-pm-tab="tasks">Master Task</button>
        </div>
        <div class="pm-inner-nav-note"><span>●</span> Database PM terhubung</div>
      </aside>
      <main class="pm-workspace-content">
        <div id="pmWorkspaceContent"><div class="pm-loading">Memuat data Preventive Maintenance…</div></div>
      </main>
    </div>
    <div id="pmWorkspaceModal" class="pm-task-modal" aria-hidden="true"></div>
    <div id="pmToast" class="pm-toast" role="status" aria-live="polite"></div>
  </section>`;

  const state = { units: [], equipment: [], tasks: [], assignments: [], tab: 'tasks', modalMode: '', busy: false };
  const content = root.querySelector('#pmWorkspaceContent');
  const modal = root.querySelector('#pmWorkspaceModal');
  const toastEl = root.querySelector('#pmToast');
  const toast = (message, error=false) => { toastEl.textContent=message; toastEl.classList.toggle('error',error); toastEl.classList.add('show'); clearTimeout(toastEl._timer); toastEl._timer=setTimeout(()=>toastEl.classList.remove('show'),3200); };
  const activeCount = arr => arr.filter(x=>x.active!==false).length;
  const getUnit = id => state.units.find(u=>u.id===id);
  const getEquip = id => state.equipment.find(e=>e.id===id);
  const assignedTo = taskId => state.assignments.filter(a=>a.task_id===taskId && a.active!==false && a.pm_equipment_id).map(a=>getEquip(a.pm_equipment_id)).filter(Boolean);

  async function loadAll() {
    content.innerHTML='<div class="pm-loading">Memuat data…</div>';
    const [u,e,t,a] = await Promise.all([
      db.from('pm_units').select('*').order('sort_order').order('unit_name'),
      db.from('pm_equipment').select('*').order('equipment_name'),
      db.from('pm_task_master').select('*').order('task_title'),
      db.from('pm_task_assignments').select('id,task_id,equipment_id,pm_equipment_id,active')
    ]);
    const err=u.error||e.error||t.error||a.error;
    if(err){content.innerHTML=`<div class="pm-error-card"><b>Data PM belum dapat dimuat</b><p>${esc(err.message)}</p><small>Pastikan migration pm_units, pm_equipment, dan pm_equipment_id sudah dijalankan serta policy Supabase mengizinkan akses.</small></div>`;return;}
    state.units=u.data||[]; state.equipment=e.data||[]; state.tasks=t.data||[]; state.assignments=a.data||[];
    renderTab();
  }

  function stats() {
    return `<div class="pm-kpi-grid"><article><span>Master Unit Aktif</span><b>${activeCount(state.units)}</b><small>${state.units.length} kategori terdaftar</small></article><article><span>Equipment Aktif</span><b>${activeCount(state.equipment)}</b><small>${state.equipment.length} equipment terdaftar</small></article><article><span>Master Task Aktif</span><b>${activeCount(state.tasks)}</b><small>${state.tasks.length} task tersimpan</small></article><article><span>Task Assignment</span><b>${state.assignments.filter(a=>a.active!==false && a.pm_equipment_id).length}</b><small>Relasi task dan equipment</small></article></div>`;
  }
  function renderTab() {
    root.querySelectorAll('[data-pm-tab]').forEach(b=>b.classList.toggle('active',b.dataset.pmTab===state.tab));
    if(state.tab==='units') renderUnits(); else if(state.tab==='equipment') renderEquipment(); else renderTasks();
  }
  function renderUnits() {
    content.innerHTML=`${stats()}<section class="pm-content-panel"><div class="pm-content-toolbar"><div><span class="pm-section-eyebrow">CONFIGURATION / 01</span><h3>Master Unit</h3><p>Kelola kategori Unit untuk seluruh equipment Preventive Maintenance.</p></div><button class="pm-action-primary" id="pmAddUnit">＋ Tambah Unit</button></div><div class="pm-table-wrap"><table class="pm-data-table"><thead><tr><th>UNIT</th><th>KODE</th><th>EQUIPMENT</th><th>STATUS</th><th>AKSI</th></tr></thead><tbody>${state.units.length?state.units.map(u=>{const eq=state.equipment.filter(e=>e.unit_id===u.id);return `<tr><td><b>${esc(unitLabel(u))}</b><small>${esc(u.description||'Kategori Preventive Maintenance')}</small></td><td><code>${esc(u.unit_code)}</code></td><td>${eq.length} equipment <small>${activeCount(eq)} aktif</small></td><td><span class="pm-status ${u.active?'on':'off'}">${u.active?'Active':'Inactive'}</span></td><td><div class="pm-row-actions"><button data-edit-unit="${u.id}">Edit</button><button class="danger" data-delete-unit="${u.id}">Hapus</button></div></td></tr>`}).join(''):'<tr><td colspan="5" class="pm-empty">Belum ada Unit.</td></tr>'}</tbody></table></div></section>`;
    root.querySelector('#pmAddUnit').onclick=()=>openUnit();
    root.querySelectorAll('[data-edit-unit]').forEach(b=>b.onclick=()=>openUnit(getUnit(b.dataset.editUnit)));
    root.querySelectorAll('[data-delete-unit]').forEach(b=>b.onclick=()=>deleteUnit(b.dataset.deleteUnit));
  }
  function renderEquipment() {
    const list=state.equipment;
    content.innerHTML=`${stats()}<section class="pm-content-panel"><div class="pm-content-toolbar"><div><span class="pm-section-eyebrow">CONFIGURATION / 02</span><h3>Master Equipment</h3><p>Daftarkan equipment dan kelompokkan ke dalam Unit PM.</p></div><button class="pm-action-primary" id="pmAddEquipment">＋ Tambah Equipment</button></div><div class="pm-list-filters"><input id="pmEquipmentSearch" type="search" placeholder="Cari nama equipment…"><select id="pmEquipmentUnit"><option value="">Semua Unit</option>${state.units.map(u=>`<option value="${u.id}">${esc(u.unit_name)}</option>`).join('')}</select><select id="pmEquipmentStatus"><option value="all">Semua status</option><option value="true">Active</option><option value="false">Inactive</option></select></div><div class="pm-table-wrap"><table class="pm-data-table"><thead><tr><th>EQUIPMENT</th><th>UNIT</th><th>LOKASI</th><th>TASK TERHUBUNG</th><th>STATUS</th><th>AKSI</th></tr></thead><tbody id="pmEquipmentRows"></tbody></table></div></section>`;
    const rows=root.querySelector('#pmEquipmentRows');
    const draw=()=>{const q=root.querySelector('#pmEquipmentSearch').value.trim().toLowerCase(),unit=root.querySelector('#pmEquipmentUnit').value,active=root.querySelector('#pmEquipmentStatus').value;const filtered=list.filter(e=>(!q||e.equipment_name.toLowerCase().includes(q))&&(!unit||e.unit_id===unit)&&(active==='all'||String(e.active)===active));rows.innerHTML=filtered.length?filtered.map(e=>{const n=state.assignments.filter(a=>a.pm_equipment_id===e.id&&a.active!==false).length;return `<tr><td><b>${esc(e.equipment_name)}</b><small>${e.source_master_unit_id?`Linked monitoring ID #${e.source_master_unit_id}`:'PM equipment'}</small></td><td>${esc(unitLabel(getUnit(e.unit_id)))}</td><td>${esc(e.building||'—')}</td><td>${n} task</td><td><span class="pm-status ${e.active?'on':'off'}">${e.active?'Active':'Inactive'}</span></td><td><div class="pm-row-actions"><button data-edit-equipment="${e.id}">Edit</button><button class="danger" data-delete-equipment="${e.id}">Hapus</button></div></td></tr>`}).join(''):'<tr><td colspan="6" class="pm-empty">Tidak ada equipment sesuai filter.</td></tr>';rows.querySelectorAll('[data-edit-equipment]').forEach(b=>b.onclick=()=>openEquipment(getEquip(b.dataset.editEquipment)));rows.querySelectorAll('[data-delete-equipment]').forEach(b=>b.onclick=()=>deleteEquipment(b.dataset.deleteEquipment));};
    ['pmEquipmentSearch','pmEquipmentUnit','pmEquipmentStatus'].forEach(id=>root.querySelector('#'+id).addEventListener(id==='pmEquipmentSearch'?'input':'change',draw));draw();root.querySelector('#pmAddEquipment').onclick=()=>openEquipment();
  }
  function renderTasks() {
    content.innerHTML=`${stats()}<section class="pm-content-panel"><div class="pm-content-toolbar"><div><span class="pm-section-eyebrow">CONFIGURATION / 03</span><h3>Master Task</h3><p>Satu standar pekerjaan dapat diterapkan ke beberapa equipment. Jadwal dan eksekusi tetap independen.</p></div><button class="pm-action-primary" id="pmAddTask">＋ Tambah Master Task</button></div><div class="pm-list-filters"><input id="pmTaskSearch" type="search" placeholder="Cari nama task…"><select id="pmTaskUnit"><option value="">Semua Unit</option>${state.units.map(u=>`<option value="${u.id}">${esc(u.unit_name)}</option>`).join('')}</select><select id="pmTaskCategory"><option value="">Semua kategori</option><option value="IR">IR · Inspection</option><option value="TBM">TBM · Time Based Maintenance</option><option value="CBM">CBM · Condition Based Maintenance</option></select><select id="pmTaskStatus"><option value="true">Active</option><option value="false">Inactive</option><option value="all">Semua status</option></select></div><div class="pm-table-wrap"><table class="pm-data-table"><thead><tr><th>MASTER TASK</th><th>UNIT</th><th>SUB-EQUIPMENT</th><th>KATEGORI</th><th>FREKUENSI</th><th>EQUIPMENT</th><th>STATUS</th><th>AKSI</th></tr></thead><tbody id="pmTaskRows"></tbody></table></div></section>`;
    const rows=root.querySelector('#pmTaskRows');
    const draw=()=>{const q=root.querySelector('#pmTaskSearch').value.trim().toLowerCase(),unit=root.querySelector('#pmTaskUnit').value,cat=root.querySelector('#pmTaskCategory').value,active=root.querySelector('#pmTaskStatus').value;const filtered=state.tasks.filter(t=>{const eq=assignedTo(t.id);const unitIds=[...new Set(eq.map(e=>e.unit_id))];return (!q||`${t.task_title} ${t.task_code} ${t.sub_equipment||''} ${t.description||''}`.toLowerCase().includes(q))&&(!unit||unitIds.includes(unit))&&(!cat||t.category===cat)&&(active==='all'||String(t.active)===active)});rows.innerHTML=filtered.length?filtered.map(t=>{const eq=assignedTo(t.id),unitNames=[...new Set(eq.map(e=>unitLabel(getUnit(e.unit_id))))];return `<tr><td><b>${esc(t.task_title)}</b><small>${esc(t.task_code)}</small></td><td>${unitNames.map(esc).join(', ')||'—'}</td><td>${esc(t.sub_equipment||'—')}</td><td><span class="pm-category ${esc(t.category).toLowerCase()}">${esc(t.category)}</span></td><td>${esc(fmt(t.frequency_value,t.frequency_type))}</td><td><div class="pm-equipment-pills">${eq.length?eq.map(e=>`<span title="${esc(e.equipment_name)}">${esc(e.equipment_name)}</span>`).join(''):'—'}</div></td><td><span class="pm-status ${t.active?'on':'off'}">${t.active?'Active':'Inactive'}</span></td><td><div class="pm-row-actions"><button data-edit-task="${t.id}">Edit</button><button class="danger" data-delete-task="${t.id}">Hapus</button></div></td></tr>`}).join(''):'<tr><td colspan="8" class="pm-empty">Tidak ada Master Task sesuai filter.</td></tr>';rows.querySelectorAll('[data-edit-task]').forEach(b=>b.onclick=()=>openTask(state.tasks.find(t=>t.id===b.dataset.editTask)));rows.querySelectorAll('[data-delete-task]').forEach(b=>b.onclick=()=>deleteTask(b.dataset.deleteTask));};
    ['pmTaskSearch','pmTaskUnit','pmTaskCategory','pmTaskStatus'].forEach(id=>root.querySelector('#'+id).addEventListener(id==='pmTaskSearch'?'input':'change',draw));draw();root.querySelector('#pmAddTask').onclick=()=>openTask();
  }
  function showModal(title, body, submitText='Simpan') {
    modal.innerHTML=`<form class="pm-work-dialog" id="pmWorkForm"><div class="pm-dialog-head"><div><span class="pm-section-eyebrow">PREVENTIVE MAINTENANCE / CONFIGURATION</span><h3>${title}</h3></div><button type="button" class="pm-dialog-close" data-close-modal>×</button></div>${body}<div class="pm-dialog-foot"><span id="pmDialogMessage">Periksa kembali data sebelum disimpan.</span><button type="button" class="pm-action-secondary" data-close-modal>Batal</button><button type="submit" class="pm-action-primary" id="pmDialogSave">${submitText}</button></div></form>`;
    modal.classList.add('show');modal.setAttribute('aria-hidden','false');modal.querySelectorAll('[data-close-modal]').forEach(b=>b.onclick=closeModal);modal.onclick=e=>{if(e.target===modal)closeModal();};
  }
  function closeModal(){modal.classList.remove('show');modal.setAttribute('aria-hidden','true');modal.innerHTML='';}
  async function saveForm(form, fn){form.addEventListener('submit',async ev=>{ev.preventDefault();const btn=form.querySelector('#pmDialogSave');btn.disabled=true;btn.textContent='Menyimpan…';try{await fn(new FormData(form));closeModal();await loadAll();toast('Data berhasil disimpan.');}catch(err){const msg=form.querySelector('#pmDialogMessage');msg.textContent=err.message||String(err);msg.classList.add('error');btn.disabled=false;btn.textContent='Simpan';}});}
  function openUnit(unit=null){
    showModal(unit?'Edit Unit':'Tambah Unit',`<div class="pm-form-grid"><label>Nama Unit<input name="unit_name" required maxlength="100" value="${esc(unit?.unit_name||'')}" placeholder="Contoh: Compressor"></label><label>Kode Unit<input name="unit_code" required maxlength="40" value="${esc(unit?.unit_code||'')}" placeholder="Contoh: COMPRESSOR" ${unit?'readonly':''}></label><label>Status<select name="active"><option value="true" ${unit?.active!==false?'selected':''}>Active</option><option value="false" ${unit?.active===false?'selected':''}>Inactive</option></select></label><label>Urutan<input name="sort_order" type="number" min="0" value="${Number(unit?.sort_order||0)}"></label><label class="full">Deskripsi<textarea name="description" rows="3">${esc(unit?.description||'')}</textarea></label></div>`);
    const form=modal.querySelector('form');saveForm(form,async fd=>{const payload={unit_name:String(fd.get('unit_name')).trim(),unit_code:String(fd.get('unit_code')).trim().toUpperCase().replace(/[^A-Z0-9_-]/g,'_'),active:fd.get('active')==='true',sort_order:Number(fd.get('sort_order')||0),description:String(fd.get('description')||'').trim()||null,updated_at:new Date().toISOString()};if(!payload.unit_name||!payload.unit_code)throw Error('Nama dan kode Unit wajib diisi.');const r=unit?await db.from('pm_units').update(payload).eq('id',unit.id):await db.from('pm_units').insert(payload);if(r.error)throw r.error;});
  }
  function openEquipment(equipment=null){
    const unitOptions=state.units.filter(u=>u.active||u.id===equipment?.unit_id).map(u=>`<option value="${u.id}" ${u.id===equipment?.unit_id?'selected':''}>${esc(u.unit_name)}</option>`).join('');
    showModal(equipment?'Edit Equipment':'Tambah Equipment',`<div class="pm-form-grid"><label>Nama Equipment<input name="equipment_name" required maxlength="140" value="${esc(equipment?.equipment_name||'')}" placeholder="Contoh: Air Compressor 01 GD.6"></label><label>Unit<select name="unit_id" required>${unitOptions}</select></label><label>Gedung / Lokasi<input name="building" value="${esc(equipment?.building||'')}" placeholder="Contoh: Gedung 6"></label><label>Status<select name="active"><option value="true" ${equipment?.active!==false?'selected':''}>Active</option><option value="false" ${equipment?.active===false?'selected':''}>Inactive</option></select></label><label>Urutan<input name="sort_order" type="number" min="0" value="${Number(equipment?.sort_order||0)}"></label></div><p class="pm-form-hint">Equipment yang terhubung ke monitoring lama tetap memiliki referensi sumbernya. Data monitoring tidak diubah.</p>`);
    const form=modal.querySelector('form');saveForm(form,async fd=>{if(!state.units.length)throw Error('Tambahkan Master Unit terlebih dahulu.');const payload={equipment_name:String(fd.get('equipment_name')).trim(),unit_id:fd.get('unit_id'),building:String(fd.get('building')||'').trim()||null,active:fd.get('active')==='true',sort_order:Number(fd.get('sort_order')||0),updated_at:new Date().toISOString()};const r=equipment?await db.from('pm_equipment').update(payload).eq('id',equipment.id):await db.from('pm_equipment').insert(payload);if(r.error)throw r.error;});
  }
  function openTask(task=null){
    const taskAssignments=task?state.assignments.filter(a=>a.task_id===task.id&&a.pm_equipment_id&&a.active!==false).map(a=>a.pm_equipment_id):[];
    const currentUnitIds=[...new Set(taskAssignments.map(id=>getEquip(id)?.unit_id).filter(Boolean))];
    const chosenUnit=currentUnitIds[0]||state.units.find(u=>u.unit_code==='COMPRESSOR')?.id||state.units[0]?.id||'';
    const unitOptions=state.units.filter(u=>u.active||currentUnitIds.includes(u.id)).map(u=>`<option value="${u.id}" ${u.id===chosenUnit?'selected':''}>${esc(u.unit_name)}</option>`).join('');
    const buildEquipment=(unitId,selected)=>state.equipment.filter(e=>e.unit_id===unitId&&(e.active||selected.includes(e.id))).map(e=>`<label class="pm-check-option"><input type="checkbox" name="equipment_ids" value="${e.id}" ${selected.includes(e.id)?'checked':''}><span><b>${esc(e.equipment_name)}</b><small>${esc(e.building||'Lokasi belum diisi')}</small></span></label>`).join('')||'<div class="pm-empty-inline">Belum ada equipment pada Unit ini. Tambahkan melalui Master Equipment.</div>';
    showModal(task?'Edit Master Task':'Tambah Master Task',`<div class="pm-form-grid"><label class="full">Nama Task<input name="task_title" required maxlength="140" value="${esc(task?.task_title||'')}" placeholder="Contoh: Change Oil"></label><label>Unit<select name="unit_id" id="pmTaskUnitSelect" required>${unitOptions}</select></label><label>Sub-equipment<input name="sub_equipment" value="${esc(task?.sub_equipment||'')}" placeholder="Contoh: Motor, Pump, Fan"></label><label>Kategori<select name="category"><option value="TBM" ${task?.category==='TBM'?'selected':''}>TBM · Time Based Maintenance</option><option value="IR" ${task?.category==='IR'?'selected':''}>IR · Inspection</option><option value="CBM" ${task?.category==='CBM'?'selected':''}>CBM · Condition Based Maintenance</option></select></label><label>Tipe Frekuensi<select name="frequency_type" id="pmTaskFrequencyType"><option value="RUNNING_HOUR" ${task?.frequency_type==='RUNNING_HOUR'?'selected':''}>Running Hour</option><option value="DAY" ${task?.frequency_type==='DAY'?'selected':''}>Calendar · Hari</option><option value="WEEK" ${task?.frequency_type==='WEEK'?'selected':''}>Calendar · Minggu</option><option value="MONTH" ${task?.frequency_type==='MONTH'?'selected':''}>Calendar · Bulan</option><option value="YEAR" ${task?.frequency_type==='YEAR'?'selected':''}>Calendar · Tahun</option><option value="CONDITION" ${task?.frequency_type==='CONDITION'?'selected':''}>Condition Based</option></select></label><label id="pmTaskFrequencyValueWrap">Nilai Frekuensi<input name="frequency_value" type="number" min="0.01" step="0.01" value="${task?.frequency_value??''}" placeholder="3000"></label><label>Status<select name="active"><option value="true" ${task?.active!==false?'selected':''}>Active</option><option value="false" ${task?.active===false?'selected':''}>Inactive</option></select></label><label class="full">Deskripsi / Catatan<textarea name="description" rows="3" placeholder="Ruang lingkup pekerjaan, metode, atau referensi OEM">${esc(task?.description||'')}</textarea></label></div><div class="pm-assignment-box"><div><b>Equipment Assignment</b><small>Pilih equipment yang menggunakan standar pekerjaan ini. Eksekusi setiap equipment tetap independen.</small></div><div class="pm-assignment-actions"><button type="button" data-select-all>Semua equipment Unit</button><button type="button" data-clear-all>Hapus pilihan</button></div><div class="pm-equipment-check-grid" id="pmTaskEquipmentChoices">${buildEquipment(chosenUnit,taskAssignments)}</div></div>`);
    const form=modal.querySelector('form'), unitSelect=form.querySelector('#pmTaskUnitSelect'), choices=form.querySelector('#pmTaskEquipmentChoices');
    unitSelect.addEventListener('change',()=>{choices.innerHTML=buildEquipment(unitSelect.value,[]);});
    form.querySelector('[data-select-all]').onclick=()=>choices.querySelectorAll('input[type=checkbox]').forEach(c=>c.checked=true);
    form.querySelector('[data-clear-all]').onclick=()=>choices.querySelectorAll('input[type=checkbox]').forEach(c=>c.checked=false);
    form.querySelector('#pmTaskFrequencyType').addEventListener('change',e=>{form.querySelector('#pmTaskFrequencyValueWrap').hidden=e.target.value==='CONDITION';});
    form.querySelector('#pmTaskFrequencyValueWrap').hidden=(task?.frequency_type==='CONDITION');
    saveForm(form,async fd=>{
      const frequencyType=String(fd.get('frequency_type')),value=fd.get('frequency_value');
      if(frequencyType!=='CONDITION'&&(!value||Number(value)<=0))throw Error('Nilai frekuensi harus lebih besar dari 0.');
      const selected=[...form.querySelectorAll('input[name="equipment_ids"]:checked')].map(x=>x.value);
      if(!selected.length)throw Error('Pilih minimal satu equipment untuk task ini.');
      const payload={task_title:String(fd.get('task_title')).trim(),sub_equipment:String(fd.get('sub_equipment')||'').trim()||null,category:String(fd.get('category')),frequency_type:frequencyType,frequency_value:frequencyType==='CONDITION'?null:Number(value),description:String(fd.get('description')||'').trim()||null,active:fd.get('active')==='true',updated_at:new Date().toISOString()};
      let taskId=task?.id;
      if(task){const r=await db.from('pm_task_master').update(payload).eq('id',task.id);if(r.error)throw r.error;}
      else{payload.task_code=`PM-${Date.now()}`;const r=await db.from('pm_task_master').insert(payload).select('id').single();if(r.error)throw r.error;taskId=r.data.id;}
      const existing=state.assignments.filter(a=>a.task_id===taskId);
      const selectedSet=new Set(selected);
      const toDeactivate=existing.filter(a=>a.pm_equipment_id&&!selectedSet.has(a.pm_equipment_id)&&a.active!==false).map(a=>a.id);
      if(toDeactivate.length){const r=await db.from('pm_task_assignments').update({active:false,updated_at:new Date().toISOString()}).in('id',toDeactivate);if(r.error)throw r.error;}
      const existingByEquipment=new Map(existing.filter(a=>a.pm_equipment_id).map(a=>[a.pm_equipment_id,a]));
      const toReactivate=selected.map(id=>existingByEquipment.get(id)).filter(a=>a && a.active===false).map(a=>a.id);
      if(toReactivate.length){const r=await db.from('pm_task_assignments').update({active:true,updated_at:new Date().toISOString()}).in('id',toReactivate);if(r.error)throw r.error;}
      const toAdd=selected.filter(id=>!existingByEquipment.has(id));
      if(toAdd.length){const records=toAdd.map(id=>({task_id:taskId,pm_equipment_id:id,equipment_id:getEquip(id)?.source_master_unit_id??null,active:true}));const r=await db.from('pm_task_assignments').insert(records);if(r.error)throw r.error;}
    });
  }
  async function deleteUnit(id){const u=getUnit(id);if(!u)return;const linked=state.equipment.some(e=>e.unit_id===id);const msg=linked?`Unit ${u.unit_name} memiliki equipment. Unit akan dinonaktifkan, bukan dihapus permanen. Lanjutkan?`:`Hapus Unit ${u.unit_name}?`;if(!confirm(msg))return;const r=linked?await db.from('pm_units').update({active:false,updated_at:new Date().toISOString()}).eq('id',id):await db.from('pm_units').delete().eq('id',id);if(r.error){toast(r.error.message,true);return;}await loadAll();toast(linked?'Unit dinonaktifkan.':'Unit dihapus.');}
  async function deleteEquipment(id){const e=getEquip(id);if(!e)return;const linked=state.assignments.some(a=>a.pm_equipment_id===id);const msg=linked?`Equipment ${e.equipment_name} masih memiliki assignment. Equipment akan dinonaktifkan agar relasi tetap aman. Lanjutkan?`:`Hapus equipment ${e.equipment_name}?`;if(!confirm(msg))return;const r=linked?await db.from('pm_equipment').update({active:false,updated_at:new Date().toISOString()}).eq('id',id):await db.from('pm_equipment').delete().eq('id',id);if(r.error){toast(r.error.message,true);return;}await loadAll();toast(linked?'Equipment dinonaktifkan.':'Equipment dihapus.');}
  async function deleteTask(id){const t=state.tasks.find(x=>x.id===id);if(!t)return;const linked=state.assignments.some(a=>a.task_id===id);const msg=linked?`Task “${t.task_title}” memiliki assignment. Task akan diarsipkan (Inactive), bukan dihapus permanen. Lanjutkan?`:`Hapus task “${t.task_title}”?`;if(!confirm(msg))return;let r;if(linked){r=await db.from('pm_task_master').update({active:false,updated_at:new Date().toISOString()}).eq('id',id);if(!r.error)r=await db.from('pm_task_assignments').update({active:false,updated_at:new Date().toISOString()}).eq('task_id',id);}else{r=await db.from('pm_task_master').delete().eq('id',id);}if(r.error){toast(r.error.message,true);return;}await loadAll();toast(linked?'Task diarsipkan.':'Task dihapus.');}

  root.querySelectorAll('[data-pm-tab]').forEach(b=>b.addEventListener('click',()=>{state.tab=b.dataset.pmTab;renderTab();}));
  await loadAll();
}
