import {mount,S,page,badge,fmtNum,esc} from './pm_config.js';

export async function refresh_pm_dashboard(){
 await mount(root=>{
  const s=S.schedule;
  const upper=x=>String(x||'').toUpperCase();
  const count=k=>s.filter(x=>upper(x.status)===k).length;
  const today=new Date();
  const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const monthStart=iso(new Date(today.getFullYear(),today.getMonth(),1));
  const monthEnd=iso(new Date(today.getFullYear(),today.getMonth()+1,0));
  const dueDate=x=>x.schedule_type==='CALENDAR'?x.due_date:(x.estimated_due_date||null);
  const periodRows=period=>period==='all'?s.filter(x=>!['INACTIVE'].includes(upper(x.status))):s.filter(x=>{const d=dueDate(x);return d&&d>=monthStart&&d<=monthEnd;});
  const punctualExecutionIds=new Set(S.executions.filter(x=>upper(x.punctuality)==='ON_TIME').map(x=>x.id));
  const calcCompliance=rows=>{
   const completed=rows.filter(x=>x.completed_execution_id&&punctualExecutionIds.has(x.completed_execution_id)).length;
   return {completed,total:rows.length,value:rows.length?Math.round(completed/rows.length*100):null};
  };
  const categories=[...new Set(s.map(x=>x.category).filter(Boolean))].sort((a,b)=>String(a).localeCompare(String(b),'id'));
  const cats=categories.map(category=>{
   const rows=s.filter(x=>x.category===category),total=rows.length;
   const completed=rows.filter(x=>upper(x.status)==='COMPLETED').length;
   const worst=['OVERDUE','DUE','UPCOMING','DATA_UNAVAILABLE','NORMAL','COMPLETED','INACTIVE'].find(k=>rows.some(x=>upper(x.status)===k))||'NORMAL';
   return {name:category,total,equipment:new Set(rows.map(x=>x.equipment_id)).size,worst,
    overdue:rows.filter(x=>upper(x.status)==='OVERDUE').length,due:rows.filter(x=>upper(x.status)==='DUE').length,
    upcoming:rows.filter(x=>upper(x.status)==='UPCOMING').length,completed};
  });
  const groupCounts=['A','B','C'].map(group=>({name:`Group ${group}`,total:s.filter(x=>upper(x.pic_group)===group).length,overdue:s.filter(x=>upper(x.pic_group)===group&&upper(x.status)==='OVERDUE').length}));
  const statusRows=[['Overdue',count('OVERDUE'),'overdue'],['Due',count('DUE'),'due'],['Upcoming',count('UPCOMING'),'upcoming'],['Completed',count('COMPLETED'),'completed'],['Normal',count('NORMAL'),'normal']];
  const totalActive=s.filter(x=>!['INACTIVE'].includes(upper(x.status))).length;
  const rhGroups=[{key:'COMPRESSOR',label:'Air Compressor',icon:'◉'},{key:'N2',label:'Nitrogen Generator',icon:'◈'}]
   .map(g=>({...g,items:S.rh.filter(x=>{const n=String(x.equipment_name||'').toLowerCase();return g.key==='COMPRESSOR'?n.includes('compressor'):n.includes('n2')||n.includes('nitrogen');}).sort((a,b)=>String(a.equipment_name).localeCompare(String(b.equipment_name),'id'))})).filter(g=>g.items.length);
  const rhOther=S.rh.filter(x=>!rhGroups.some(g=>g.items.includes(x)));
  if(rhOther.length)rhGroups.push({label:'Equipment Lainnya',icon:'◌',items:rhOther});
  const rank={OVERDUE:0,DUE:1,DATA_UNAVAILABLE:2,UPCOMING:3};
  const priority=s.filter(x=>Object.hasOwn(rank,upper(x.status))).sort((a,b)=>rank[upper(a.status)]-rank[upper(b.status)]).slice(0,8);
  const conclusion=count('OVERDUE')?`Ada ${count('OVERDUE')} pekerjaan melewati due date. Prioritaskan penyelesaian pekerjaan overdue.`:count('DUE')?`Ada ${count('DUE')} pekerjaan jatuh tempo hari ini. Segera lakukan eksekusi PM.`:count('DATA_UNAVAILABLE')?`${count('DATA_UNAVAILABLE')} jadwal membutuhkan validasi data Running Hour.`:count('UPCOMING')?`${count('UPCOMING')} pekerjaan masuk window Upcoming dan perlu disiapkan.`:'Tidak ada pekerjaan yang membutuhkan tindakan segera berdasarkan jadwal aktif.';
  const initial=calcCompliance(periodRows('month'));
  page(root,'Preventive Maintenance','Control tower untuk status pekerjaan, kesiapan equipment, dan proyeksi service.',`
   <section class="pmx-filterline"><div><b>PM PERFORMANCE OVERVIEW</b><span class="pmx-updated"> · Data dari database PM</span></div><label>Periode compliance <select id="pmPeriod"><option value="month">Bulan ini</option><option value="all">Semua jadwal aktif</option></select></label></section>
   <section class="pmx-kpis pmx-dashboard-kpis">
    <article class="pmx-kpi pmx-kpi-primary"><small id="pmComplianceLabel">PM Compliance · Bulan ini</small><strong id="pmComplianceValue">${initial.value===null?'N/A':initial.value+'%'}</strong><span id="pmComplianceDetail">${initial.value===null?'Belum ada jadwal pada periode':`${initial.completed} dari ${initial.total} jadwal selesai tepat waktu`}</span></article>
    <article class="pmx-kpi"><small>Overdue</small><strong class="danger">${count('OVERDUE')}</strong><span>Melewati due date</span></article>
    <article class="pmx-kpi"><small>Due Today</small><strong class="warn">${count('DUE')}</strong><span>Jatuh tempo hari ini</span></article>
    <article class="pmx-kpi"><small>Upcoming</small><strong>${count('UPCOMING')}</strong><span>Perlu dipersiapkan</span></article>
    <article class="pmx-kpi"><small>Completed</small><strong class="success">${count('COMPLETED')}</strong><span>Occurrence selesai</span></article>
    <article class="pmx-kpi"><small>Equipment</small><strong>${new Set(s.map(x=>x.equipment_id)).size}</strong><span>${totalActive} jadwal aktif</span></article>
   </section>
   <section class="pmx-conclusion ${count('OVERDUE')?'is-critical':count('DUE')?'is-due':'is-calm'}"><div class="pmx-conclusion-icon">${count('OVERDUE')?'!':count('DUE')?'◷':'✓'}</div><div><small>PM ACTION SUMMARY</small><h3>${conclusion}</h3><p>${count('DATA_UNAVAILABLE')?`${count('DATA_UNAVAILABLE')} jadwal belum dapat dinilai karena data RH tidak tersedia atau tidak valid.`:'Ringkasan berdasarkan occurrence aktif dan status aktual dari database.'}</p></div></section>
   <section class="pmx-dashboard-chart-grid">
    <article class="pmx-panel"><div class="pmx-panel-head"><div><h3>PM Schedule by Status</h3><p>Distribusi seluruh occurrence berdasarkan status.</p></div></div><div class="pmx-status-chart">${statusRows.map(([name,value,key])=>`<div class="pmx-status-chart-row"><span>${name}</span><div><i class="${key}" style="width:${totalActive?value/totalActive*100:0}%"></i></div><b>${value}</b></div>`).join('')}</div></article>
    <article class="pmx-panel"><div class="pmx-panel-head"><div><h3>Workload by PIC Group</h3><p>Jumlah jadwal dan overdue per group.</p></div></div><div class="pmx-group-chart">${groupCounts.map(g=>`<div class="pmx-group-chart-row"><span>${g.name}</span><div><i style="width:${Math.max(0,g.total/(Math.max(1,...groupCounts.map(x=>x.total)))*100)}%"></i><em style="width:${g.total?g.overdue/g.total*100:0}%"></em></div><b>${g.total}</b><small>${g.overdue} overdue</small></div>`).join('')||'<div class="pmx-empty">Belum ada distribusi PIC Group.</div>'}</div></article>
   </section>
   <section class="pmx-panel pmx-dashboard-section"><div class="pmx-panel-head"><div><h3>PM by Equipment Category</h3><p>Perbandingan jumlah jadwal dan status pada setiap kategori equipment.</p></div><button class="pmx-text-btn" data-pm-page="pm-schedule">Buka Schedule →</button></div><div class="pmx-category-chart">${cats.map(c=>`<div class="pmx-category-row"><div class="pmx-category-label"><b>${esc(c.name)}</b><small>${c.equipment} equipment · ${c.total} jadwal</small></div><div class="pmx-category-stack" title="${c.overdue} overdue, ${c.due} due, ${c.upcoming} upcoming, ${c.completed} completed"><i class="overdue" style="width:${c.total?c.overdue/c.total*100:0}%"></i><i class="due" style="width:${c.total?c.due/c.total*100:0}%"></i><i class="upcoming" style="width:${c.total?c.upcoming/c.total*100:0}%"></i><i class="completed" style="width:${c.total?c.completed/c.total*100:0}%"></i></div><b>${c.total}</b></div>`).join('')||'<div class="pmx-empty">Belum ada kategori equipment.</div>'}</div><div class="pmx-chart-legend"><span><i class="overdue"></i>Overdue</span><span><i class="due"></i>Due</span><span><i class="upcoming"></i>Upcoming</span><span><i class="completed"></i>Completed</span></div></section>
   <section class="pmx-panel pmx-rh-panel"><div class="pmx-panel-head"><div><h3>Running Hour Monitoring</h3><p>RH terbaru, validitas data, dan target service berikutnya.</p></div><button class="pmx-text-btn" data-pm-page="pm-schedule">Buka Schedule →</button></div>
   ${rhGroups.length?rhGroups.map(g=>`<div class="pmx-rh-group"><div class="pmx-rh-group-title"><span>${g.icon}</span><b>${esc(g.label)}</b><small>${g.items.length} unit</small></div><div class="pmx-rh-grid">${g.items.map(x=>{const next=s.filter(z=>z.equipment_id===x.equipment_id&&z.schedule_type==='RUNNING_HOUR'&&!['COMPLETED','INACTIVE'].includes(upper(z.status))&&Number(z.due_rh)>Number(x.current_rh)).sort((a,b)=>Number(a.due_rh)-Number(b.due_rh))[0];const remaining=next?Math.max(0,Number(next.due_rh)-Number(x.current_rh)):null;return `<article class="pmx-rh-card"><div class="pmx-rh-card-top"><b>${esc(x.equipment_name)}</b><span class="pmx-rh-live ${x.rh_is_valid?'good':'bad'}"><i></i>${x.rh_is_valid?'Data valid':'Data tidak valid'}</span></div><strong>${fmtNum(x.current_rh)} <small>H</small></strong><small class="pmx-rh-update">Update · ${x.rh_recorded_at?new Date(x.rh_recorded_at).toLocaleString('id-ID',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}):'Belum tersedia'}</small><div class="pmx-rh-next">${next?`<span class="pmx-rh-next-arrow">↳</span><div><small>RH PM berikutnya</small><b>${esc(next.task_title||'PM Task')}</b><span>Target ${fmtNum(next.due_rh)} H <i>·</i> sisa ${fmtNum(remaining)} H</span></div>`:`<span class="pmx-rh-next-arrow">↳</span><div><small>RH PM berikutnya</small><b>Belum ada jadwal berikutnya</b></div>`}</div></article>`}).join('')}</div></div>`).join(''):'<div class="pmx-empty">Belum ada data Running Hour.</div>'}</section>
   <section class="pmx-panel pmx-dashboard-section"><div class="pmx-panel-head"><div><h3>Priority Attention</h3><p>Daftar pekerjaan dengan urgensi tertinggi untuk segera ditindaklanjuti.</p></div><button class="pmx-text-btn" data-pm-page="pm-schedule">Lihat semua →</button></div><div class="pmx-priority-summary"><div><b class="danger">${count('OVERDUE')}</b><small>Overdue</small></div><div><b class="warn">${count('DUE')}</b><small>Due</small></div><div><b>${count('UPCOMING')}</b><small>Upcoming</small></div><div><b class="purple">${count('DATA_UNAVAILABLE')}</b><small>Data issue</small></div></div><div class="pmx-priority-list">${priority.map(x=>`<div class="pmx-priority-item"><div class="pmx-priority-mark ${String(x.status||'').toLowerCase()}" ></div><div class="pmx-priority-main"><b>${esc(x.task_title||'PM Task')}</b><span>${esc(x.equipment_name||'Equipment')} ${x.sub_equipment?'· '+esc(x.sub_equipment):''}</span><small>${x.schedule_type==='RUNNING_HOUR'?`Target ${fmtNum(x.due_rh)} H · RH saat ini ${fmtNum(x.current_rh)} H`:`Due ${x.due_date?new Date(x.due_date+'T00:00:00').toLocaleDateString('id-ID',{day:'2-digit',month:'short',year:'numeric'}):'—'}`}</small></div><div>${badge(x.status)}</div></div>`).join('')||'<div class="pmx-empty pmx-empty-success">Tidak ada pekerjaan prioritas saat ini.</div>'}</div></section>
  `);
  root.querySelectorAll('[data-pm-page]').forEach(b=>b.addEventListener('click',()=>window.dispatchEvent(new CustomEvent('pm:navigate',{detail:b.dataset.pmPage}))));
  root.querySelector('#pmPeriod')?.addEventListener('change',e=>{const rows=periodRows(e.target.value),v=calcCompliance(rows);root.querySelector('#pmComplianceLabel').textContent=e.target.value==='all'?'PM Compliance · Semua jadwal aktif':'PM Compliance · Bulan ini';root.querySelector('#pmComplianceValue').textContent=v.value===null?'N/A':v.value+'%';root.querySelector('#pmComplianceDetail').textContent=v.value===null?'Belum ada jadwal pada periode':`${v.completed} dari ${v.total} jadwal selesai tepat waktu`;});
 });
}
