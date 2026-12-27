const pageMeta = {
  overview:["Dashboard Utama","Ringkasan kondisi equipment, konsumsi sumber daya, dan aktivitas monitoring."],
  kompresor:["Compressor Monitoring","Monitoring tekanan, flow, temperatur, running hour, dan alarm compressor."],
  n2_generator:["N2 Generator Monitoring","Monitoring purity, flow, pressure, temperatur, dan running hour nitrogen generator."],
  boiler:["Boiler Monitoring","Monitoring steam pressure, temperatur, chemical, blowdown, dan steam output."],
  wtp:["WTP Monitoring","Monitoring HPP, booster, TDS, conductivity, RO, backwash, dan tank level."],
  lvmdp:["LVMDP Monitoring","Monitoring parameter listrik, power factor, trafo, dan temperatur busbar/oli."],
  energi:["Energy Monitoring","Monitoring pembacaan meter dan pemakaian energi listrik."],
  gas:["Gas Monitoring","Monitoring EVC, pemakaian gas, tekanan, dan line aktif."],
  air:["Water Monitoring","Monitoring pembacaan meter sumur dan total pemakaian air."],
  kebersihan:["Area Cleanliness","Monitoring checklist kebersihan lokasi dan dokumentasi."],
  'work-order':["Work Order","Daftar permintaan pekerjaan dan pembaruan progres Utility Team."],
  'project-management':["Project Management","Perencanaan proyek, timeline Gantt, dan monitoring progres pekerjaan Utility."],
  'pm-dashboard':["Preventive Maintenance","Dashboard, schedule, execution, history, analytics, dan notifikasi PM."],
  'pm-schedule':["PM Schedule","Jadwal PM berdasarkan interval kalender dan running hour."],
  'pm-task':["PM Task Management","Master pekerjaan, frekuensi, dan PIC Group."],
  'pm-execution':["PM Execution","Pencatatan pelaksanaan dan temuan pekerjaan PM."],
  'pm-history':["PM History","Riwayat pelaksanaan Preventive Maintenance."],
  'pm-analytics':["PM Analytics","Analisis status dan pencapaian program PM."],
  'pm-inventory':["Sparepart & Inventory","Monitoring saldo, barang masuk, kesiapan material PM, dan riwayat transaksi stok."],
  input:["Form Input","Pusat input data monitoring utility."], explorer:["Data Explorer","Pencarian dan pemeriksaan data monitoring."],
  import:["Import Data","Import data historis menggunakan template yang tervalidasi."], history:["Import History","Riwayat proses import data."],
  master_pic:["Master PIC","Referensi person in charge."], master_unit:["Master Unit","Referensi unit/lokasi monitoring."], master_batas:["Batas Parameter","Rentang validasi, warning, dan critical."], master_meter:["Master Meter","Konfigurasi pembacaan dan perhitungan meter."], utility_maps:["Utility Maps","Peta interaktif distribusi utilitas khusus Gedung 6."]
};
export function initNavigation({onNavigate}){
 const sidebar=document.getElementById('sidebar'), backdrop=document.getElementById('sidebarBackdrop'), menu=document.getElementById('menuToggle');
 const setOpen=open=>{sidebar.classList.toggle('open',open);backdrop.classList.toggle('show',open);menu.setAttribute('aria-expanded',String(open));};
 menu.addEventListener('click',()=>setOpen(!sidebar.classList.contains('open')));backdrop.addEventListener('click',()=>setOpen(false));
 document.querySelectorAll('.nav-link').forEach(btn=>btn.addEventListener('click',()=>{
  const key=btn.dataset.page, meta=pageMeta[key]||pageMeta.overview;
  document.querySelectorAll('.nav-link').forEach(x=>x.classList.toggle('active',x===btn));
  document.getElementById('pageTitle').textContent=meta[0];document.getElementById('pageDescription').textContent=meta[1];
  setOpen(false);onNavigate(key,meta);
 }));
}
