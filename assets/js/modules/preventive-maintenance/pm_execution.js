import {mount,S,page,db,esc,rh,fmt} from './pm_config.js';

const todayLocal=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};

export async function refresh_pm_execution(){
 await mount(root=>{
  const openOccurrences=S.schedule
   .filter(x=>x.occurrence_id&&!['COMPLETED','INACTIVE'].includes(String(x.status||'').toUpperCase()))
   .sort((a,b)=>String(a.due_date||'9999-12-31').localeCompare(String(b.due_date||'9999-12-31')));
  const occurrenceOptions=openOccurrences.map(x=>`<option value="${esc(x.occurrence_id)}" data-task="${esc(x.task_id)}" data-equipment="${esc(x.equipment_id)}" data-type="${esc(x.schedule_type)}">${esc(x.equipment_name)} — ${esc(x.task_title)} · Due ${fmt(x.due_date)||'berdasarkan RH'} · ${esc(x.status)}</option>`).join('');
  page(root,'PM Execution','Catat realisasi berdasarkan occurrence agar jadwal yang benar ditutup dan siklus berikutnya dapat dibuat otomatis.',`
   <section class="pmx-panel">
    <div class="pmx-panel-head"><div><div class="pmx-eyebrow">WORK COMPLETION</div><h3>Form Execution</h3><p>Pilih jadwal PM yang benar-benar dikerjakan. Untuk AC, jadwal berikutnya dibuat otomatis setelah execution tersimpan.</p></div></div>
    <form id="pmExec" class="pmx-form">
     <label class="pmx-field-wide">Jadwal PM<select name="occurrence_id" required>${occurrenceOptions||'<option value="">Tidak ada occurrence aktif</option>'}</select></label>
     <label>Tanggal selesai<input type="date" name="execution_date" value="${todayLocal()}" required></label>
     <label>Waktu selesai<input type="time" name="execution_time"></label>
     <label>PIC Group<select name="pic_group"><option value="A">A</option><option value="B">B</option><option value="C">C</option></select></label>
     <label>Actual RH (jika Running Hour)<input type="number" step="0.01" name="actual_rh" placeholder="Otomatis dari data RH"></label>
     <label class="pmx-field-wide">Temuan<textarea name="findings" rows="2" placeholder="Isi temuan jika ada"></textarea></label>
     <label class="pmx-field-wide">Tindakan perbaikan<textarea name="corrective_action" rows="2" placeholder="Tindakan yang dilakukan"></textarea></label>
     <label class="pmx-field-wide"><span><input type="checkbox" name="follow_up_required" value="true"> Memerlukan follow-up</span></label>
     <div class="pmx-field-wide"><button type="submit" ${openOccurrences.length?'':'disabled'}>Simpan Execution</button><p id="pmExecMsg" role="status" aria-live="polite"></p></div>
    </form>
   </section>`);
  const form=root.querySelector('#pmExec');
  form.onsubmit=async e=>{
   e.preventDefault();
   const submit=form.querySelector('button[type="submit"]'),msg=root.querySelector('#pmExecMsg');
   submit.disabled=true;msg.textContent='Menyimpan execution…';
   const fd=new FormData(form),occurrenceId=String(fd.get('occurrence_id')||''),row=openOccurrences.find(x=>x.occurrence_id===occurrenceId);
   if(!row){msg.textContent='Occurrence tidak ditemukan atau sudah tidak aktif. Refresh data lalu coba lagi.';submit.disabled=false;return;}
   const equipment=S.equipment.find(x=>x.id===row.equipment_id),current=rh(equipment);
   const typedRh=String(fd.get('actual_rh')||'').trim();
   const payload={
    occurrence_id:occurrenceId,
    task_id:row.task_id,
    equipment_id:row.equipment_id,
    execution_date:String(fd.get('execution_date')),
    execution_time:fd.get('execution_time')||null,
    pic_group:String(fd.get('pic_group')||'').trim()||null,
    monitoring_rh:current?.value??null,
    monitoring_rh_at:current?.at??null,
    actual_rh:typedRh?Number(typedRh):(row.schedule_type==='RUNNING_HOUR'?(current?.value??null):null),
    findings:String(fd.get('findings')||'').trim()||null,
    corrective_action:String(fd.get('corrective_action')||'').trim()||null,
    follow_up_required:fd.get('follow_up_required')==='true',
    execution_status:'COMPLETED',
    submitted_at:new Date().toISOString()
   };
   if(typedRh&&!Number.isFinite(payload.actual_rh)){msg.textContent='Nilai Actual RH tidak valid.';submit.disabled=false;return;}
   const {error}=await db().from('pm_execution').insert(payload);
   if(error){msg.textContent=`Gagal menyimpan: ${error.message}`;submit.disabled=false;return;}
   msg.textContent='Execution tersimpan. Jadwal occurrence diperbarui oleh database. Memuat ulang data…';
   window.dispatchEvent(new CustomEvent('pm:refresh'));
  };
 });
}
