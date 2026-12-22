/* SIKERA app.js: data Supabase, admin, kas, transaksi, LPJ, WhatsApp */
(()=>{
const URL_SB='https://gehkjtbgimnbknmpkqpv.supabase.co', KEY='sb_publishable_8zvFG7Kp3tSFy9RVIdb7Xg_wb1HvioG';
const $=i=>document.getElementById(i), E=s=>escapeHtml(String(s??'')), R=n=>formatRp(n);
const BLN=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
const DANA=['Tunai','Bank UKM'], today=()=>new Date().toLocaleDateString('en-CA');
const tgl=s=>s.split('-').reverse().join('/');
let db,year=new Date().getFullYear(),bulan=0,cari='',kats=[],people=[],kas=[],set={id:1,nama_bank:'Bank UKM',nominal_kas:10000};
const T=()=>DEMO_TRANSACTIONS, of=j=>T().filter(t=>t.jenis===j), sum=a=>a.reduce((x,t)=>x+t.nominal,0);
const saldo=(a,d)=>sum(a.filter(t=>t.jenis==='pemasukan'&&(!d||t.sumber===d)))-sum(a.filter(t=>t.jenis!=='pemasukan'&&(!d||t.sumber===d)));
const info=m=>showToast(m,'info');
async function q(p){const{data,error}=await p;if(error)throw error;return data}
/* .select() memastikan perubahan benar-benar tersimpan (RLS bisa menolak tanpa error) */
async function write(p){const d=await q(p.select());if(!d.length)throw Error('Ditolak database. Cek login dan policy RLS tabel ini.');return d}
const save=(tb,row,id)=>write(id?db.from(tb).update(row).eq('id',id):db.from(tb).insert(row));
async function run(f){if(!isAdminSim)return info('Login sebagai bendahara dulu.');try{await f();await load();showToast('Tersimpan.')}catch(e){console.error(e);info('Gagal: '+e.message);load()}}

async function load(){try{
  const[s,k,a,b,t]=await Promise.all([q(db.from('pengaturan_ukm').select('*').eq('id',1).maybeSingle()),q(db.from('kategori').select('*').order('nama')),q(db.from('anggota').select('*').order('nama')),q(db.from('kas_bulanan').select('*').eq('tahun',year)),q(db.from('transaksi').select('*').order('tanggal',{ascending:false}))]);
  set=s||set;kats=k;kas=b;people=a.filter(x=>x.aktif!==false);
  DEMO_TRANSACTIONS.splice(0,1e9,...t.map(x=>{const c=k.find(c=>c.id===x.kategori_id),[ket,...ex]=(x.keterangan||'-').split(' | ');
    return{raw:x,date:x.tanggal,tanggal:tgl(x.tanggal),ket,asal:ex.join(' | ').replace(/^(Dana|Dari): /,''),kat:c?c.nama:'Lainnya',jenis:x.jenis,sumber:x.sumber_dana,nominal:Number(x.nominal),warna:/^#[0-9a-f]{6}$/i.test(c?.warna)?c.warna:'#C2557A'}}));
  DEMO_MEMBERS.splice(0,1e9,...people.map(p=>({id:p.id,nama:p.nama,status:p.status,wa:p.no_wa,months:BLN.map((_,i)=>b.some(r=>r.anggota_id===p.id&&r.bulan===i+1&&r.lunas)?1:0)})));
  for(const[arr,j]of[[DEMO_IN_CATS,'pemasukan'],[DEMO_OUT_CATS,'pengeluaran']]){const m={};k.filter(c=>c.jenis===j).forEach(c=>m[c.nama]=0);of(j).forEach(x=>m[x.kat]=(m[x.kat]||0)+x.nominal);arr.splice(0,1e9,...Object.entries(m).map(([label,val])=>({label,val})))}
  renderKPIs();renderTransactions();renderKas();renderCategoryLists();renderAllCharts();renderLPJ();
}catch(e){console.error(e);info('Gagal memuat data: '+e.message)}}

/* ---------- dialog ---------- */
function form(title,fields,done){const d=$('dlg'),st='style="display:block;width:100%;margin:4px 0 10px;padding:8px;border:1px solid #d9a7b9;border-radius:8px;background:#fff;color:#111"';
  d.innerHTML=`<form method="dialog"><h3 style="font-weight:800;margin-bottom:10px">${E(title)}</h3>`+fields.map(f=>`<label style="font-size:13px">${E(f.l)}`+(f.o?`<select name="${f.n}" ${st}>${f.o.map(o=>`<option ${o===f.v?'selected':''}>${E(o)}</option>`).join('')}</select>`
   :`<input name="${f.n}" type="${f.t||'text'}" value="${E(f.v)}" ${f.t==='file'?'accept="image/*"':f.opt?'':'required'} ${f.t==='number'?'min="1"':''} ${st}>`)+'</label>').join('')+
   '<div style="display:flex;gap:8px;justify-content:flex-end"><button value="x" formnovalidate style="padding:8px 14px">Batal</button><button value="ok" style="padding:8px 16px;border-radius:8px;background:var(--accent);color:#111;font-weight:700">Simpan</button></div></form>';
  d.returnValue='';d.onclose=()=>{if(d.returnValue==='ok')done(Object.fromEntries(new FormData(d.firstChild)))};d.showModal()}
const ask=(t,f)=>form(t,[],()=>run(f));
const need=f=>(...a)=>isAdminSim?f(...a):info('Login sebagai bendahara dulu.');

/* ---------- transaksi, scan, kuitansi ---------- */
const trx=need((j,t,scan)=>{const c=kats.filter(k=>k.jenis===j);if(!c.length)return info(`Tambahkan kategori ${j} dulu (tab Grafik & Kategori).`);
  const masuk=j==='pemasukan',funds=['Kas umum',...kats.filter(k=>k.jenis==='pemasukan').map(k=>k.nama)];
  form((t?'Ubah ':'Catat ')+j,[{n:'tanggal',l:'Tanggal',t:'date',v:t?t.date:scan?.date||today()},{n:'ket',l:masuk?'Keterangan kegiatan':'Dana dipakai untuk apa',v:t?.ket},{n:'kat',l:'Kategori',o:c.map(k=>k.nama),v:t?.kat},
   masuk?{n:'asal',l:'Diterima dari siapa',v:t?.asal}:{n:'asal',l:'Diambil dari pos dana',o:funds,v:t?.asal},
   {n:'sumber_dana',l:masuk?`Saldo yang bertambah (Tunai ${R(saldo(T(),'Tunai'))}, Bank ${R(saldo(T(),'Bank UKM'))})`:`Saldo yang berkurang (Tunai ${R(saldo(T(),'Tunai'))}, Bank ${R(saldo(T(),'Bank UKM'))})`,o:DANA,v:t?.sumber},
   {n:'nominal',l:'Nominal (Rp)',t:'number',v:t?.nominal||scan?.nominal},...(scan?[]:[{n:'file',l:'Foto nota (opsional, maks 5 MB)',t:'file',opt:1}])],
  r=>run(async()=>{const file=scan?.file||r.file,row={tanggal:r.tanggal,jenis:j,sumber_dana:r.sumber_dana,nominal:Math.round(+r.nominal),kategori_id:c.find(k=>k.nama===r.kat).id,keterangan:`${r.ket.replaceAll('|','/')} | ${masuk?'Dari':'Dana'}: ${r.asal}`};
    if(file?.size){if(file.size>5242880)throw Error('Foto lebih dari 5 MB.');const path=`struk/${Date.now()}.${file.name.split('.').pop().replace(/[^a-z0-9]/gi,'')}`;await q(db.storage.from('bukti-struk').upload(path,file));row.bukti_url=db.storage.from('bukti-struk').getPublicUrl(path).data.publicUrl}
    await save('transaksi',row,t?.raw.id)}))});
const script=src=>new Promise((ok,no)=>{if(document.querySelector(`script[src="${src}"]`))return ok();const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>{s.remove();no(Error('Pustaka gagal dimuat, cek internet.'))};document.head.append(s)});
function readReceipt(text){const num=s=>(s.match(/\d{1,3}(?:[.,]\d{3})+|\d{4,9}/g)||[]).map(x=>+x.replace(/[.,]/g,''));
  const lines=text.split('\n'),tot=lines.filter(l=>/total|jumlah/i.test(l)&&!/sub/i.test(l)).flatMap(num),d=text.match(/\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](20\d\d)\b/);
  return{nominal:Math.max(0,...(tot.length?tot:num(text.replace(/\d{10,}/g,''))))||'',date:d&&+d[2]<=12?`${d[3]}-${d[2].padStart(2,'0')}-${d[1].padStart(2,'0')}`:''}}
const scan=need(()=>{const i=document.createElement('input');i.type='file';i.accept='image/*';i.onchange=async()=>{const file=i.files[0];if(!file)return;let res={};info('Membaca kuitansi, tunggu sebentar...');
  try{await script('https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js');res=readReceipt((await Tesseract.recognize(file,'ind')).data.text)}catch(e){console.error(e);info('Teks tidak terbaca, isi manual.')}
  trx('pengeluaran',null,{...res,file});info('Periksa lagi nominal dan tanggal hasil scan.')};i.click()});
function kuitansi(t){const w=window.open('','_blank');if(!w)return info('Izinkan pop-up untuk membuka kuitansi.');const m=t.jenis==='pemasukan';
  w.document.write(`<title>Kuitansi</title><body style="font-family:serif;max-width:640px;margin:24px auto;border:2px solid #111;padding:24px"><h2 style="text-align:center">KUITANSI<br><small>UKM IKSPI KERA SAKTI - Universitas Sunan Gresik</small></h2>`+
  [['No',String(t.raw.id).slice(0,8)],['Tanggal',t.tanggal],[m?'Diterima dari':'Diambil dari pos',t.asal||'-'],[m?'Masuk ke':'Dibayar dari',t.sumber],['Untuk',t.ket],['Kategori',t.kat],['Jumlah',R(t.nominal)]].map(([a,b])=>`<p><b>${a}:</b> ${E(b)}</p>`).join('')+
  '<div style="display:flex;justify-content:space-between;margin-top:40px"><p>Penerima<br><br><br>(..................)</p><p>Bendahara<br><br><br>(..................)</p></div></body>');w.document.close();w.focus();w.print()}
window.renderTransactions=()=>{const s=$('trx-search').value.trim().toLowerCase(),j=$('trx-filter-jenis').value;
  const list=T().filter(t=>(!j||j==='semua'||t.jenis===j)&&`${t.ket} ${t.kat} ${t.asal}`.toLowerCase().includes(s));$('trx-count').textContent=list.length;
  const btn=(a,l,i)=>`<button data-a="${a}" data-i="${i}" class="px-2 py-1 rounded text-[11px] font-bold underline">${l}</button>`;
  $('trx-tbody').innerHTML=list.map(t=>{const i=T().indexOf(t),m=t.jenis==='pemasukan';return`<tr><td class="px-4 py-3 whitespace-nowrap">${t.tanggal}</td><td class="px-4 py-3"><b>${E(t.ket)}</b><br><small class="theme-text-muted">${m?'Dari':'Pos dana'}: ${E(t.asal||'-')}</small></td><td class="px-4 py-3">${E(t.kat)}</td><td class="px-4 py-3 whitespace-nowrap">${E(t.sumber)}</td><td class="px-4 py-3 text-center whitespace-nowrap">${/^https:/.test(t.raw.bukti_url)?`<a class="underline" target="_blank" rel="noopener" href="${E(t.raw.bukti_url)}">Nota</a> `:''}${btn('kw','Kuitansi',i)}</td><td class="px-4 py-3 text-right font-bold whitespace-nowrap" style="color:var(--${m?'success':'danger'})">${m?'+':'-'} ${R(t.nominal)}</td><td class="admin-only ${isAdminSim?'':'hidden'} px-4 py-3 text-center whitespace-nowrap">${btn('te','Edit',i)}${btn('th','Hapus',i)}</td></tr>`}).join('')||'<tr><td colspan="7" class="p-6 text-center">Belum ada transaksi.</td></tr>'};

/* ---------- kas anggota ---------- */
const due=()=>{const n=new Date();return year<n.getFullYear()?12:year>n.getFullYear()?0:n.getMonth()+1};
window.getKasStats=()=>{const t=+set.nominal_kas,n=due(),perMonth=BLN.map((_,i)=>DEMO_MEMBERS.reduce((a,m)=>a+m.months[i]*t,0)),lunas=perMonth.reduce((a,b)=>a+b,0)/t,belum=DEMO_MEMBERS.reduce((a,m)=>a+m.months.slice(0,n).filter(v=>!v).length,0),cells=DEMO_MEMBERS.length*12;
  return{tarif:t,perMonth,lunas,belum,totalCells:cells,pct:cells?Math.round(lunas/cells*100):0,terkumpul:lunas*t,tunggakan:belum*t}};
const oldKas=renderKas;
window.renderKas=()=>{oldKas();const b=(a,l,i)=>`<button data-a="${a}" data-i="${i}" class="px-2 py-1 rounded text-[11px] font-bold border theme-border">${l}</button>`;
  $('kas-tbody').innerHTML=DEMO_MEMBERS.map((m,i)=>[m,i]).filter(([m])=>m.nama.toLowerCase().includes(cari)).map(([m,i],n)=>{const owe=m.months.slice(0,due()).some(v=>!v);
   return`<tr><td class="px-3 py-2 text-center">${n+1}</td><td class="px-3 py-2 sticky left-0 font-bold" style="background:var(--surface)">${E(m.nama)}</td><td class="px-2 text-center">${E(m.status)}</td>${m.months.map((v,k)=>`<td class="px-1 text-center"><button data-a="pay" data-i="${i}" data-m="${k}" class="w-7 h-7 rounded-md border theme-border font-bold" style="${v?'background:var(--success);color:#fff':''}">${v?'1':'-'}</button></td>`).join('')}<td class="px-3 text-right whitespace-nowrap">${R(m.months.filter(Boolean).length*set.nominal_kas)}${owe?'<br>'+b('wa','Ingatkan WA',i):''}</td><td class="admin-only ${isAdminSim?'':'hidden'} px-3 text-center sticky right-0 whitespace-nowrap" style="background:var(--surface)">${b('me','Edit',i)} ${b('mh','Hapus',i)}</td></tr>`}).join('')||'<tr><td colspan="17" class="p-6 text-center">Anggota tidak ditemukan.</td></tr>'};
const member=need(m=>form(m?'Ubah anggota':'Tambah anggota',[{n:'nama',l:'Nama',v:m?.nama},{n:'status',l:'Status',o:[...new Set(['Warga','Pengurus',m?.status||'Warga'])],v:m?.status},{n:'no_wa',l:'Nomor WA (contoh 081234567890)',t:'tel',v:m?.wa,opt:1}],
  r=>run(()=>{if(!r.no_wa&&!m?.wa)delete r.no_wa;return save('anggota',m?r:{...r,aktif:true},m?.id)})));
function remind(m){const miss=BLN.slice(0,due()).filter((_,i)=>!m.months[i]),no=String(m.wa||'').replace(/\D/g,'').replace(/^0/,'62');
  const txt=`Assalamu’alaikum ${m.nama},\n\nKami mengingatkan iuran kas UKM IKSPI KERA SAKTI tahun ${year} yang belum tercatat lunas:\n${miss.join(', ')}\nTotal: ${R(miss.length*set.nominal_kas)}\n\nMohon segera dibayarkan ke Bendahara. Jika sudah membayar, mohon konfirmasi ya. Terima kasih.`;
  window.open(`https://wa.me/${no}?text=${encodeURIComponent(txt)}`,'_blank','noopener')}
const pay=need((m,i)=>{const lunas=!m.months[i],ket=`Iuran kas ${BLN[i]} ${year} - ${m.nama}`;
  const setKas=()=>write(db.from('kas_bulanan').upsert({anggota_id:m.id,tahun:year,bulan:i+1,lunas,nominal:+set.nominal_kas,tanggal_bayar:lunas?today():null},{onConflict:'anggota_id,tahun,bulan'}));
  const old=T().filter(t=>t.jenis==='pemasukan'&&t.ket===ket);
  if(!lunas)return ask(`Batalkan lunas: ${ket}?${old.length?' Catatan pemasukannya ikut dihapus.':''}`,async()=>{await setKas();for(const t of old)await write(db.from('transaksi').delete().eq('id',t.raw.id))});
  form(ket,[{n:'d',l:'Uang masuk ke',o:[...DANA,'Sudah dicatat, jangan tambah pemasukan']}],r=>run(async()=>{await setKas();if(!DANA.includes(r.d)||old.length)return;
    const k=kats.find(k=>k.jenis==='pemasukan'&&k.nama==='Iuran Kas')||(await save('kategori',{nama:'Iuran Kas',jenis:'pemasukan',warna:'#d6336c'}))[0];
    await save('transaksi',{tanggal:today(),jenis:'pemasukan',sumber_dana:r.d,nominal:+set.nominal_kas,kategori_id:k.id,keterangan:`${ket} | Dari: ${m.nama}`})}))});

/* ---------- kategori ---------- */
window.renderCategoryLists=()=>{for(const[id,j]of[['kat-in-list','pemasukan'],['kat-out-list','pengeluaran']])$(id).innerHTML=kats.filter(k=>k.jenis===j).map(k=>`<li class="p-3 flex justify-between gap-2 text-sm"><b>${E(k.nama)}</b><span>${R(sum(of(j).filter(t=>t.raw.kategori_id===k.id)))} ${isAdminSim?`<button data-a="ke" data-i="${kats.indexOf(k)}" class="underline ml-2">Edit</button> <button data-a="kh" data-i="${kats.indexOf(k)}" class="underline ml-1">Hapus</button>`:''}</span></li>`).join('')};
const kategori=need((j,k)=>form((k?'Ubah':'Tambah')+' kategori '+j,[{n:'nama',l:'Nama kategori / kegiatan',v:k?.nama},{n:'warna',l:'Warna',t:'color',v:k?.warna||'#d6336c'}],r=>run(()=>save('kategori',{...r,jenis:j},k?.id))));

/* ---------- LPJ ---------- */
const periode=()=>bulan?`${BLN[bulan-1]} ${year}`:`Tahun ${year}`;
function lpjData(){const from=`${year}-${String(bulan||1).padStart(2,'0')}`,in_=t=>t.date.startsWith(bulan?from:year+'-');
  const list=T().filter(in_).sort((a,b)=>a.date.localeCompare(b.date)),awal=saldo(T().filter(t=>t.date<from));
  const i=sum(list.filter(t=>t.jenis==='pemasukan')),o=sum(list)-i;return{list,awal,i,o,akhir:awal+i-o,upto:T().filter(t=>t.date<from||in_(t))}}
function renderLPJ(){const d=lpjData(),c='class="border border-slate-300 px-2 py-1.5"',nama=k=>{try{return localStorage.getItem(k)||'(..................)'}catch{return'(..................)'}};
  document.querySelector('.lpj-paper').innerHTML=`<div class="text-center pb-3 border-b-4 border-double border-slate-900"><h2 class="text-xl font-extrabold">LAPORAN PERTANGGUNGJAWABAN KEUANGAN</h2><p class="font-bold">UKM IKSPI KERA SAKTI - UNIVERSITAS SUNAN GRESIK</p><p class="text-xs">Periode ${periode()}</p></div>
  <p class="text-xs my-4">Saldo awal: <b>${R(d.awal)}</b><br>Total pemasukan: <b>${R(d.i)}</b><br>Total pengeluaran: <b>${R(d.o)}</b><br>Saldo akhir: <b>${R(d.akhir)}</b> (Tunai ${R(saldo(d.upto,'Tunai'))}, ${E(set.nama_bank)} ${R(saldo(d.upto,'Bank UKM'))})</p>
  <div style="overflow-x:auto"><table class="w-full text-[11px] border-collapse"><thead><tr>${['No','Tanggal','Untuk apa','Kategori','Asal / tujuan dana','Masuk','Keluar'].map(h=>`<th ${c}>${h}</th>`).join('')}</tr></thead><tbody>${d.list.map((t,n)=>{const m=t.jenis==='pemasukan';return`<tr style="break-inside:avoid">${[n+1,t.tanggal,E(t.ket),E(t.kat),m?`Dari ${E(t.asal||'-')}, masuk ke ${E(t.sumber)}`:`Pos ${E(t.asal||'-')}, dibayar dari ${E(t.sumber)}`,m?R(t.nominal):'-',m?'-':R(t.nominal)].map(v=>`<td ${c}>${v}</td>`).join('')}</tr>`}).join('')||`<tr><td colspan="7" ${c}>Tidak ada transaksi pada periode ini.</td></tr>`}</tbody></table></div>
  <div class="grid grid-cols-2 gap-8 mt-10 text-xs text-center" style="break-inside:avoid"><div>Mengetahui,<br><b>Ketua UKM</b><div class="h-16"></div>${E(nama('ketua'))}</div><div>Gresik, ${new Date().toLocaleDateString('id-ID',{dateStyle:'long'})}<br><b>Bendahara UKM</b><div class="h-16"></div>${E(nama('bendahara'))}</div></div>`}
function waText(){const d=lpjData();const txt=`*LPJ KEUANGAN UKM IKSPI KERA SAKTI*\nPeriode ${periode()}\n\nSaldo awal: ${R(d.awal)}\nPemasukan: ${R(d.i)}\nPengeluaran: ${R(d.o)}\n*Saldo akhir: ${R(d.akhir)}*\n\n`+d.list.slice(-25).map(t=>`${t.tanggal} ${t.jenis==='pemasukan'?'(+)':'(-)'} ${R(t.nominal)} ${t.ket} (${t.jenis==='pemasukan'?'dari':'pos'} ${t.asal||'-'}, ${t.sumber})`).join('\n')+(d.list.length>25?`\n(${d.list.length-25} transaksi lain ada di PDF)`:'')+`\n\nRincian: ${location.origin}`;
  window.open('https://wa.me/?text='+encodeURIComponent(txt),'_blank','noopener')}
async function waPdf(){try{info('Menyiapkan PDF...');await script('https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js');
  const name=`LPJ-${periode().replaceAll(' ','-')}.pdf`,blob=await html2pdf().set({margin:8,html2canvas:{scale:2},jsPDF:{format:'a4'}}).from(document.querySelector('.lpj-paper')).outputPdf('blob'),file=new File([blob],name,{type:'application/pdf'});
  if(navigator.canShare?.({files:[file]})){try{return await navigator.share({files:[file],title:name})}catch(e){if(e.name==='AbortError')return}}
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();info('PDF diunduh. Lampirkan ke grup WA.')}catch(e){info('Gagal: '+e.message)}}

/* ---------- KPI & grafik ---------- */
window.renderKPIs=()=>{const i=sum(of('pemasukan')),o=sum(of('pengeluaran'));[['total-saldo',i-o],['saldo-bank',saldo(T(),'Bank UKM')],['saldo-tunai',saldo(T(),'Tunai')],['pemasukan',i],['pengeluaran',o]].forEach(([k,v])=>$('kpi-'+k).textContent=R(v))};
const charts=renderAllCharts;window.renderAllCharts=()=>{charts();const ch=j=>BLN.map((_,i)=>sum(of(j).filter(t=>t.date.startsWith(`${year}-${String(i+1).padStart(2,'0')}`))));const m=ch('pemasukan'),k=ch('pengeluaran');let s=saldo(T().filter(t=>t.date<year+'-'));
  if(dashComboChart){[m,k,m.map((v,i)=>s+=v-k[i])].forEach((d,i)=>dashComboChart.data.datasets[i].data=d);dashComboChart.update()}
  if(grafikCompareChart){const i=sum(of('pemasukan')),o=sum(of('pengeluaran'));grafikCompareChart.data.datasets[0].data=[i,o,i-o];grafikCompareChart.update()}};

/* ---------- pasang tombol ---------- */
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;const{a,i,m}=b.dataset,t=T()[i],p=DEMO_MEMBERS[i],k=kats[i];
  if(a==='kw')kuitansi(t);if(a==='te')trx(t.jenis,t);if(a==='th')ask(`Hapus transaksi "${t.ket}"?`,()=>write(db.from('transaksi').delete().eq('id',t.raw.id)));
  if(a==='wa')remind(p);if(a==='pay')pay(p,+m);if(a==='me')member(p);
  if(a==='mh')ask(`Hapus anggota ${p.nama}? Riwayat kasnya tetap tersimpan.`,()=>write(db.from('anggota').update({aktif:false}).eq('id',p.id)));
  if(a==='ke')kategori(k.jenis,k);if(a==='kh')ask(`Hapus kategori ${k.nama}?`,()=>T().some(t=>t.raw.kategori_id===k.id)?Promise.reject(Error('Kategori masih dipakai transaksi. Ubah namanya saja.')):write(db.from('kategori').delete().eq('id',k.id)))});
const bind=(key,f)=>document.querySelectorAll(`button[onclick*="${key}"]`).forEach(b=>{b.removeAttribute('onclick');b.onclick=f});
const mk=(tag,html,cls)=>{const x=document.createElement(tag);x.innerHTML=html;x.className=cls||'';return x};
bind('Form Tambah Transaksi',need(()=>form('Jenis catatan',[{n:'j',l:'Jenis',o:['pemasukan','pengeluaran']}],r=>setTimeout(()=>trx(r.j)))));
bind('Upload Nota',scan);bind('Tambah 1 Anggota',()=>member());
bind('Tambah Banyak',need(()=>form('Tambah banyak (pisahkan dengan koma)',[{n:'x',l:'Nama-nama anggota'}],r=>run(()=>save('anggota',r.x.split(',').map(n=>n.trim()).filter(Boolean).map(nama=>({nama,status:'Warga',aktif:true})))))));
for(const j of['pemasukan','pengeluaran'])bind('Kategori '+j[0].toUpperCase()+j.slice(1),()=>kategori(j));
const search=mk('div','<input type="search" placeholder="Cari nama anggota..." aria-label="Cari nama anggota" class="w-full px-3 py-2 text-sm rounded-lg border theme-border" style="background:var(--surface);color:var(--text)">','px-4 py-3');
$('kas-tbody').closest('table').parentElement.before(search);search.oninput=e=>{cari=e.target.value.trim().toLowerCase();renderKas()};
const yr=new Date().getFullYear(),sel='class="px-3 py-2 rounded-lg border theme-border text-sm font-bold" style="background:var(--surface);color:var(--text)"';
const bar=mk('div',`<select id="yr" aria-label="Tahun" ${sel}>${[-2,-1,0,1].map(d=>`<option ${d?'':'selected'}>${yr+d}</option>`).join('')}</select><select id="bl" aria-label="Bulan LPJ" ${sel}><option value="0">LPJ: semua bulan</option>${BLN.map((b,i)=>`<option value="${i+1}">LPJ: ${b}</option>`).join('')}</select><button id="cfg" ${sel}>Atur bank, tarif, tanda tangan</button><button id="wt" ${sel}>Kirim ringkasan LPJ ke WA</button><button id="wp" ${sel}>Bagikan PDF LPJ</button>`,'no-print flex flex-wrap gap-2 justify-center p-3');
$('tab-dashboard').parentElement.prepend(bar);
$('yr').onchange=e=>{year=+e.target.value;load()};$('bl').onchange=e=>{bulan=+e.target.value;renderLPJ()};$('wt').onclick=waText;$('wp').onclick=waPdf;
$('cfg').onclick=need(()=>{const g=k=>{try{return localStorage.getItem(k)||''}catch{return''}};form('Pengaturan',[{n:'nama_bank',l:'Nama bank',v:set.nama_bank},{n:'nominal_kas',l:'Kas per bulan (Rp)',t:'number',v:set.nominal_kas},{n:'ketua',l:'Nama ketua (tersimpan di perangkat ini)',v:g('ketua'),opt:1},{n:'bendahara',l:'Nama bendahara',v:g('bendahara'),opt:1}],
  ({ketua,bendahara,...r})=>{try{localStorage.setItem('ketua',ketua);localStorage.setItem('bendahara',bendahara)}catch{}run(()=>write(db.from('pengaturan_ukm').upsert({id:1,...r})))})});
function auth(user){document.body.classList.toggle('is-admin',!!user);if(!!user!==isAdminSim)toggleAdminMode();$('btn-sim-admin').textContent=user?'Logout':'Login Bendahara';if(user)$('mode-badge').textContent='Mode Admin';renderCategoryLists()}
$('btn-sim-admin').removeAttribute('onclick');
$('btn-sim-admin').onclick=()=>isAdminSim?db.auth.signOut():form('Login Bendahara',[{n:'email',l:'Email',t:'email'},{n:'password',l:'Password',t:'password'}],async r=>{const{error}=await db.auth.signInWithPassword(r);if(error)info('Email atau password salah, atau koneksi bermasalah.')});
function start(){if(!window.supabase)return info('Pustaka Supabase gagal dimuat.');db=supabase.createClient(URL_SB,KEY);db.auth.onAuthStateChange((_,s)=>setTimeout(()=>auth(s?.user)));load()}
document.readyState==='loading'?document.addEventListener('DOMContentLoaded',start):start();
})();
