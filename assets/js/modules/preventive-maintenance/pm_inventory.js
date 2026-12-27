import { db, esc, fmtNum, page } from './pm_config.js';

const money = v => fmtNum(v);
const showError = (root, msg) => { const el=root.querySelector('#pmiMsg'); if(el) el.textContent=msg; };

export async function refresh_pm_inventory(){
 const root=document.getElementById('pageView');
 root.innerHTML='<div class="pmx-loading">Memuat Sparepart & Inventory…</div>';
 try {
  const c=db();
  const [invRes,txRes,reqRes]=await Promise.all([
   c.from('pm_part_inventory').select('*').order('material_name').order('warehouse'),
   c.from('pm_stock_transactions').select('*').order('created_at',{ascending:false}).limit(150),
   c.from('pm_task_parts').select('task_id,material_code,material_name,qty_required,uom,active').eq('active',true).limit(2000)
  ]);
  if(invRes.error) throw invRes.error;
  if(txRes.error) throw txRes.error;
  if(reqRes.error) throw reqRes.error;
  const inventory=invRes.data||[], transactions=txRes.data||[], requirements=reqRes.data||[];
  const totalQty=inventory.reduce((a,x)=>a+Number(x.stock_qty||0),0);
  const low=inventory.filter(x=>Number(x.stock_qty||0)<=Number(x.min_stock||0));
  const materials=new Set(inventory.map(x=>x.material_code)).size;
  page(root,'Sparepart & Inventory','Monitoring stok sparepart Utility, pencatatan barang masuk, riwayat transaksi, dan kesiapan material PM.',`
   <section class="pmi-kpis"><article><small>Material</small><b>${materials}</b><span>Jenis material terdaftar</span></article><article><small>Total saldo</small><b>${money(totalQty)}</b><span>Akumulasi kuantitas lintas lokasi</span></article><article><small>Lokasi stok</small><b>${inventory.length}</b><span>Baris material per gudang/bin</span></article><article class="${low.length?'pmi-alert':''}"><small>Perlu perhatian</small><b>${low.length}</b><span>Saldo sama dengan / di bawah minimum</span></article></section>
   <section class="pmx-panel"><div class="pmx-panel-head"><div><div class="pmx-eyebrow">INVENTORY CONTROL</div><h3>Saldo Sparepart Utility</h3><p>Saldo dikelola per material dan lokasi penyimpanan.</p></div><button type="button" class="pmx-text-btn" id="pmiReload">↻ Refresh</button></div>
    <div class="pmi-toolbar"><input id="pmiSearch" type="search" placeholder="Cari kode / nama material…"><select id="pmiStockFilter"><option value="ALL">Semua status stok</option><option value="LOW">Di bawah minimum</option><option value="OK">Di atas minimum</option></select></div>
    <div class="pmx-table-wrap"><table><thead><tr><th>Kode</th><th>Material</th><th>Gudang / Bin</th><th>Saldo</th><th>Min. Stok</th><th>UOM</th><th>Update</th></tr></thead><tbody id="pmiRows">${inventory.map(x=>`<tr data-search="${esc((x.material_code+' '+x.material_name+' '+(x.warehouse||'')+' '+(x.bin_location||'')).toLowerCase())}" data-low="${Number(x.stock_qty||0)<=Number(x.min_stock||0)}"><td><b>${esc(x.material_code)}</b></td><td>${esc(x.material_name)}</td><td>${esc(x.warehouse||'—')}<small>${esc(x.bin_location||'')}</small></td><td><b>${money(x.stock_qty)}</b></td><td>${money(x.min_stock)}</td><td>${esc(x.uom||'—')}</td><td>${x.updated_at?new Date(x.updated_at).toLocaleString('id-ID'):'—'}</td></tr>`).join('')||'<tr><td colspan="7" class="pmx-empty">Belum ada material. Tambahkan melalui form Stock In.</td></tr>'}</tbody></table></div>
   </section>
   <section class="pmi-columns"><section class="pmx-panel"><div class="pmx-panel-head"><div><div class="pmx-eyebrow">GOODS RECEIPT</div><h3>Stock In</h3><p>Catat penerimaan sparepart ke gudang Utility.</p></div></div>
    <form id="pmiIn" class="pmx-form">
     <label>Kode Material<input name="material_code" required maxlength="80" placeholder="Contoh: FIL-001"></label><label>Nama Material<input name="material_name" required maxlength="180"></label>
     <label>Qty Masuk<input name="qty" type="number" min="0.001" step="0.001" required></label><label>UOM<input name="uom" required maxlength="24" placeholder="Pcs / Set / Ltr"></label>
     <label>Gudang<input name="warehouse" required value="UTILITY"></label><label>Bin / Lokasi<input name="bin_location" placeholder="Rak / lokasi"></label>
     <label>Minimum Stok<input name="min_stock" type="number" min="0" step="0.001" value="0"></label><label>PIC / Penerima<input name="performed_by" required placeholder="Nama PIC"></label>
     <label class="pmx-field-wide">PIC Group<select name="group_code" required><option value="A">Group A</option><option value="B">Group B</option><option value="C">Group C</option></select></label>
     <label class="pmx-field-wide">Catatan<input name="notes" placeholder="No. dokumen / supplier / keterangan"></label>
     <div class="pmx-field-wide"><button type="submit">Simpan Stock In</button><p id="pmiMsg" role="status"></p></div>
    </form>
   </section><section class="pmx-panel"><div class="pmx-panel-head"><div><div class="pmx-eyebrow">PM MATERIAL READINESS</div><h3>Kebutuhan Material PM</h3><p>Perbandingan kebutuhan aktif dengan saldo stok yang tersedia.</p></div></div><div class="pmx-table-wrap"><table><thead><tr><th>Material</th><th>Kebutuhan / Task</th><th>Total Kebutuhan</th><th>Saldo</th><th>Status</th></tr></thead><tbody>${buildReadiness(requirements,inventory)}</tbody></table></div><p class="pmi-footnote">Kesiapan dihitung dari total saldo seluruh lokasi untuk kode material yang sama. Material tanpa saldo dianggap belum tersedia.</p></section></section>
   <section class="pmx-panel"><div class="pmx-panel-head"><div><div class="pmx-eyebrow">TRANSACTION LEDGER</div><h3>Riwayat Transaksi Stok</h3><p>Barang masuk dan barang keluar otomatis setelah PM Execution berhasil disubmit.</p></div></div><div class="pmx-table-wrap"><table><thead><tr><th>Waktu</th><th>Jenis</th><th>Kode</th><th>Material</th><th>Qty</th><th>Group</th><th>Referensi</th><th>Catatan</th></tr></thead><tbody>${transactions.map(t=>`<tr><td>${t.created_at?new Date(t.created_at).toLocaleString('id-ID'):'—'}</td><td><span class="pmi-type ${String(t.transaction_type).toLowerCase()}">${esc(t.transaction_type)}</span></td><td>${esc(t.material_code)}</td><td>${esc(t.material_name||'—')}</td><td>${money(t.qty)} ${esc(t.uom||'')}</td><td>${esc(t.group_code||'—')}</td><td>${esc(t.reference_type||'—')}</td><td>${esc(t.notes||'')}</td></tr>`).join('')||'<tr><td colspan="8" class="pmx-empty">Belum ada transaksi.</td></tr>'}</tbody></table></div></section>
  `);
  const filter=()=>{const q=root.querySelector('#pmiSearch').value.toLowerCase(),f=root.querySelector('#pmiStockFilter').value;root.querySelectorAll('#pmiRows tr[data-search]').forEach(tr=>{tr.hidden=!(tr.dataset.search.includes(q)&&(f==='ALL'||(f==='LOW'?tr.dataset.low==='true':tr.dataset.low==='false')));});};
  root.querySelector('#pmiSearch').addEventListener('input',filter);root.querySelector('#pmiStockFilter').addEventListener('change',filter);
  root.querySelector('#pmiReload').addEventListener('click',refresh_pm_inventory);
  root.querySelector('#pmiIn').addEventListener('submit',async e=>{
   e.preventDefault();const form=e.currentTarget,btn=form.querySelector('button[type="submit"]');btn.disabled=true;showError(root,'Menyimpan penerimaan…');
   const d=Object.fromEntries(new FormData(form).entries()),qty=Number(d.qty),min=Number(d.min_stock||0);
   if(!(qty>0)||min<0){showError(root,'Qty harus lebih besar dari 0 dan minimum stok tidak boleh negatif.');btn.disabled=false;return;}
   try{
    const {error}=await c.rpc('pm_stock_in',{p_material_code:d.material_code.trim(),p_material_name:d.material_name.trim(),p_qty:qty,p_uom:d.uom.trim(),p_warehouse:d.warehouse.trim(),p_bin_location:d.bin_location.trim()||null,p_min_stock:min,p_group_code:d.group_code,p_performed_by:d.performed_by.trim(),p_notes:d.notes.trim()||null});
    if(error)throw error;
    showError(root,'Stock In berhasil disimpan. Memuat ulang data…');await refresh_pm_inventory();
   }catch(err){showError(root,`Gagal menyimpan Stock In: ${err.message||err}`);btn.disabled=false;}
  });
 }catch(err){root.innerHTML=`<div class="pmx-error"><b>Sparepart & Inventory belum dapat dimuat</b><p>${esc(err.message||err)}</p><small>Pastikan SQL migration PM Inventory sudah dijalankan dan akses Supabase tersedia.</small></div>`;}
}
function buildReadiness(reqs,inventory){
 const demand=new Map();for(const r of reqs){const key=String(r.material_code||'').trim();if(!key)continue;const x=demand.get(key)||{name:r.material_name||key,qty:0,uom:r.uom||'',tasks:0};x.qty+=Number(r.qty_required||0);x.tasks++;demand.set(key,x);}
 const stock=new Map();for(const x of inventory)stock.set(x.material_code,(stock.get(x.material_code)||0)+Number(x.stock_qty||0));
 return [...demand.entries()].map(([code,d])=>{const available=stock.get(code)||0,ready=available>=d.qty;return `<tr><td><b>${esc(code)}</b><small>${esc(d.name)}</small></td><td>${d.tasks} task</td><td>${fmtNum(d.qty)} ${esc(d.uom)}</td><td>${fmtNum(available)} ${esc(d.uom)}</td><td><span class="pmi-ready ${ready?'yes':'no'}">${ready?'Ready':'Not Ready'}</span></td></tr>`}).join('')||'<tr><td colspan="5" class="pmx-empty">Belum ada kebutuhan material aktif pada PM Task.</td></tr>';
}
