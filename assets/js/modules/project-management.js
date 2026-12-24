import { getClient } from '../services/supabase-client.js';

const PROJECT_STATUS = ['PLANNED', 'IN PROGRESS', 'ON HOLD', 'COMPLETED', 'DELAYED'];
const TASK_STATUS = ['NOT STARTED', 'IN PROGRESS', 'ON HOLD', 'COMPLETED'];
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dateText = value => value ? new Date(`${value}T00:00:00`).toLocaleDateString('id-ID',{day:'2-digit',month:'short',year:'numeric'}) : '—';
const today = () => new Date().toISOString().slice(0,10);
let projects = [];
let selectedProjectId = null;
let timelineMode = 'month';
let timelinePage = 1;
let projectListPage = 1;
const PAGE_SIZE = 10;
let modalTasks = [];
// Project Timeline starts collapsed to keep the Gantt view compact.
const expandedProjectIds = new Set();

function progressOf(project) {
  const tasks = project.project_tasks || [];
  if (!tasks.length) return 0;
  return Math.round(tasks.reduce((sum,t)=>sum + Number(t.progress || (t.status === 'COMPLETED' ? 100 : 0)),0) / tasks.length);
}
function statusLabel(status) { return ({'PLANNED':'Planned','IN PROGRESS':'In Progress','ON HOLD':'On Hold','COMPLETED':'Completed','DELAYED':'Delayed'})[status] || status; }
function ensureLayout(root) {
  if (root.querySelector('.pm-wrap')) return;
  root.innerHTML = `
    <div class="pm-wrap">
      <section class="pm-hero"><div><span class="pm-eyebrow">UTILITY ENGINEERING WORKSPACE</span><h2>Project Management</h2><p>Rencanakan pekerjaan, pantau progres, dan kendalikan timeline proyek Utility dalam satu tempat.</p></div><button class="pm-primary" id="pmAddProject">＋ Add New Project</button></section>
      <section class="pm-kpis" id="pmKpis"></section>
      <section class="pm-panel"><div class="pm-section-head"><div><h3>Project Timeline</h3><p>Visualisasi jadwal proyek dan sub-pekerjaan dalam Gantt Chart.</p></div><div class="pm-toolbar"><div class="pm-expand-switch"><button type="button" id="pmExpandAll">Expand All</button><button type="button" id="pmCollapseAll">Collapse All</button></div><div class="pm-view-switch"><button data-view="day">Day</button><button data-view="week">Week</button><button data-view="month" class="active">Month</button><button data-view="quarter">Quarter</button></div></div></div><div id="pmGantt" class="pm-gantt-wrap"></div></section>
      <section class="pm-panel"><div class="pm-section-head"><div><h3>Project List</h3><p>Pilih project untuk melihat detail dan mengelola sub-pekerjaan.</p></div><input id="pmSearch" class="pm-search" placeholder="Cari nama project..."></div><div id="pmProjectList"></div></section>
      <section class="pm-panel" id="pmDetailPanel"><div id="pmProjectDetail"><div class="pm-empty">Pilih project untuk melihat detail pekerjaan.</div></div></section>
    </div>
    <div class="pm-modal-backdrop" id="pmModal" aria-hidden="true"><div class="pm-modal" role="dialog" aria-modal="true" aria-labelledby="pmModalTitle"><div class="pm-modal-head"><div><span class="pm-eyebrow">PROJECT SETUP</span><h2 id="pmModalTitle">Add New Project</h2><p>Isi informasi proyek dan tambahkan sub-pekerjaan. Sub-pekerjaan juga dapat ditambahkan nanti.</p></div><button class="pm-close" id="pmCloseModal" aria-label="Tutup">×</button></div><form id="pmProjectForm"><div class="pm-form-body"><section class="pm-form-section"><h3>01 · Informasi Project</h3><div class="pm-form-grid"><label class="pm-field pm-full">Judul Project *<input name="title" required maxlength="180" placeholder="Contoh: Upgrade Pompa Sibel 5.5 HP untuk Sumur 100 m"></label><label class="pm-field pm-full">Deskripsi Project<textarea name="description" rows="3" placeholder="Jelaskan tujuan dan ruang lingkup project..."></textarea></label><label class="pm-field pm-full">Notes / No. MO / PR / PO<textarea name="notes" rows="2" placeholder="Contoh: MO 24001234 / PR / PO / catatan project..."></textarea></label><label class="pm-field">Tanggal Mulai *<input name="start_date" type="date" required></label><label class="pm-field">Target Selesai *<input name="target_end_date" type="date" required></label></div></section><section class="pm-form-section"><div class="pm-subtask-head"><div><h3>02 · Sub-pekerjaan</h3><p>Tambahkan tahapan pekerjaan dan jadwalnya. Bagian ini boleh dikosongkan.</p></div><button type="button" class="pm-secondary" id="pmAddTask">＋ Tambah Sub-pekerjaan</button></div><div id="pmModalTasks"></div></section></div><div class="pm-modal-foot"><span id="pmFormMessage">Project dapat dilengkapi kembali setelah disimpan.</span><div><button type="button" class="pm-secondary" id="pmCancelModal">Batal</button><button type="submit" class="pm-primary" id="pmSaveProject">Simpan Project</button></div></div></form></div></div>`;
  root.querySelectorAll('[data-view]').forEach(btn=>btn.addEventListener('click',()=>{timelineMode=btn.dataset.view;root.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b===btn));renderGantt(root);}));
  root.querySelector('#pmAddProject').addEventListener('click',openModal);
  root.querySelector('#pmExpandAll').addEventListener('click',()=>{projects.forEach(p=>expandedProjectIds.add(String(p.id)));renderGantt(root);});
  root.querySelector('#pmCollapseAll').addEventListener('click',()=>{expandedProjectIds.clear();renderGantt(root);});
  root.querySelector('#pmGantt').addEventListener('click',e=>{const toggle=e.target.closest('[data-gantt-toggle]');if(!toggle)return;const id=String(toggle.dataset.ganttToggle);if(expandedProjectIds.has(id))expandedProjectIds.delete(id);else expandedProjectIds.add(id);renderGantt(root);});
  root.querySelector('#pmCloseModal').addEventListener('click',closeModal);
  root.querySelector('#pmCancelModal').addEventListener('click',closeModal);
  root.querySelector('#pmAddTask').addEventListener('click',()=>{modalTasks.push({title:'',start_date:'',end_date:'',status:'NOT STARTED'});renderModalTasks(root);});
  root.querySelector('#pmProjectForm').addEventListener('submit',saveProject);
  root.querySelector('#pmSearch').addEventListener('input',()=>{projectListPage=1;renderProjectList(root);});
  root.querySelector('#pmModalTasks').addEventListener('click',e=>{const btn=e.target.closest('[data-remove-task]');if(btn){modalTasks.splice(Number(btn.dataset.removeTask),1);renderModalTasks(root);}});
  root.querySelector('#pmModalTasks').addEventListener('input',updateModalTask);
  root.querySelector('#pmModalTasks').addEventListener('change',updateModalTask);
  root.querySelector('#pmProjectList').addEventListener('click',e=>{
    const pageBtn=e.target.closest('[data-project-page]');
    if(pageBtn){projectListPage=Number(pageBtn.dataset.projectPage)||1;renderProjectList(root);return;}
    const btn=e.target.closest('[data-project-id]');if(btn){selectedProjectId=btn.dataset.projectId;renderAll(root);}
  });
  root.querySelector('#pmGantt').addEventListener('click',e=>{
    const pageBtn=e.target.closest('[data-timeline-page]');
    if(pageBtn){timelinePage=Number(pageBtn.dataset.timelinePage)||1;renderGantt(root);}
  });
  root.querySelector('#pmProjectDetail').addEventListener('click',handleDetailClick);
  root.querySelector('#pmProjectDetail').addEventListener('change',handleDetailChange);
  root.querySelector('#pmProjectDetail').addEventListener('input',handleDetailInput);
}
function openModal(){const root=document.getElementById('pageView');modalTasks=[];root.querySelector('#pmProjectForm').reset();root.querySelector('[name="start_date"]').value=today();root.querySelector('[name="target_end_date"]').value='';renderModalTasks(root);root.querySelector('#pmModal').classList.add('show');root.querySelector('#pmModal').setAttribute('aria-hidden','false');}
function closeModal(){const m=document.getElementById('pmModal');if(m){m.classList.remove('show');m.setAttribute('aria-hidden','true');}}
function renderModalTasks(root){const host=root.querySelector('#pmModalTasks');host.innerHTML=modalTasks.length?modalTasks.map((t,i)=>`<div class="pm-task-editor"><div class="pm-task-editor-title"><b>Sub-pekerjaan ${i+1}</b><button type="button" class="pm-remove" data-remove-task="${i}">Hapus</button></div><div class="pm-form-grid"><label class="pm-field pm-full">Nama pekerjaan *<input data-task-field="title" data-index="${i}" required value="${esc(t.title)}" placeholder="Contoh: Instalasi pompa"></label><label class="pm-field">Mulai<input data-task-field="start_date" data-index="${i}" type="date" value="${esc(t.start_date)}"></label><label class="pm-field">Selesai<input data-task-field="end_date" data-index="${i}" type="date" value="${esc(t.end_date)}"></label></div></div>`).join(''):'<div class="pm-empty pm-empty-small">Belum ada sub-pekerjaan. Klik “Tambah Sub-pekerjaan” untuk memulai.</div>';}
function updateModalTask(e){const el=e.target;if(!el.dataset.taskField)return;const i=Number(el.dataset.index);if(modalTasks[i])modalTasks[i][el.dataset.taskField]=el.value;}
async function saveProject(e){e.preventDefault();const root=document.getElementById('pageView'),form=e.currentTarget,fd=new FormData(form),btn=root.querySelector('#pmSaveProject'),msg=root.querySelector('#pmFormMessage');const start=fd.get('start_date'),end=fd.get('target_end_date');if(end<start){msg.textContent='Target selesai tidak boleh sebelum tanggal mulai.';return;}if(modalTasks.some(t=>!t.title.trim())){msg.textContent='Lengkapi nama sub-pekerjaan atau hapus baris yang kosong.';return;}if(modalTasks.some(t=>t.start_date&&t.end_date&&t.end_date<t.start_date)){msg.textContent='Tanggal selesai sub-pekerjaan tidak boleh sebelum tanggal mulai.';return;}btn.disabled=true;btn.textContent='Menyimpan...';msg.textContent='';try{const db=getClient();const {data,error}=await db.from('projects').insert({title:String(fd.get('title')).trim(),description:String(fd.get('description')||'').trim()||null,notes:String(fd.get('notes')||'').trim()||null,start_date:start,target_end_date:end,status:'PLANNED'}).select().single();if(error)throw error;if(modalTasks.length){const rows=modalTasks.map((t,i)=>({project_id:data.id,title:t.title.trim(),start_date:t.start_date||start,target_end_date:t.end_date||end,sort_order:i+1,status:'NOT STARTED',progress:0}));const result=await db.from('project_tasks').insert(rows);if(result.error)throw result.error;}closeModal();selectedProjectId=data.id;await loadProjects(root);}catch(err){console.error(err);msg.textContent=`Gagal menyimpan: ${err.message||err}`;}finally{btn.disabled=false;btn.textContent='Simpan Project';}}
async function loadProjects(root){root.querySelector('#pmProjectList').innerHTML='<div class="pm-empty">Memuat data project...</div>';try{const db=getClient();const {data,error}=await db.from('projects').select('*, project_tasks(*)').order('created_at',{ascending:false});if(error)throw error;projects=(data||[]).map(p=>({...p,project_tasks:(p.project_tasks||[]).sort((a,b)=>(a.sort_order||0)-(b.sort_order||0))}));if(selectedProjectId&&!projects.some(p=>p.id===selectedProjectId))selectedProjectId=null;if(!selectedProjectId&&projects.length)selectedProjectId=projects[0].id;renderAll(root);}catch(err){console.error(err);root.querySelector('#pmKpis').innerHTML='';root.querySelector('#pmGantt').innerHTML=`<div class="pm-error"><b>Data project belum dapat dimuat.</b><span>${esc(err.message||err)}</span><small>Pastikan SQL Project Management sudah dijalankan di Supabase.</small></div>`;root.querySelector('#pmProjectList').innerHTML='';root.querySelector('#pmProjectDetail').innerHTML='';}}
function renderAll(root){renderKpis(root);renderGantt(root);renderProjectList(root);renderDetail(root);}
function renderKpis(root){const total=projects.length,active=projects.filter(p=>p.status==='IN PROGRESS').length,done=projects.filter(p=>p.status==='COMPLETED').length,delayed=projects.filter(p=>p.status==='DELAYED').length,avg=total?Math.round(projects.reduce((s,p)=>s+progressOf(p),0)/total):0;root.querySelector('#pmKpis').innerHTML=[['Total Project',total,'Semua project'],['In Progress',active,'Sedang dikerjakan'],['Completed',done,'Sudah selesai'],['Delayed',delayed,'Melewati target'],['Overall Progress',`${avg}%`,'Rata-rata progress']].map((x,i)=>`<article class="pm-kpi"><span>${x[0]}</span><strong>${x[1]}</strong><small>${x[2]}</small></article>`).join('');}
function pagerHtml(page,total,onAttr){
  const pages=Math.max(1,Math.ceil(total/PAGE_SIZE));
  if(pages<=1)return '';
  const windowSize=7;
  let start=Math.max(1,page-3),end=Math.min(pages,start+windowSize-1);
  start=Math.max(1,end-windowSize+1);
  const nums=[];
  if(start>1)nums.push(`<button type="button" class="pm-page-btn" ${onAttr}="1">1</button>${start>2?'<span class="pm-page-ellipsis">…</span>':''}`);
  for(let n=start;n<=end;n++)nums.push(`<button type="button" class="pm-page-btn ${n===page?'active':''}" ${onAttr}="${n}" ${n===page?'aria-current="page"':''}>${n}</button>`);
  if(end<pages)nums.push(`${end<pages-1?'<span class="pm-page-ellipsis">…</span>':''}<button type="button" class="pm-page-btn" ${onAttr}="${pages}">${pages}</button>`);
  return `<nav class="pm-pagination" aria-label="Navigasi halaman">${nums.join('')}</nav>`;
}
function renderProjectList(root){
  const q=root.querySelector('#pmSearch').value.trim().toLowerCase();
  const rows=projects.filter(p=>`${p.title} ${p.description||''} ${p.notes||''}`.toLowerCase().includes(q));
  const pages=Math.max(1,Math.ceil(rows.length/PAGE_SIZE));
  projectListPage=Math.min(projectListPage,pages);
  const start=(projectListPage-1)*PAGE_SIZE,visible=rows.slice(start,start+PAGE_SIZE);
  const pager=pagerHtml(projectListPage,rows.length,'data-project-page');
  root.querySelector('#pmProjectList').innerHTML=rows.length?`<div class="pm-project-table-wrap"><table class="pm-project-table"><thead><tr><th>PROJECT</th><th>NOTES / NO. MO / PR / PO</th><th>JADWAL</th><th>PROGRESS</th><th>STATUS</th><th></th></tr></thead><tbody>${visible.map(p=>`<tr class="${p.id===selectedProjectId?'selected':''}" data-project-id="${esc(p.id)}"><td><b>${esc(p.title)}</b><small>${esc(p.description||'Tanpa deskripsi')}</small></td><td class="pm-notes-cell">${esc(p.notes||'—')}</td><td>${dateText(p.start_date)} – ${dateText(p.target_end_date)}</td><td><div class="pm-mini-progress"><i style="width:${progressOf(p)}%"></i></div><small>${progressOf(p)}%</small></td><td><span class="pm-status ${p.status.toLowerCase().replaceAll(' ','-')}">${statusLabel(p.status)}</span></td><td><button class="pm-text-btn" data-project-id="${esc(p.id)}">Detail →</button></td></tr>`).join('')}</tbody></table></div><div class="pm-list-footer"><small>Menampilkan ${start+1}–${Math.min(start+PAGE_SIZE,rows.length)} dari ${rows.length} project</small>${pager}</div>`:'<div class="pm-empty">Belum ada project yang sesuai.</div>';
}
function renderGantt(root){
  const host=root.querySelector('#pmGantt');
  if(!projects.length){host.innerHTML='<div class="pm-empty">Belum ada project. Tambahkan project pertama untuk mulai membuat timeline.</div>';return;}
  const dated=projects.filter(p=>p.start_date&&p.target_end_date);
  if(!dated.length){host.innerHTML='<div class="pm-empty">Tambahkan tanggal mulai dan target selesai untuk menampilkan Gantt Chart.</div>';return;}
  let min=new Date(`${dated.reduce((m,p)=>p.start_date<m?p.start_date:m,dated[0].start_date)}T00:00:00`),max=new Date(`${dated.reduce((m,p)=>p.target_end_date>m?p.target_end_date:m,dated[0].target_end_date)}T00:00:00`);
  if(timelineMode==='month'){min.setDate(1);max.setMonth(max.getMonth()+1,0);}
  if(timelineMode==='quarter'){min.setDate(1);min.setMonth(Math.floor(min.getMonth()/3)*3);max.setMonth(Math.floor(max.getMonth()/3)*3+3,0);}
  const span=Math.max(1,max-min+86400000),days=Math.ceil(span/86400000),step=timelineMode==='day'?1:timelineMode==='week'?7:timelineMode==='month'?Math.max(1,Math.ceil(days/8)):Math.max(1,Math.ceil(days/6));
  const ticks=[];for(let d=new Date(min),i=0;d<=max&&i<40;d=new Date(d.getTime()+step*86400000),i++)ticks.push(new Date(d));
  const bar=(start,end,progress,status,cls='pm-gantt-bar')=>{const left=Math.max(0,(new Date(`${start}T00:00:00`)-min)/span*100),width=Math.max(1,(new Date(`${end}T00:00:00`)-new Date(`${start}T00:00:00`)+86400000)/span*100);return `<div class="${cls} ${status.toLowerCase().replaceAll(' ','-')}" style="left:${left}%;width:${Math.min(width,100-left)}%"><i style="width:${progress}%"></i></div>`;};
  const timelinePages=Math.max(1,Math.ceil(dated.length/PAGE_SIZE));
  timelinePage=Math.min(timelinePage,timelinePages);
  const timelineStart=(timelinePage-1)*PAGE_SIZE;
  const visibleDated=dated.slice(timelineStart,timelineStart+PAGE_SIZE);
  const timelinePager=pagerHtml(timelinePage,dated.length,'data-timeline-page');
  host.innerHTML=`<div class="pm-gantt"><div class="pm-gantt-label">PROJECT / TASK</div><div class="pm-gantt-calendar" style="grid-template-columns:repeat(${ticks.length},minmax(54px,1fr))">${ticks.map(d=>`<span>${d.toLocaleDateString('id-ID',{day:'2-digit',month:'short'})}</span>`).join('')}</div>${visibleDated.map(p=>{
    const id=String(p.id),expanded=expandedProjectIds.has(id),tasks=p.project_tasks||[],count=tasks.length;
    const projectRow=`<button type="button" class="pm-gantt-project-toggle ${expanded?'expanded':''}" data-gantt-toggle="${esc(id)}" aria-expanded="${expanded}"><span class="pm-gantt-chevron">${expanded?'▾':'▸'}</span><span class="pm-gantt-project-copy"><b>${esc(p.title)}</b><small>${progressOf(p)}% · ${statusLabel(p.status)} · ${count} sub-pekerjaan</small></span></button>`;
    const projectTrack=`<div class="pm-gantt-track pm-gantt-project-track" title="${esc(p.title)} · ${dateText(p.start_date)} – ${dateText(p.target_end_date)}">${bar(p.start_date,p.target_end_date,progressOf(p),p.status)}</div>`;
    const taskRows=expanded?tasks.map(t=>{const ts=t.start_date||p.start_date,te=t.target_end_date||p.target_end_date;return `<div class="pm-gantt-name pm-gantt-sub">↳ ${esc(t.title)}</div><div class="pm-gantt-track">${bar(ts,te,Number(t.progress||0),t.status||'NOT STARTED','pm-gantt-taskbar')}</div>`;}).join(''):'';
    return projectRow+projectTrack+taskRows;
  }).join('')}</div><div class="pm-list-footer"><small>Menampilkan ${timelineStart+1}–${Math.min(timelineStart+PAGE_SIZE,dated.length)} dari ${dated.length} project</small>${timelinePager}</div>`;
}
function renderDetail(root){const p=projects.find(x=>x.id===selectedProjectId),host=root.querySelector('#pmProjectDetail');if(!p){host.innerHTML='<div class="pm-empty">Pilih project untuk melihat detail pekerjaan.</div>';return;}const tasks=p.project_tasks||[];host.innerHTML=`<div class="pm-detail-head"><div><span class="pm-eyebrow">PROJECT DETAIL</span><h3>${esc(p.title)}</h3><p>${esc(p.description||'Tidak ada deskripsi project.')}</p></div><div class="pm-detail-actions"><select id="pmProjectStatus" aria-label="Status project">${PROJECT_STATUS.map(s=>`<option value="${s}" ${p.status===s?'selected':''}>${statusLabel(s)}</option>`).join('')}</select><button class="pm-secondary" data-add-detail-task>＋ Sub-pekerjaan</button></div></div><div class="pm-project-notes"><label for="pmProjectNotes">Notes / No. MO / PR / PO</label><div class="pm-notes-edit"><textarea id="pmProjectNotes" rows="2" placeholder="Tuliskan nomor MO, PR, PO atau catatan project...">${esc(p.notes||'')}</textarea><button type="button" class="pm-save-task" data-save-project-notes>Simpan Notes</button></div></div><div class="pm-detail-stats"><div><small>Periode</small><b>${dateText(p.start_date)} – ${dateText(p.target_end_date)}</b></div><div><small>Progress Project</small><b>${progressOf(p)}%</b></div><div><small>Sub-pekerjaan</small><b>${tasks.length} pekerjaan</b></div></div><div class="pm-task-list-head"><h4>Daftar Sub-pekerjaan</h4><span>Progress dihitung otomatis dari progress task.</span></div>${tasks.length?`<div class="pm-task-table-wrap"><table class="pm-task-table"><thead><tr><th>SUB-PEKERJAAN</th><th>MULAI</th><th>TARGET SELESAI</th><th>PROGRESS</th><th>STATUS</th><th></th></tr></thead><tbody>${tasks.map(t=>`<tr data-task-id="${esc(t.id)}"><td><input class="pm-inline-title" data-task-edit="title" value="${esc(t.title)}"></td><td><input type="date" data-task-edit="start_date" value="${esc(t.start_date||'')}"></td><td><input type="date" data-task-edit="target_end_date" value="${esc(t.target_end_date||'')}"></td><td><div class="pm-progress-edit"><input type="range" min="0" max="100" step="5" data-task-edit="progress" value="${Number(t.progress||0)}"><b>${Number(t.progress||0)}%</b></div></td><td><select data-task-edit="status">${TASK_STATUS.map(s=>`<option ${t.status===s?'selected':''}>${s}</option>`).join('')}</select></td><td><button class="pm-save-task" data-save-task>Save</button></td></tr>`).join('')}</tbody></table></div>`:'<div class="pm-empty pm-empty-small">Belum ada sub-pekerjaan pada project ini.</div>'}`;}
async function handleDetailClick(e){const root=document.getElementById('pageView');if(e.target.closest('[data-save-project-notes]')){const notes=root.querySelector('#pmProjectNotes').value.trim()||null;const {error}=await getClient().from('projects').update({notes}).eq('id',selectedProjectId);if(error){alert(`Gagal menyimpan notes: ${error.message}`);return;}await loadProjects(root);return;}if(e.target.closest('[data-add-detail-task]')){const p=projects.find(x=>x.id===selectedProjectId);if(!p)return;const title=prompt('Nama sub-pekerjaan:');if(!title||!title.trim())return;const {error}=await getClient().from('project_tasks').insert({project_id:p.id,title:title.trim(),start_date:p.start_date,target_end_date:p.target_end_date,sort_order:(p.project_tasks||[]).length+1,status:'NOT STARTED',progress:0});if(error){alert(`Gagal menambahkan sub-pekerjaan: ${error.message}`);return;}await loadProjects(root);return;}if(e.target.closest('[data-save-task]')){const tr=e.target.closest('tr[data-task-id]'),id=tr.dataset.taskId;const payload={title:tr.querySelector('[data-task-edit="title"]').value.trim(),start_date:tr.querySelector('[data-task-edit="start_date"]').value||null,target_end_date:tr.querySelector('[data-task-edit="target_end_date"]').value||null,progress:Number(tr.querySelector('[data-task-edit="progress"]').value),status:tr.querySelector('[data-task-edit="status"]').value};if(!payload.title){alert('Nama sub-pekerjaan wajib diisi.');return;}if(payload.status==='COMPLETED')payload.progress=100;const {error}=await getClient().from('project_tasks').update(payload).eq('id',id);if(error){alert(`Gagal menyimpan task: ${error.message}`);return;}await loadProjects(root);}}
async function handleDetailChange(e){if(e.target.id==='pmProjectStatus'){const {error}=await getClient().from('projects').update({status:e.target.value}).eq('id',selectedProjectId);if(error){alert(`Gagal mengubah status: ${error.message}`);return;}await loadProjects(document.getElementById('pageView'));}}
function handleDetailInput(e){if(e.target.dataset.taskEdit==='progress'){const b=e.target.closest('tr').querySelector('.pm-progress-edit b');if(b)b.textContent=`${e.target.value}%`;}}
export async function refreshProjectManagement(){const root=document.getElementById('pageView');if(!root)return;ensureLayout(root);await loadProjects(root);}
