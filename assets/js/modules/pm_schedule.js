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
const equipmentDisplayName = name => {
 const key=normalize(name);
 const aliases={
  'aircompressor01gd6':'Compressor GD 6',
  'aircompressor02gd7':'Compressor GD 7.1',
  'aircompressor03gd7':'Compressor GD 7.2',
  'aircompressor04gd4':'Compressor GD 4',
  'n2generator01gd4':'N2 Line 1 GD 4',
  'n2generator01gd6':'N2 Line 1 GD 6',
  'n2generator02gd4':'N2 Line 2 GD 4',
  'n2generator02gd6':'N2 Line 2 GD 6',
  'indooroutdoor':'AC',
  'luardandalam':'Tandon'
 };
 if(aliases[key]) return aliases[key];
 if(/^ctgd[46]$/.test(key)) return 'Cooling Tower';
 return name;
};
const equipmentSubLabel = name => {
 const key=normalize(name);
 if(key==='ctgd4') return 'CT GD 4';
 if(key==='ctgd6') return 'CT GD 6';
 return '';
};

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
  if (!date) return {key:'unset',label:'Belum dijadwalkan',days:0};
  const today = new Date(); today.setHours(0,0,0,0);
  const d = new Date(date); d.setHours(0,0,0,0);
  const diff = Math.round((d-today)/86400000);
  if (diff < 0) { const late=Math.abs(diff); return {key:'overdue',label:`Overdue ${late} hari`,days:late}; }
  if (diff <= 14) return {key:'due',label:'Due',days:diff};
  if (diff <= 60) return {key:'upcoming',label:'Upcoming',days:diff};
  return {key:'normal',label:'Normal',days:diff};
};

export async function refreshPmSchedule() {
 const root=document.getElementById('pageView'); if(!root)return; const db=getClient();
 root.innerHTML=`<section class="pm-workspace pm-workspace-v2 pm-schedule-horizontal"><header class="pm-workspace-head"><div><span class="pm-workspace-kicker">KOBE UTILITY / MAINTENANCE WORKSPACE</span><h2>Preventive Maintenance</h2><p>Perencanaan jadwal maintenance berbasis kalender dan running hour.</p></div><div class="pm-workspace-head-mark"><span class="pm-mark-icon">✣</span><span><b>PM WORKSPACE</b><small>Utility Maintenance</small></span></div></header>
 <nav class="pm-module-tabs" aria-label="Navigasi Preventive Maintenance"><button type="button" class="pm-module-tab active">PM Schedule</button><button type="button" class="pm-module-tab" data-pm-tab="punctuality" disabled>Punctuality <small>Coming soon</small></button><button type="button" class="pm-module-tab" data-pm-tab="tasks">Task Management</button><button type="button" class="pm-module-tab" data-pm-tab="execution">PM Execution</button></nav>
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
 let range=90,category='ALL',unitFilter='ALL',equipmentFilter='ALL';
 const calendarDate=row=>row.cfg?.next_due_date||row.cfg?.first_due_date||null;
 const calendarDates=row=>{
   const anchor=parseDate(row.cfg?.first_due_date||row.cfg?.next_due_date);
   if(!anchor) return [];
   const unit=row.task.frequency_type, interval=Number(row.task.frequency_value||0);
   if(!interval || !['DAY','WEEK','MONTH','YEAR'].includes(unit)) return [anchor];
   const dates=[]; let d=new Date(anchor); const limit=new Date(today.getTime()+range*86400000);
   // Keep a bounded number of occurrences and include overdue anchor when relevant.
   for(let i=0;i<240 && d<=limit;i++){ if(d>=today || i===0) dates.push(new Date(d)); d=addInterval(d,unit,interval); }
   return dates;
 };
 const nextCalendarDate=row=>{
   const dates=calendarDates(row); if(!dates.length)return null;
   const todayTime=today.getTime();
   return dates.find(d=>d.getTime()>=todayTime)||dates[0];
 };
 const rhDate=row=>{
   const rh=rhFor(row), last=rh.latest, avg=rh.avgDaily, interval=Number(row.task.frequency_value||0);
   if(!last || !avg || avg<=0 || interval<=0) return null;
   const target=row.cfg?.target_rh!=null?Number(row.cfg.target_rh):last.rh+interval;
   if(target<=last.rh)return new Date();
   return new Date(last.time.getTime()+((target-last.rh)/avg)*86400000);
 };
 const dueDate=row=>isCalendar(row.task)?nextCalendarDate(row):row.task.frequency_type==='RUNNING_HOUR'?rhDate(row):null;
 const visible=()=>rows.filter(r=>(category==='ALL'||r.task.category===category)&&(unitFilter==='ALL'||String(r.eq.unit_id)===unitFilter)&&(equipmentFilter==='ALL'||String(r.eq.id)===equipmentFilter));
 const close=()=>{modal.classList.remove('show');modal.setAttribute('aria-hidden','true');};
 const openDetail=row=>{
   const cal=isCalendar(row.task), rh=rhFor(row), last=rh.latest, avg=rh.avgDaily;
   const target=row.cfg?.target_rh!=null?Number(row.cfg.target_rh):(last?last.rh+Number(row.task.frequency_value||0):null);
   const estimate=rhDate(row), status=statusFor(dueDate(row));
   modal.innerHTML=`<div class="pm-schedule-dialog pm-schedule-dialog-modern pm-schedule-dialog-v2"><div class="pm-dialog-head"><div><span class="pm-section-eyebrow">TASK SCHEDULE DETAIL</span><h3>${esc(row.task.task_title)}</h3><p>${esc(equipmentDisplayName(row.eq.equipment_name))}${equipmentSubLabel(row.eq.equipment_name)?` · ${esc(equipmentSubLabel(row.eq.equipment_name))}`:''} · ${esc(row.unit?.unit_name||'')}</p></div><button type="button" class="pm-dialog-close" data-close aria-label="Tutup">×</button></div>
   <div class="pm-schedule-detail-grid"><div><small>Task Code</small><b>${esc(row.task.task_code||'—')}</b></div><div><small>Kategori</small><b>${esc(row.task.category||'—')}</b></div><div><small>Frekuensi</small><b>${esc(freq(row.task))}</b></div><div><small>Metode Jadwal</small><b>${cal?'Calendar-Based':row.task.frequency_type==='RUNNING_HOUR'?'Running Hour-Based':'Condition Based'}</b></div></div>
   ${cal?`<section class="pm-date-setting"><div><span class="pm-section-eyebrow">CALENDAR SCHEDULING</span><h4>Pengaturan Starting Date</h4><p>Tanggal ini menjadi patokan jadwal pertama. Semua jadwal berikutnya otomatis mengikuti interval task.</p></div><form id="pmScheduleDateForm"><label for="pmFirstDueDate">Starting Date</label><input id="pmFirstDueDate" type="date" name="first_due_date" value="${esc(row.cfg?.first_due_date||row.cfg?.next_due_date||'')}" required><div class="pm-date-setting-actions"><button class="pm-action-secondary" type="button" data-cancel-date>Batal</button><button class="pm-action-primary" type="submit">Simpan & Hitung Ulang Jadwal</button></div></form><div class="pm-date-preview"><small>Interval</small><b>${esc(freq(row.task))}</b><small>Jadwal berikutnya</small><b>${esc(fmtDate(row.cfg?.next_due_date||row.cfg?.first_due_date))}</b></div></section>`:row.task.frequency_type==='RUNNING_HOUR'?`<section class="pm-rh-detail-v2"><div class="pm-rh-detail-heading"><span class="pm-section-eyebrow">RUNNING HOUR FORECAST</span><span class="pm-hcal-status ${status.key}">${status.label}</span></div><div class="pm-rh-detail-grid-v2"><article><small>Last RH Tercatat</small><b>${last?`${fmtNum(last.rh)} jam`:'Belum ada data RH'}</b><span>${last?last.time.toLocaleString('id-ID'):'Belum ada histori'}</span></article><article><small>Target RH Berikutnya</small><b>${target!==null?`${fmtNum(target)} jam`:'—'}</b><span>${row.cfg?.target_rh!=null?'Target tersimpan manual / siklus terakhir':'Target awal: Last RH + interval standar'}</span></article><article><small>Rata-rata Pemakaian</small><b>${avg!==null?`${fmtNum(avg)} jam/hari`:'Belum cukup data'}</b><span>Dari histori RH valid</span></article><article><small>Estimasi Tanggal PM</small><b>${estimate?estimate.toLocaleDateString('id-ID',{day:'2-digit',month:'long',year:'numeric'}):'Belum dapat dihitung'}</b><span>Berdasarkan rata-rata RH/hari</span></article></div><form id="pmTargetRhForm" class="pm-date-setting" style="margin-top:12px"><label for="pmTargetRhInput">Atur Target RH (jam)</label><input id="pmTargetRhInput" name="target_rh" type="number" min="0" step="0.01" value="${target!==null?esc(target):''}" required><div class="pm-date-setting-actions"><button class="pm-action-primary" type="submit">Simpan Target RH</button></div><small>Target tidak berubah saat monitoring RH diperbarui. Setelah PM Execution berhasil disubmit, target otomatis kembali ke RH selesai + interval standar.</small></form><p class="pm-schedule-note">Jika RH belum diperbarui, Last RH terakhir tetap digunakan. Estimasi hanya dihitung jika tersedia histori yang cukup dan valid.</p></section>`:`<section class="pm-date-setting"><h4>Condition Based</h4><p>Jadwal dilakukan berdasarkan hasil inspeksi atau kondisi equipment.</p></section>`}
   </div>`;
   modal.classList.add('show');modal.setAttribute('aria-hidden','false');modal.querySelector('[data-close]').onclick=close;modal.onclick=e=>{if(e.target===modal)close();};
   const form=modal.querySelector('#pmScheduleDateForm');if(form){modal.querySelector('[data-cancel-date]').onclick=close;form.onsubmit=async e=>{e.preventDefault();const value=new FormData(e.currentTarget).get('first_due_date');const {error}=await db.from('pm_assignment_schedule').upsert({assignment_id:row.a.id,first_due_date:value,next_due_date:value},{onConflict:'assignment_id'});if(error){alert(error.message);return;}close();refreshPmSchedule();};}
   const rhForm=modal.querySelector('#pmTargetRhForm');if(rhForm)rhForm.onsubmit=async e=>{e.preventDefault();const value=Number(new FormData(e.currentTarget).get('target_rh'));if(!Number.isFinite(value)||value<=0){alert('Target RH harus lebih besar dari 0.');return;}const {error}=await db.from('pm_assignment_schedule').upsert({assignment_id:row.a.id,target_rh:value,target_rh_source:'MANUAL',target_rh_updated_at:new Date().toISOString()},{onConflict:'assignment_id'});if(error){alert(error.message);return;}close();refreshPmSchedule();};
 };
 const render=()=>{
   const filtered=visible(), end=new Date(today.getTime()+range*86400000);
   const days=Array.from({length:range+1},(_,i)=>new Date(today.getTime()+i*86400000));
   const ticks=days.filter((d,i)=>i===0||i%7===0);
   const unitGroups=[...new Map(filtered.map(r=>[String(r.unit?.id||r.eq.unit_id||'unassigned'),{unit:r.unit,rows:filtered.filter(x=>String(x.unit?.id||x.eq.unit_id||'unassigned')===String(r.unit?.id||r.eq.unit_id||'unassigned'))}])).values()];
   const equipmentGroups=unitGroups.map(ug=>({...ug,equipmentGroups:[...new Map(ug.rows.map(r=>{
     const base=equipmentDisplayName(r.eq.equipment_name);
     const isPump=normalize(r.eq.equipment_name)==='pompa';
     const pumpType=isPump?(r.task.sub_equipment||r.task.sub_equipment_name||r.task.equipment_detail||'Jenis pompa belum diisi'):'';
     const displayName=isPump?`${base} — ${pumpType}`:base;
     return [displayName,{displayName,rows:ug.rows.filter(x=>{
       if(equipmentDisplayName(x.eq.equipment_name)!==base)return false;
       if(!isPump)return true;
       return (x.task.sub_equipment||x.task.sub_equipment_name||x.task.equipment_detail||'Jenis pompa belum diisi')===pumpType;
     })}];
   })).values()]}));
   const enriched=filtered.map(row=>({row,date:dueDate(row),status:statusFor(dueDate(row))}));
   const counts={overdue:0,due:0,upcoming:0,normal:0,unset:0};
   enriched.forEach(x=>counts[x.status.key]++);
   const datePct=date=>{if(!date)return null;const d=new Date(date);d.setHours(0,0,0,0);return Math.max(0,Math.min(100,(d-today)/(range*86400000)*100));};
   const marker=(row,date,status)=>{
     if(!date)return `<span class="pm-hcal-no-date">Belum dijadwalkan</span>`;
     const d=new Date(date);d.setHours(0,0,0,0);
     const overdue=d<today;
     const left=overdue?0:datePct(d);
     return `<button class="pm-hcal-marker ${status.key}" style="left:${left}%" data-assignment="${esc(row.a.id)}" title="${status.label} · ${esc(fmtDate(dateISO(d)))}"><i></i></button>`;
   };
   content.innerHTML=`<div class="pm-hcal-kpis">
     <article><small>Total Task</small><b>${filtered.length}</b></article>
     <article class="overdue"><small>Overdue</small><b>${counts.overdue}</b></article>
     <article class="due"><small>Due (≤ 14 hari)</small><b>${counts.due}</b></article>
     <article class="upcoming"><small>Upcoming (≤ 60 hari)</small><b>${counts.upcoming}</b></article>
     <article class="normal"><small>Normal</small><b>${counts.normal}</b></article>
   </div>
   <section class="pm-content-panel pm-hcal-panel"><div class="pm-hcal-toolbar"><div><span class="pm-section-eyebrow">PREVENTIVE MAINTENANCE / PLANNING</span><h3>PM Schedule Calendar</h3><p>Timeline horizontal berdasarkan equipment. Klik titik jadwal untuk melihat detail task.</p></div><div class="pm-horizon-control"><label for="pmHorizonSlider">Horizon</label><input id="pmHorizonSlider" type="range" min="30" max="180" step="30" value="${range}"><b>${range} hari</b><span>s/d ${new Date(today.getTime()+range*86400000).toLocaleDateString('id-ID',{day:'2-digit',month:'short',year:'numeric'})}</span><div class="pm-range-switch">${[30,60,90,120,150,180].map(n=>`<button data-range="${n}" class="${range===n?'active':''}">${n/30} bln</button>`).join('')}</div></div></div>
   <div class="pm-hcal-filters"><select id="pmScheduleUnit"><option value="ALL">Semua Unit</option>${units.map(u=>`<option value="${esc(u.id)}" ${String(u.id)===unitFilter?'selected':''}>${esc(u.unit_name)}</option>`).join('')}</select><select id="pmScheduleEquipment"><option value="ALL">Semua Equipment</option>${equipment.filter(e=>unitFilter==='ALL'||String(e.unit_id)===unitFilter).map(e=>`<option value="${esc(e.id)}" ${String(e.id)===equipmentFilter?'selected':''}>${esc(equipmentDisplayName(e.equipment_name))}${equipmentSubLabel(e.equipment_name)?` · ${esc(equipmentSubLabel(e.equipment_name))}`:''}</option>`).join('')}</select><select id="pmScheduleCategory"><option value="ALL">Semua Kategori</option><option value="IR" ${category==='IR'?'selected':''}>IR / Inspect</option><option value="TBM" ${category==='TBM'?'selected':''}>TBM</option><option value="CBM" ${category==='CBM'?'selected':''}>CBM</option></select></div>
   <div class="pm-hcal-legend"><span><i class="overdue"></i>Overdue</span><span><i class="due"></i>Due</span><span><i class="upcoming"></i>Upcoming</span><span><i class="normal"></i>Normal</span><span><i class="unset"></i>Belum dijadwalkan</span></div>
   <div class="pm-hcal-scroll"><div class="pm-hcal-board" style="--pm-hcal-days:${range+1}"><div class="pm-hcal-head"><div class="pm-hcal-equipment-col">EQUIPMENT / TASK</div><div class="pm-hcal-date-area">${ticks.map((d,i)=>`<span style="left:${((d-today)/(range*86400000))*100}%" class="${i===0?'today':''}">${i===0?'Hari ini':d.toLocaleDateString('id-ID',{day:'2-digit',month:'short'})}</span>`).join('')}</div></div>
   ${equipmentGroups.map((unitGroup,unitIndex)=>{
     const unitSummary={overdue:0,due:0,upcoming:0,normal:0,unset:0};
     unitGroup.rows.forEach(r=>unitSummary[statusFor(dueDate(r)).key]++);
     return `<section class="pm-hcal-unit-group">
       <button type="button" class="pm-hcal-unit-header" data-unit-toggle="${esc(unitGroup.unit?.id||unitIndex)}" aria-expanded="false">
         <span class="pm-hcal-chevron">▸</span><b>${esc(unitGroup.unit?.unit_name||'Unit belum ditentukan')}</b>
         <span class="pm-hcal-group-summary">${unitSummary.overdue>0?`<span class="pm-status-cell overdue"><small>Overdue</small><b>${unitSummary.overdue}</b></span>`:`<span class="pm-status-empty" aria-hidden="true"></span>`}${unitSummary.due>0?`<span class="pm-status-cell due"><small>Due</small><b>${unitSummary.due}</b></span>`:`<span class="pm-status-empty" aria-hidden="true"></span>`}${unitSummary.upcoming>0?`<span class="pm-status-cell upcoming"><small>Upcoming</small><b>${unitSummary.upcoming}</b></span>`:`<span class="pm-status-empty" aria-hidden="true"></span>`}${unitSummary.normal>0?`<span class="pm-status-cell normal"><small>Normal</small><b>${unitSummary.normal}</b></span>`:`<span class="pm-status-empty" aria-hidden="true"></span>`}${unitSummary.unset>0?`<span class="pm-status-cell unset"><small>Unscheduled</small><b>${unitSummary.unset}</b></span>`:`<span class="pm-status-empty" aria-hidden="true"></span>`}</span>
         <em>${unitGroup.rows.length} task · ${unitGroup.equipmentGroups.length} equipment</em>
       </button>
       <div class="pm-hcal-unit-body" hidden>
       ${unitGroup.equipmentGroups.map((group,eqIndex)=>{
         const summary={overdue:0,due:0,upcoming:0,normal:0,unset:0};
         group.rows.forEach(r=>summary[statusFor(dueDate(r)).key]++);
         const eqKey=`${unitIndex}-${eqIndex}`;
         return `<section class="pm-hcal-group">
           <button type="button" class="pm-hcal-group-label" data-equipment-toggle="${eqKey}" aria-expanded="false">
             <span class="pm-hcal-chevron">▸</span><span class="pm-hcal-group-name"><b>${esc(group.displayName)}</b></span>
             <span class="pm-hcal-group-summary">${summary.overdue>0?`<span class="pm-status-cell overdue"><small>Overdue</small><b>${summary.overdue}</b></span>`:`<span class="pm-status-empty" aria-hidden="true"></span>`}${summary.due>0?`<span class="pm-status-cell due"><small>Due</small><b>${summary.due}</b></span>`:`<span class="pm-status-empty" aria-hidden="true"></span>`}${summary.upcoming>0?`<span class="pm-status-cell upcoming"><small>Upcoming</small><b>${summary.upcoming}</b></span>`:`<span class="pm-status-empty" aria-hidden="true"></span>`}${summary.normal>0?`<span class="pm-status-cell normal"><small>Normal</small><b>${summary.normal}</b></span>`:`<span class="pm-status-empty" aria-hidden="true"></span>`}${summary.unset>0?`<span class="pm-status-cell unset"><small>Unscheduled</small><b>${summary.unset}</b></span>`:`<span class="pm-status-empty" aria-hidden="true"></span>`}</span><em>${group.rows.length} task</em>
           </button>
           <div class="pm-hcal-group-tasks" hidden>
             ${group.rows.map(row=>{
               const date=dueDate(row),status=statusFor(date),dates=isCalendar(row.task)?calendarDates(row):[date].filter(Boolean);
               const sub=equipmentSubLabel(row.eq.equipment_name)||row.task.sub_equipment||row.task.sub_equipment_name||'';
               return `<div class="pm-hcal-task-row"><div class="pm-hcal-task-label"><b>${esc(row.task.task_title)}</b><small>${sub?`${esc(sub)} · `:''}${esc(row.task.task_code||'')} · ${esc(row.task.category||'—')} · ${esc(freq(row.task))}</small><span class="pm-hcal-status ${status.key}">${status.label}</span>${isCalendar(row.task)?`<button type="button" class="pm-calendar-start-edit" data-open-assignment="${esc(row.a.id)}">Atur Starting Date</button>`:''}</div><div class="pm-hcal-track">${ticks.map(d=>`<i class="pm-hcal-gridline" style="left:${(d-today)/(range*86400000)*100}%"></i>`).join('')}${dates.map(dt=>marker(row,dt,status)).join('')}</div></div>`;
             }).join('')}
           </div>
         </section>`;
       }).join('')}
       </div>
     </section>`;
   }).join('')||'<div class="pm-empty">Tidak ada task sesuai filter.</div>'}
   </div></div><div class="pm-hcal-foot">RH-Based menggunakan Last RH terakhir dan rata-rata kenaikan RH per hari kalender dari histori yang valid. Starting Date hanya berlaku untuk Calendar-Based.</div></section>`;
   content.querySelector('[data-pm-tab="execution"]')?.addEventListener('click',()=>import('./pm_execution.js').then(m=>m.refreshPmExecution()));
   content.querySelector('[data-pm-tab="tasks"]')?.addEventListener('click',()=>import('./pm_task_management.js').then(m=>m.refreshPmTaskManagement()));
   content.querySelectorAll('[data-range]').forEach(b=>b.onclick=()=>{range=Number(b.dataset.range);render();});
   const horizon=content.querySelector('#pmHorizonSlider');if(horizon)horizon.onchange=e=>{range=Number(e.target.value);render();};
   content.querySelectorAll('[data-unit-toggle]').forEach(b=>b.onclick=()=>{const body=b.nextElementSibling,open=body.hidden;body.hidden=!open;b.setAttribute('aria-expanded',String(open));b.querySelector('.pm-hcal-chevron').textContent=open?'▾':'▸';});
   content.querySelectorAll('[data-equipment-toggle]').forEach(b=>b.onclick=()=>{const section=b.closest('.pm-hcal-group'),body=section.querySelector('.pm-hcal-group-tasks'),open=body.hidden;body.hidden=!open;section.classList.toggle('is-open',open);b.setAttribute('aria-expanded',String(open));b.querySelector('.pm-hcal-chevron').textContent=open?'▾':'▸';});
   content.querySelector('#pmScheduleUnit').onchange=e=>{unitFilter=e.target.value;equipmentFilter='ALL';render();};
   content.querySelector('#pmScheduleEquipment').onchange=e=>{equipmentFilter=e.target.value;render();};
   content.querySelector('#pmScheduleCategory').onchange=e=>{category=e.target.value;render();};
   content.querySelectorAll('[data-assignment]').forEach(b=>b.onclick=()=>{const row=rows.find(r=>String(r.a.id)===b.dataset.assignment);if(row)openDetail(row);});
   content.querySelectorAll('[data-open-assignment]').forEach(b=>b.onclick=e=>{e.stopPropagation();const row=rows.find(r=>String(r.a.id)===b.dataset.openAssignment);if(row)openDetail(row);});
 };
 render();
}
