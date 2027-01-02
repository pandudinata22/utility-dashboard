import { getClient } from '../services/supabase-client.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dateISO = date => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
const parseDate = value => { if (!value) return null; const [y,m,d] = String(value).slice(0,10).split('-').map(Number); return new Date(y,m-1,d); };
const addInterval = (date, type, value) => { const next = new Date(date); const n = Number(value || 1); if(type==='DAY') next.setDate(next.getDate()+n); else if(type==='WEEK') next.setDate(next.getDate()+n*7); else if(type==='MONTH') next.setMonth(next.getMonth()+n); else if(type==='YEAR') next.setFullYear(next.getFullYear()+n); return next; };
const fmtDate = value => value ? parseDate(value)?.toLocaleDateString('id-ID',{day:'2-digit',month:'short',year:'numeric'}) : 'Belum diatur';
const fmtNum = value => Number(value || 0).toLocaleString('id-ID',{maximumFractionDigits:1});
const freq = task => task.frequency_type==='RUNNING_HOUR' ? `${fmtNum(task.frequency_value)} RH` : task.frequency_type==='CONDITION' ? 'Condition Based' : `Setiap ${fmtNum(task.frequency_value)} ${{DAY:'hari',WEEK:'minggu',MONTH:'bulan',YEAR:'tahun'}[task.frequency_type] || ''}`;
const isCalendar = task => ['DAY','WEEK','MONTH','YEAR'].includes(task.frequency_type);
const stamp = row => row.waktu_submit || `${row.tanggal || ''}T${row.jam || '00:00:00'}`;
const normalize = value => String(value || '').toLowerCase().replace(/[^a-z0-9]/g,'');

function matchRhSeries(equipmentName, compressorRows, n2Rows) {
  const name = normalize(equipmentName);
  let source = 'none', rows = [];
  const compNames = {
    'aircompressor04gd4':'Air Compressor 04 GD.4',
    'aircompressor01gd6':'Air Compressor 01 GD.6',
    'aircompressor02gd7':'Air Compressor 02 GD.7',
    'aircompressor03gd7':'Air Compressor 03 GD.7'
  };
  const compKey = Object.keys(compNames).find(key => name.includes(key) || key.includes(name));
  if (compKey) {
    source = 'kompresor';
    rows = compressorRows.filter(r => normalize(r.unit) === normalize(compNames[compKey]));
  } else if (/n2|nitrogen/.test(name)) {
    source = 'n2_generator';
    rows = n2Rows.filter(r => normalize(r.unit) === name || name.includes(normalize(r.unit)) || normalize(r.unit).includes(name));
  }

  const valid = rows
    .filter(r => r.running_hour !== null && r.running_hour !== undefined && r.running_hour !== '' && Number.isFinite(Number(r.running_hour)))
    .map(r => ({ rh:Number(r.running_hour), time:new Date(stamp(r)) }))
    .filter(r => !Number.isNaN(r.time.getTime()))
    .sort((a,b) => a.time-b.time);

  if (!valid.length) return { source, latest:null, avgDaily:null, count:0, validIntervals:0 };

  // Ambil satu pembacaan RH terakhir per tanggal agar banyak submit dalam satu hari
  // tidak dianggap sebagai banyak hari operasi.
  const byDay = new Map();
  for (const item of valid) byDay.set(dateISO(item.time), item);
  const daily = [...byDay.values()].sort((a,b) => a.time-b.time);
  let totalDelta = 0, totalDays = 0, validIntervals = 0;

  for (let i=1; i<daily.length; i++) {
    const days = (Date.UTC(daily[i].time.getFullYear(),daily[i].time.getMonth(),daily[i].time.getDate()) -
                  Date.UTC(daily[i-1].time.getFullYear(),daily[i-1].time.getMonth(),daily[i-1].time.getDate())) / 86400000;
    const delta = daily[i].rh - daily[i-1].rh;
    if (days <= 0 || delta <= 0) continue;
    const rate = delta / days;
    // Counter RH tidak mungkin bertambah lebih dari 24 jam per hari.
    // Interval anomali dikeluarkan agar estimasi tidak menjadi tidak realistis.
    if (rate > 24) continue;
    totalDelta += delta;
    totalDays += days;
    validIntervals++;
  }

  return {
    source,
    latest: valid[valid.length-1],
    avgDaily: totalDays > 0 ? totalDelta / totalDays : null,
    count: valid.length,
    validIntervals
  };
}

const statusFor = date => {
  if (!date) return {key:'unset',label:'Belum dijadwalkan'};
  const today = new Date(); today.setHours(0,0,0,0);
  const d = new Date(date); d.setHours(0,0,0,0);
  const diff = Math.round((d-today)/86400000);
  if (diff < 0) return {key:'overdue',label:'Overdue'};
  if (diff <= 7) return {key:'due',label:'Due'};
  if (diff <= 30) return {key:'upcoming',label:'Upcoming'};
  return {key:'normal',label:'Normal'};
};

export async function refreshPmSchedule() {
 const root=document.getElementById('pageView'); if(!root)return; const db=getClient();
 root.innerHTML=`<section class="pm-workspace pm-workspace-v2 pm-schedule-horizontal"><header class="pm-workspace-head"><div><span class="pm-workspace-kicker">KOBE UTILITY / MAINTENANCE WORKSPACE</span><h2>Preventive Maintenance</h2><p>Perencanaan jadwal maintenance berbasis kalender dan running hour.</p></div><div class="pm-workspace-head-mark"><span class="pm-mark-icon">✣</span><span><b>PM WORKSPACE</b><small>Utility Maintenance</small></span></div></header>
 <nav class="pm-module-tabs" aria-label="Navigasi Preventive Maintenance"><button type="button" class="pm-module-tab active">PM Schedule</button><button type="button" class="pm-module-tab" data-pm-tab="punctuality" disabled>Punctuality <small>Coming soon</small></button><button type="button" class="pm-module-tab" data-pm-tab="tasks">Task Management</button></nav>
 <main class="pm-workspace-content"><div id="pmScheduleContent"><div class="pm-loading">Memuat jadwal PM…</div></div></main><div id="pmScheduleModal" class="pm-task-modal" aria-hidden="true"></div></section>`;
 root.querySelector('[data-pm-tab="tasks"]').addEventListener('click',async()=>{const m=await import('./pm_task_management.js');m.refreshPmTaskManagement();});
 const content=root.querySelector('#pmScheduleContent'), modal=root.querySelector('#pmScheduleModal');
 const [unitsR,equipmentR,tasksR,assignR,scheduleR,compR,n2R]=await Promise.all([
  db.from('pm_units').select('*').order('sort_order').order('unit_name'),
  db.from('pm_equipment').select('*').order('equipment_name'),
  db.from('pm_task_master').select('*').eq('active',true).order('task_title'),
  db.from('pm_task_assignments').select('*').eq('active',true),
  db.from('pm_assignment_schedule').select('*'),
  db.from('kompresor').select('unit,tanggal,jam,waktu_submit,running_hour').not('running_hour','is',null).order('waktu_submit',{ascending:false}).limit(5000),
  db.from('n2_generator').select('unit,tanggal,jam,waktu_submit,running_hour').not('running_hour','is',null).order('waktu_submit',{ascending:false}).limit(5000)
 ]);
 const err=unitsR.error||equipmentR.error||tasksR.error||assignR.error||scheduleR.error;
 if(err){content.innerHTML=`<div class="pm-error-card"><b>Jadwal belum dapat dimuat</b><p>${esc(err.message)}</p></div>`;return;}
 const units=unitsR.data||[], equipment=equipmentR.data||[], tasks=tasksR.data||[], assignments=assignR.data||[], schedules=scheduleR.data||[];
 const compressorRows=compR.error?[]:(compR.data||[]), n2Rows=n2R.error?[]:(n2R.data||[]);
 const unitOf=e=>units.find(u=>String(u.id)===String(e.unit_id));
 const rows=assignments.map(a=>{const task=tasks.find(t=>String(t.id)===String(a.task_id));const eq=equipment.find(e=>String(e.id)===String(a.pm_equipment_id));const cfg=schedules.find(s=>String(s.assignment_id)===String(a.id));return task&&eq?{a,task,eq,cfg,unit:unitOf(eq)}:null;}).filter(Boolean);
 const rhFor = row => matchRhSeries(row.eq.equipment_name,compressorRows,n2Rows);
 const today=new Date();today.setHours(0,0,0,0);
 let range=60,category='ALL',unitFilter='ALL',equipmentFilter='ALL';
 const calendarDate=row=>row.cfg?.next_due_date||row.cfg?.first_due_date||null;
 const rhDate=row=>{
   const rh=rhFor(row), last=rh.latest, avg=rh.avgDaily, interval=Number(row.task.frequency_value||0);
   if(!last || !avg || avg<=0 || interval<=0) return null;
   const target=last.rh+interval;
   return new Date(last.time.getTime()+((target-last.rh)/avg)*86400000);
 };
 const dueDate=row=>isCalendar(row.task)?parseDate(calendarDate(row)):row.task.frequency_type==='RUNNING_HOUR'?rhDate(row):null;
 const visible=()=>rows.filter(r=>(category==='ALL'||r.task.category===category)&&(unitFilter==='ALL'||String(r.eq.unit_id)===unitFilter)&&(equipmentFilter==='ALL'||String(r.eq.id)===equipmentFilter));
 const close=()=>{modal.classList.remove('show');modal.setAttribute('aria-hidden','true');};
 const openDetail=row=>{
   const cal=isCalendar(row.task), rh=rhFor(row), last=rh.latest, avg=rh.avgDaily;
   const target=last?last.rh+Number(row.task.frequency_value||0):null;
   const estimate=rhDate(row), status=statusFor(dueDate(row));
   modal.innerHTML=`<div class="pm-schedule-dialog pm-schedule-dialog-modern"><div class="pm-dialog-head"><div><span class="pm-section-eyebrow">TASK SCHEDULE DETAIL</span><h3>${esc(row.task.task_title)}</h3><p>${esc(row.eq.equipment_name)} · ${esc(row.unit?.unit_name||'')}</p></div><button type="button" class="pm-dialog-close" data-close>×</button></div>
   <div class="pm-schedule-detail-grid"><div><small>Task Code</small><b>${esc(row.task.task_code||'—')}</b></div><div><small>Kategori</small><b>${esc(row.task.category||'—')}</b></div><div><small>Frekuensi</small><b>${esc(freq(row.task))}</b></div><div><small>Metode Jadwal</small><b>${cal?'Calendar-Based':row.task.frequency_type==='RUNNING_HOUR'?'Running Hour-Based':'Condition Based'}</b></div></div>
   ${cal?`<div class="pm-schedule-rule"><b>Starting Date / Jadwal PM Pertama</b><p>Hanya digunakan untuk task berbasis waktu.</p><form id="pmScheduleDateForm"><input type="date" name="first_due_date" value="${esc(row.cfg?.first_due_date||'')}" required><button class="pm-action-primary" type="submit">Simpan Starting Date</button></form></div>`:row.task.frequency_type==='RUNNING_HOUR'?`<div class="pm-rh-detail"><div><small>Last RH Tercatat</small><b>${last?`${fmtNum(last.rh)} jam`:'Belum ada data RH'}</b><span>${last?last.time.toLocaleString('id-ID'):'—'}</span></div><div><small>Target RH Berikutnya</small><b>${target!==null?`${fmtNum(target)} jam`:'—'}</b><span>Last RH + interval ${fmtNum(row.task.frequency_value)} RH</span></div><div><small>Rata-rata Pemakaian</small><b>${avg!==null?`${fmtNum(avg)} jam/hari`:'Belum cukup data'}</b><span>Dihitung dari perubahan RH per hari kalender</span></div><div><small>Estimasi Tanggal PM</small><b>${estimate?estimate.toLocaleDateString('id-ID',{day:'2-digit',month:'long',year:'numeric'}):'Belum dapat dihitung'}</b><span>${status.label}</span></div></div><p class="pm-schedule-note">Jika belum ada input RH baru, sistem tetap memakai Last RH terakhir. Estimasi rata-rata hanya memakai interval histori yang valid (maksimal 24 jam operasi per hari).</p>`:`<div class="pm-schedule-rule"><b>Condition Based</b><p>Jadwal ditentukan berdasarkan hasil inspeksi atau kondisi equipment.</p></div>`}
   </div>`;
   modal.classList.add('show');modal.setAttribute('aria-hidden','false');modal.querySelector('[data-close]').onclick=close;modal.onclick=e=>{if(e.target===modal)close();};
   const form=modal.querySelector('#pmScheduleDateForm');if(form)form.onsubmit=async e=>{e.preventDefault();const value=new FormData(e.currentTarget).get('first_due_date');const {error}=await db.from('pm_assignment_schedule').upsert({assignment_id:row.a.id,first_due_date:value,next_due_date:value},{onConflict:'assignment_id'});if(error){alert(error.message);return;}close();refreshPmSchedule();};
 };
 const render=()=>{
   const filtered=visible(), end=new Date(today.getTime()+range*86400000);
   const days=Array.from({length:range+1},(_,i)=>new Date(today.getTime()+i*86400000));
   const equipmentGroups=[...new Map(filtered.map(r=>[String(r.eq.id),{eq:r.eq,unit:r.unit,rows:filtered.filter(x=>String(x.eq.id)===String(r.eq.id))}])).values()];
   const enriched=filtered.map(row=>({row,date:dueDate(row),status:statusFor(dueDate(row))}));
   const counts={overdue:0,due:0,upcoming:0,normal:0,unset:0};
   enriched.forEach(x=>counts[x.status.key]++);
   const datePct=date=>{if(!date)return null;const d=new Date(date);d.setHours(0,0,0,0);return Math.max(0,Math.min(100,(d-today)/(range*86400000)*100));};
   const marker=(row,date,status)=>{
     if(!date)return `<span class="pm-hcal-no-date">Belum dijadwalkan</span>`;
     const d=new Date(date);d.setHours(0,0,0,0);
     const overdue=d<today;
     const left=overdue?0:datePct(d);
     return `<button class="pm-hcal-marker ${status.key}" style="left:${left}%" data-assignment="${esc(row.a.id)}" title="${status.label} · ${esc(fmtDate(dateISO(d)))}"><i></i><span>${overdue?'Overdue':fmtDate(dateISO(d))}</span></button>`;
   };
   content.innerHTML=`<div class="pm-hcal-kpis">
     <article><small>Total Task</small><b>${filtered.length}</b></article>
     <article class="overdue"><small>Overdue</small><b>${counts.overdue}</b></article>
     <article class="due"><small>Due (≤ 7 hari)</small><b>${counts.due}</b></article>
     <article class="upcoming"><small>Upcoming (≤ 30 hari)</small><b>${counts.upcoming}</b></article>
     <article class="normal"><small>Normal</small><b>${counts.normal}</b></article>
   </div>
   <section class="pm-content-panel pm-hcal-panel"><div class="pm-hcal-toolbar"><div><span class="pm-section-eyebrow">PREVENTIVE MAINTENANCE / PLANNING</span><h3>PM Schedule Calendar</h3><p>Timeline horizontal berdasarkan equipment. Klik titik jadwal untuk melihat detail task.</p></div><div class="pm-range-switch">${[30,60,90].map(n=>`<button data-range="${n}" class="${range===n?'active':''}">${n===30?'30 Hari':n===60?'2 Bulan':'3 Bulan'}</button>`).join('')}</div></div>
   <div class="pm-hcal-filters"><select id="pmScheduleUnit"><option value="ALL">Semua Unit</option>${units.map(u=>`<option value="${esc(u.id)}" ${String(u.id)===unitFilter?'selected':''}>${esc(u.unit_name)}</option>`).join('')}</select><select id="pmScheduleEquipment"><option value="ALL">Semua Equipment</option>${equipment.filter(e=>unitFilter==='ALL'||String(e.unit_id)===unitFilter).map(e=>`<option value="${esc(e.id)}" ${String(e.id)===equipmentFilter?'selected':''}>${esc(e.equipment_name)}</option>`).join('')}</select><select id="pmScheduleCategory"><option value="ALL">Semua Kategori</option><option value="IR" ${category==='IR'?'selected':''}>IR / Inspect</option><option value="TBM" ${category==='TBM'?'selected':''}>TBM</option><option value="CBM" ${category==='CBM'?'selected':''}>CBM</option></select></div>
   <div class="pm-hcal-legend"><span><i class="overdue"></i>Overdue</span><span><i class="due"></i>Due</span><span><i class="upcoming"></i>Upcoming</span><span><i class="normal"></i>Normal</span><span><i class="unset"></i>Belum dijadwalkan</span></div>
   <div class="pm-hcal-scroll"><div class="pm-hcal-board" style="--pm-hcal-days:${range+1}"><div class="pm-hcal-head"><div class="pm-hcal-equipment-col">EQUIPMENT / TASK</div><div class="pm-hcal-date-area">${days.map((d,i)=>`<span class="${i%7===0?'week-start':''} ${i===0?'today':''}">${i===0?'Hari ini':d.toLocaleDateString('id-ID',{day:'2-digit',month:'short'})}</span>`).join('')}</div></div>
   ${equipmentGroups.map(group=>`<div class="pm-hcal-group"><div class="pm-hcal-group-label"><b>${esc(group.eq.equipment_name)}</b><small>${esc(group.unit?.unit_name||group.eq.building||'Utility')}</small><em>${group.rows.length} task</em></div><div class="pm-hcal-group-tasks">${group.rows.map(row=>{const date=dueDate(row),status=statusFor(date);return `<div class="pm-hcal-task-row"><div class="pm-hcal-task-label"><b>${esc(row.task.task_title)}</b><small>${esc(row.task.task_code||'')} · ${esc(row.task.category||'—')} · ${esc(freq(row.task))}</small><span class="pm-hcal-status ${status.key}">${status.label}</span></div><div class="pm-hcal-track">${days.filter((d,i)=>i%7===0).map(d=>`<i class="pm-hcal-gridline" style="left:${(d-today)/(range*86400000)*100}%"></i>`).join('')}${marker(row,date,status)}</div></div>`;}).join('')}</div></div>`).join('')||'<div class="pm-empty">Tidak ada task sesuai filter.</div>'}
   </div></div><div class="pm-hcal-foot">RH-Based menggunakan Last RH terakhir dan rata-rata kenaikan RH per hari kalender dari histori yang valid. Starting Date hanya berlaku untuk Calendar-Based.</div></section>`;
   content.querySelectorAll('[data-range]').forEach(b=>b.onclick=()=>{range=Number(b.dataset.range);render();});
   content.querySelector('#pmScheduleUnit').onchange=e=>{unitFilter=e.target.value;equipmentFilter='ALL';render();};
   content.querySelector('#pmScheduleEquipment').onchange=e=>{equipmentFilter=e.target.value;render();};
   content.querySelector('#pmScheduleCategory').onchange=e=>{category=e.target.value;render();};
   content.querySelectorAll('[data-assignment]').forEach(b=>b.onclick=()=>{const row=rows.find(r=>String(r.a.id)===b.dataset.assignment);if(row)openDetail(row);});
 };
 render();
}
