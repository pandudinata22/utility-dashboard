import {mount,S,page,badge,fmtNum,esc} from './pm_config.js';
export async function refresh_pm_dashboard(){await mount(root=>{
 const s=S.schedule;
 const count=k=>s.filter(x=>String(x.status||'').toUpperCase()===k).length;
 const month=new Date();
 const monthStart=new Date(month.getFullYear(),month.getMonth(),1).toISOString().slice(0,10);
 const monthEnd=new Date(month.getFullYear(),month.getMonth()+1,0).toISOString().slice(0,10);
 const dueInPeriod=s.filter(x=>x.schedule_type==='CALENDAR' ? x.due_date>=monthStart&&x.due_date<=monthEnd : x.schedule_type==='RUNNING_HOUR' ? x.estimated_due_date>=monthStart&&x.estimated_due_date<=monthEnd : false);
 const punctualExecutionIds=new Set(S.executions.filter(x=>String(x.punctuality||'').toUpperCase()==='ON_TIME').map(x=>x.id));
 const completed=dueInPeriod.filter(x=>x.completed_execution_id&&punctualExecutionIds.has(x.completed_execution_id)).length;
 const compliance=dueInPeriod.length?Math.round(completed/dueInPeriod.length*100):null;
 const rank={OVERDUE:0,DUE:1,DATA_UNAVAILABLE:2,UPCOMING:3};
 const priority=s.filter(x=>Object.hasOwn(rank,String(x.status||'').toUpperCase())).sort((a,b)=>rank[String(a.status).toUpperCase()]-rank[String(b.status).toUpperCase()]);
 const categories=[...new Set(s.map(x=>x.category).filter(Boolean))];
 const cats=categories.map(category=>{
   const rows=s.filter(x=>x.category===category);
   const worst=['OVERDUE','DUE','UPCOMING','DATA_UNAVAILABLE','NORMAL','COMPLETED','INACTIVE'].find(k=>rows.some(x=>String(x.status||'').toUpperCase()===k))||'NORMAL';
   return {name:category,rows,worst,equipment:new Set(rows.map(x=>x.equipment_id)).size,
     overdue:rows.filter(x=>x.status==='OVERDUE').length,due:rows.filter(x=>x.status==='DUE').length,
     upcoming:rows.filter(x=>x.status==='UPCOMING').length,completed:rows.filter(x=>x.status==='COMPLETED').length};
 });
 // Group latest RH cards by equipment category and keep a stable, readable order.
 const rhGroups=[
  {key:'COMPRESSOR',label:'Air Compressor',icon:'◉'},
  {key:'N2',label:'Nitrogen Generator',icon:'◈'}
 ].map(g=>({...g,items:S.rh.filter(x=>{
   const n=String(x.equipment_name||'').toLowerCase();
   return g.key==='COMPRESSOR'?n.includes('compressor'):n.includes('n2')||n.includes('nitrogen');
  }).sort((a,b)=>String(a.equipment_name).localeCompare(String(b.equipment_name),'id'))})).filter(g=>g.items.length);
 const rhOther=S.rh.filter(x=>!rhGroups.some(g=>g.items.includes(x)));
 if(rhOther.length)rhGroups.push({label:'Equipment Lainnya',icon:'◌',items:rhOther});
 const attention=priority.slice(0,6);
 const conclusion=count('OVERDUE')?`Ada ${count('OVERDUE')} pekerjaan melewati due date. Prioritaskan penyelesaian pekerjaan overdue.`:
   count('DUE')?`Ada ${count('DUE')} pekerjaan jatuh tempo hari ini. Segera lakukan eksekusi PM.`:
   count('UPCOMING')?`Tidak ada pekerjaan Due atau Overdue. ${count('UPCOMING')} pekerjaan sudah masuk window Upcoming dan perlu disiapkan.`:
   count('DATA_UNAVAILABLE')?`${count('DATA_UNAVAILABLE')} jadwal belum dapat dinilai karena data Running Hour tidak tersedia atau tidak valid.`:
   'Tidak ada pekerjaan yang membutuhkan tindakan segera berdasarkan jadwal aktif.';
 page(root,'Preventive Maintenance','Ringkasan kondisi, kesiapan equipment, dan pekerjaan yang perlu ditindaklanjuti.',`
 <section class="pmx-filterline"><span>Periode</span><select id="pmPeriod"><option value="month">Bulan ini</option><option value="all">Semua jadwal aktif</option></select><span class="pmx-updated">Status diperbarui dari database PM</span></section>
 <section class="pmx-kpis">
  <article class="pmx-kpi pmx-kpi-primary"><small>PM Compliance · Bulan ini</small><strong>${compliance===null?'N/A':compliance+'%'}</strong><span>${compliance===null?'Belum ada occurrence jatuh tempo':`${completed} dari ${dueInPeriod.length} jadwal selesai tepat waktu`}</span></article>
  <article class="pmx-kpi"><small>Overdue</small><strong class="danger">${count('OVERDUE')}</strong><span>Lewat target penyelesaian</span></article>
  <article class="pmx-kpi"><small>Due</small><strong class="warn">${count('DUE')}</strong><span>Jatuh tempo hari ini</span></article>
  <article class="pmx-kpi"><small>Upcoming</small><strong>${count('UPCOMING')}</strong><span>Perlu persiapan maintenance</span></article>
  <article class="pmx-kpi"><small>Completed</small><strong class="success">${count('COMPLETED')}</strong><span>Occurrence telah selesai</span></article>
 </section>
 <section class="pmx-conclusion ${count('OVERDUE')?'is-critical':count('DUE')?'is-due':'is-calm'}"><div class="pmx-conclusion-icon">${count('OVERDUE')?'!':count('DUE')?'◷':'✓'}</div><div><small>KESIMPULAN KONDISI PM</small><h3>${conclusion}</h3><p>${count('DATA_UNAVAILABLE')?`${count('DATA_UNAVAILABLE')} jadwal membutuhkan validasi data RH.`:'Kesimpulan berdasarkan occurrence aktif dan status aktual dari database.'}</p></div></section>
 <section class="pmx-panel pmx-rh-panel"><div class="pmx-panel-head"><div><h3>Running Hour Monitoring</h3><p>Nilai RH terbaru dikelompokkan berdasarkan jenis equipment.</p></div><button class="pmx-text-btn" data-pm-page="pm-schedule">Buka Schedule →</button></div>
 ${rhGroups.length?rhGroups.map(g=>`<div class="pmx-rh-group"><div class="pmx-rh-group-title"><span>${g.icon}</span><b>${esc(g.label)}</b><small>${g.items.length} unit</small></div><div class="pmx-rh-grid">${g.items.map(x=>{const next=S.schedule.filter(z=>z.equipment_id===x.equipment_id&&z.schedule_type==='RUNNING_HOUR'&&!['COMPLETED','INACTIVE'].includes(String(z.status||'').toUpperCase())&&Number(z.due_rh)>Number(x.current_rh)).sort((a,b)=>Number(a.due_rh)-Number(b.due_rh))[0];const remaining=next?Math.max(0,Number(next.due_rh)-Number(x.current_rh)):null;return `<article class="pmx-rh-card"><div class="pmx-rh-card-top"><b>${esc(x.equipment_name)}</b><span class="pmx-rh-live ${x.rh_is_valid?'good':'bad'}"><i></i>${x.rh_is_valid?'Data valid':'Data tidak valid'}</span></div><strong>${fmtNum(x.current_rh)} <small>H</small></strong><small class="pmx-rh-update">Update · ${x.rh_recorded_at?new Date(x.rh_recorded_at).toLocaleString('id-ID',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}):'Belum tersedia'}</small><div class="pmx-rh-next">${next?`<span class="pmx-rh-next-arrow">↳</span><div><small>RH PM berikutnya</small><b>${esc(next.task_title||'PM Task')}</b><span>Target ${fmtNum(next.due_rh)} H <i>·</i> sisa ${fmtNum(remaining)} H</span></div>`:`<span class="pmx-rh-next-arrow">↳</span><div><small>RH PM berikutnya</small><b>Belum ada jadwal berikutnya</b></div>`}</div></article>`}).join('')}</div></div>`).join(''):'<div class="pmx-empty">Belum ada data Running Hour.</div>'}</section>
 <section class="pmx-panel pmx-dashboard-section"><article><div class="pmx-panel-head"><div><h3>Priority Attention</h3><p>Fokus tindakan berdasarkan tingkat urgensi.</p></div><button class="pmx-text-btn" data-pm-page="pm-schedule">Lihat semua →</button></div>
 <div class="pmx-priority-summary"><div><b class="danger">${count('OVERDUE')}</b><small>Overdue</small></div><div><b class="warn">${count('DUE')}</b><small>Due</small></div><div><b>${count('UPCOMING')}</b><small>Upcoming</small></div><div><b class="purple">${count('DATA_UNAVAILABLE')}</b><small>Data issue</small></div></div>
 <div class="pmx-priority-list">${attention.map(x=>`<div class="pmx-priority-item"><div class="pmx-priority-mark ${String(x.status||'').toLowerCase()}"></div><div class="pmx-priority-main"><b>${esc(x.task_title||'PM Task')}</b><span>${esc(x.equipment_name||'Equipment')} ${x.sub_equipment?'· '+esc(x.sub_equipment):''}</span><small>${x.schedule_type==='RUNNING_HOUR'?`Target ${fmtNum(x.due_rh)} H · RH saat ini ${fmtNum(x.current_rh)} H`: `Due ${x.due_date?new Date(x.due_date+'T00:00:00').toLocaleDateString('id-ID',{day:'2-digit',month:'short',year:'numeric'}):'—'}`}</small></div><div>${badge(x.status)}</div></div>`).join('')||'<div class="pmx-empty pmx-empty-success">Tidak ada pekerjaan prioritas saat ini. Semua jadwal berada dalam kondisi terkendali.</div>'}</div></article></section>
 <section class="pmx-panel pmx-dashboard-section"><div class="pmx-panel-head"><div><h3>Equipment Overview</h3><p>Ringkasan kondisi jadwal di setiap kategori equipment.</p></div></div><div class="pmx-equipment-overview pmx-equipment-grid">${cats.map(c=>{const total=c.rows.length;const active=c.rows.filter(x=>!['COMPLETED','INACTIVE'].includes(String(x.status||'').toUpperCase())).length;const pct=total?Math.round(c.completed/total*100):0;return `<div class="pmx-equipment-card"><div class="pmx-equipment-head"><div><b>${esc(c.name)}</b><small>${c.equipment} equipment · ${total} jadwal</small></div>${badge(c.worst)}</div><div class="pmx-equipment-metrics"><span><b class="danger">${c.overdue}</b> Overdue</span><span><b class="warn">${c.due}</b> Due</span><span><b>${c.upcoming}</b> Upcoming</span><span><b class="success">${c.completed}</b> Done</span></div><div class="pmx-equipment-progress"><i style="width:${pct}%"></i></div><small class="pmx-equipment-foot">${pct}% occurrence selesai · ${active} jadwal aktif/belum selesai</small></div>`}).join('')||'<div class="pmx-empty">Belum ada equipment aktif.</div>'}</div></section>`);
 root.querySelectorAll('[data-pm-page]').forEach(b=>b.addEventListener('click',()=>window.dispatchEvent(new CustomEvent('pm:navigate',{detail:b.dataset.pmPage}))));
 root.querySelector('#pmPeriod')?.addEventListener('change',e=>{const label=root.querySelector('.pmx-kpi-primary small');if(label)label.textContent=e.target.value==='all'?'PM Compliance · Semua jadwal aktif':'PM Compliance · Bulan ini';});
 });}
