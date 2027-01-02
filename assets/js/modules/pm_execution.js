import { getClient } from '../services/supabase-client.js';
import { refreshPmSchedule } from './pm_schedule.js';

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num = v => Number(v || 0).toLocaleString('id-ID',{maximumFractionDigits:2});
const fmtFreq = t => `${num(t.frequency_value)} RH`;

export async function refreshPmExecution() {
  const root = document.getElementById('pageView');
  if (!root) return;
  const db = getClient();
  root.innerHTML = `<section class="pm-workspace pm-workspace-v2">
    <header class="pm-workspace-head"><div><span class="pm-workspace-kicker">KOBE UTILITY / MAINTENANCE WORKSPACE</span><h2>Preventive Maintenance</h2><p>Pelaksanaan, checklist, hasil pekerjaan, dan pembaruan siklus Running Hour.</p></div><div class="pm-workspace-head-mark"><span class="pm-mark-icon">✣</span><span><b>PM WORKSPACE</b><small>Utility Maintenance</small></span></div></header>
    <nav class="pm-module-tabs"><button class="pm-module-tab" id="pmExecSchedule">PM Schedule</button><button class="pm-module-tab" id="pmExecTasks">Task Management</button><button class="pm-module-tab active" aria-current="page">PM Execution</button></nav>
    <main class="pm-workspace-content"><div id="pmExecContent"><div class="pm-loading">Memuat assignment PM…</div></div></main>
    <div class="pm-task-modal" id="pmExecModal" aria-hidden="true"></div><div class="pm-toast" id="pmExecToast" role="status"></div>
  </section>`;
  root.querySelector('#pmExecSchedule').onclick = refreshPmSchedule;
  root.querySelector('#pmExecTasks').onclick = () => import('./pm_task_management.js').then(m=>m.refreshPmTaskManagement());
  const content=root.querySelector('#pmExecContent'), modal=root.querySelector('#pmExecModal'), toastEl=root.querySelector('#pmExecToast');
  const toast=(s,err=false)=>{toastEl.textContent=s;toastEl.classList.toggle('error',err);toastEl.classList.add('show');setTimeout(()=>toastEl.classList.remove('show'),3200);};
  let rows=[];
  async function load(){
    const [er,tr,ar,sr,cr]=await Promise.all([
      db.from('pm_equipment').select('*').order('equipment_name'),
      db.from('pm_task_master').select('*').eq('active',true).order('task_title'),
      db.from('pm_task_assignments').select('*').eq('active',true),
      db.from('pm_assignment_schedule').select('*'),
      db.from('pm_task_checklists').select('*')
    ]);
    const error=er.error||tr.error||ar.error||sr.error||cr.error;
    if(error){content.innerHTML=`<div class="pm-error-card"><b>Data PM Execution belum dapat dimuat</b><p>${esc(error.message)}</p><small>Pastikan tabel PM master dan assignment sudah tersedia.</small></div>`;return;}
    const checklistRows=cr.data||[]; rows=(ar.data||[]).map(a=>{const task=(tr.data||[]).find(t=>String(t.id)===String(a.task_id));const eq=(er.data||[]).find(e=>String(e.id)===String(a.pm_equipment_id));const schedule=(sr.data||[]).find(s=>String(s.assignment_id)===String(a.id));return task&&eq?{a,task,eq,schedule,checklists:checklistRows.filter(c=>String(c.task_id)===String(task?.id))}:null;}).filter(Boolean);
    render();
  }
  function render(){
    content.innerHTML=`<div class="pm-kpi-grid pm-kpi-grid-v2"><article><span>Assignment Aktif</span><b>${rows.length}</b><small>Task dan equipment terhubung</small></article><article><span>Running Hour Based</span><b>${rows.filter(r=>r.task.frequency_type==='RUNNING_HOUR').length}</b><small>Memerlukan RH aktual saat selesai</small></article><article><span>Calendar Based</span><b>${rows.filter(r=>r.task.frequency_type!=='RUNNING_HOUR').length}</b><small>Eksekusi berdasarkan jadwal</small></article><article><span>Submit</span><b>Final</b><small>Submit langsung menyimpan hasil PM</small></article></div>
    <section class="pm-content-panel"><div class="pm-content-toolbar"><div><span class="pm-section-eyebrow">PREVENTIVE MAINTENANCE / EXECUTION</span><h3>Daftar Pekerjaan PM</h3><p>Pilih task dan equipment untuk memulai eksekusi. RH target baru dihitung setelah Submit berhasil.</p></div></div>
    <div class="pm-list-filters"><input id="pmExecSearch" type="search" placeholder="Cari task atau equipment…"><select id="pmExecType"><option value="all">Semua tipe</option><option value="RUNNING_HOUR">Running Hour</option><option value="calendar">Calendar Based</option></select></div>
    <div class="pm-table-wrap"><table class="pm-data-table"><thead><tr><th>TASK</th><th>EQUIPMENT</th><th>FREKUENSI</th><th>TARGET RH TERSIMPAN</th><th>AKSI</th></tr></thead><tbody id="pmExecRows"></tbody></table></div></section>`;
    const draw=()=>{const q=content.querySelector('#pmExecSearch').value.toLowerCase(),type=content.querySelector('#pmExecType').value;const filtered=rows.filter(r=>(`${r.task.task_title} ${r.eq.equipment_name}`.toLowerCase().includes(q))&&(type==='all'||(type==='RUNNING_HOUR'?r.task.frequency_type==='RUNNING_HOUR':r.task.frequency_type!=='RUNNING_HOUR')));content.querySelector('#pmExecRows').innerHTML=filtered.map(r=>`<tr><td><b>${esc(r.task.task_title)}</b><small>${esc(r.task.category||'PM')}</small></td><td>${esc(r.eq.equipment_name)}</td><td>${r.task.frequency_type==='RUNNING_HOUR'?fmtFreq(r.task):`${num(r.task.frequency_value)} ${esc(r.task.frequency_type)}`}</td><td>${r.task.frequency_type==='RUNNING_HOUR'&&r.schedule?.target_rh!=null?`${num(r.schedule.target_rh)} RH`:'—'}</td><td><button class="pm-action-primary" type="button" data-start="${esc(r.a.id)}">Start Execution</button></td></tr>`).join('')||'<tr><td colspan="5" class="pm-empty">Tidak ada assignment yang sesuai.</td></tr>';content.querySelectorAll('[data-start]').forEach(b=>b.onclick=()=>openExecution(rows.find(r=>String(r.a.id)===b.dataset.start)));};
    content.querySelector('#pmExecSearch').oninput=draw;content.querySelector('#pmExecType').onchange=draw;draw();
  }
  function openExecution(row){
    if(!row)return;const rh=row.task.frequency_type==='RUNNING_HOUR';
    modal.innerHTML=`<div class="pm-work-dialog pm-work-dialog-v2"><div class="pm-dialog-head"><div><span class="pm-section-eyebrow">PM EXECUTION / SUBMIT RESULT</span><h3>${esc(row.task.task_title)}</h3><p>${esc(row.eq.equipment_name)}</p></div><button class="pm-dialog-close" type="button" data-close>×</button></div>
    <form id="pmExecForm"><div class="pm-form-grid"><label>Kelompok PIC<select name="pic_group" required><option value="">Pilih Group</option><option>Group A</option><option>Group B</option><option>Group C</option></select></label><label>Tanggal Eksekusi<input type="date" name="execution_date" value="${new Date().toLocaleDateString('en-CA')}" required></label>${rh?`<label>RH Saat Selesai<input type="number" name="rh_end" min="0" step="0.01" placeholder="Masukkan RH aktual setelah PM" required></label>`:''}<label class="full">Status Hasil<select name="result_status" required><option value="OK">OK — Sesuai standar</option><option value="NC">NC — Tidak sesuai / perlu tindak lanjut</option></select></label>${row.checklists.length ? `<div class="full pm-exec-checklist"><b>Checklist Task</b>${row.checklists.map((c,i)=>{const label=c.checklist_item||c.item_name||c.task_item||c.description||c.checklist||c.item||`Pemeriksaan ${i+1}`;return `<label class="pm-exec-check-row"><span>${esc(label)}</span><select name="check_${i}" required><option value="">Pilih hasil</option><option value="OK">OK</option><option value="NC">NC</option></select><input type="hidden" name="check_label_${i}" value="${esc(label)}"></label>`;}).join('')}</div>` : ''}<label class="full">Work Notes / Hasil Pemeriksaan<textarea name="work_notes" rows="3" placeholder="Tuliskan pekerjaan dan hasil pemeriksaan…" required></textarea></label><label class="full">Temuan Abnormal (jika ada)<textarea name="findings" rows="2" placeholder="Deskripsikan temuan atau tindakan follow-up"></textarea></label></div><p class="pm-form-hint">Submit bersifat final. ${rh?'Target RH berikutnya akan dihitung dari RH selesai + interval standar Master Task.':'Hasil eksekusi akan tersimpan sebagai riwayat PM.'}</p><div class="pm-dialog-foot"><span id="pmExecFormStatus">Pastikan data sudah benar sebelum Submit.</span><button type="button" class="pm-action-secondary" data-close>Batal</button><button class="pm-action-primary" type="submit">Submit Execution</button></div></form></div>`;
    modal.classList.add('show');modal.setAttribute('aria-hidden','false');const close=()=>{modal.classList.remove('show');modal.setAttribute('aria-hidden','true');modal.innerHTML='';};modal.querySelectorAll('[data-close]').forEach(b=>b.onclick=close);
    modal.querySelector('#pmExecForm').onsubmit=async e=>{e.preventDefault();const form=e.currentTarget,fd=new FormData(form),rhEnd=Number(fd.get('rh_end'));if(rh&&(!Number.isFinite(rhEnd)||rhEnd<0)){toast('RH selesai harus berupa angka valid.',true);return;}const submit=form.querySelector('[type="submit"]');submit.disabled=true;submit.textContent='Menyimpan…';
      const payload={assignment_id:row.a.id,task_id:row.task.id,equipment_id:row.eq.id,pic_group:fd.get('pic_group'),execution_date:fd.get('execution_date'),frequency_type:row.task.frequency_type,rh_start:null,rh_end:rh?rhEnd:null,result_status:fd.get('result_status'),checklist_result:row.checklists.map((c,i)=>({item:fd.get(`check_label_${i}`),result:fd.get(`check_${i}`)})),work_notes:fd.get('work_notes'),findings:fd.get('findings')||null,status:'SUBMITTED',submitted_at:new Date().toISOString()};
      const saved=await db.from('pm_executions').insert(payload).select('id').single();if(saved.error){submit.disabled=false;submit.textContent='Submit Execution';toast(saved.error.message,true);return;}
      if(rh){const nextTarget=rhEnd+Number(row.task.frequency_value||0);const update=await db.from('pm_assignment_schedule').upsert({assignment_id:row.a.id,target_rh:nextTarget,target_rh_source:'AUTO_EXECUTION',target_rh_updated_at:new Date().toISOString(),last_execution_id:saved.data.id},{onConflict:'assignment_id'});if(update.error){toast(`Execution tersimpan, tetapi target RH gagal diperbarui: ${update.error.message}`,true);close();await load();return;}}
      close();toast(rh?'PM tersimpan. Target RH baru berhasil dihitung dari RH selesai + interval standar.':'PM Execution berhasil disubmit.');await load();
    };
  }
  await load();
}
