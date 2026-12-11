/* ===== util ===== */
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const f=(x,d=1)=>{const n=Number(x);return Number.isFinite(n)?n.toFixed(d).replace('.',','):'-'};
const P=x=>{const n=Number(x);return Number.isFinite(n)?f(n*100)+'%':'-'};
const N=x=>{const n=Number(x);return Number.isFinite(n)?Math.round(n).toLocaleString('id-ID'):'-'};
const TH={dp:.10,eo:.10,di:.80};
const STEPS=['Unggah','Olah Data','Prediksi','Audit','Mitigasi','Bandingkan'];
const COLORS=['#3358ff','#f06a00','#157a62','#8a5200','#6d28d9','#0f766e'];
const API_BASE=(location.protocol==='file:'||['5500','5173','3000'].includes(location.port))?'http://127.0.0.1:8000':'';

const METHOD_LABEL={
  baseline:'Model Awal (Baseline)',
  reweighing:'Reweighing (Pre-processing)',
  exponentiated_gradient:'Exponentiated Gradient (In-processing)'
};
const CONSTRAINT_LABEL={
  demographic_parity:'Demographic Parity',
  equalized_odds:'Equalized Odds'
};

let S={
  step:1,
  reach:1,
  file:null,
  sensitive_col:'lokasi',
  constraint_type:'demographic_parity',
  loading:false,
  R:null,
  sim:null,
  simInput:null,
  simErr:'',
  simLoading:false,
  err:''
};

/* ===== helper metrik dari backend ===== */
function getDI(m){
  if(!m)return NaN;
  if(m.disparate_impact!==null&&m.disparate_impact!==undefined)return Number(m.disparate_impact);
  if(m.demographic_parity_ratio!==null&&m.demographic_parity_ratio!==undefined)return Number(m.demographic_parity_ratio);
  return NaN;
}
function getOrderedGroups(R){
  const gm=R?.before_mitigation?.group_metrics||{};
  const keys=Object.keys(gm);
  const ref=R?.dataset_summary?.reference_group;
  const mon=R?.dataset_summary?.monitored_group;
  const ordered=[];
  if(ref&&keys.includes(ref))ordered.push(ref);
  if(mon&&keys.includes(mon)&&mon!==ref)ordered.push(mon);
  for(const k of keys){if(!ordered.includes(k))ordered.push(k)}
  return ordered;
}
function groupColor(g,idx,R){
  if(g===R?.dataset_summary?.reference_group)return'#3358ff';
  if(g===R?.dataset_summary?.monitored_group)return'#f06a00';
  return COLORS[idx%COLORS.length];
}

/* ===== komponen ===== */
const donut=(p,c,l)=>`<div class="dn"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15.915" fill="none" stroke="#e3e6df" stroke-width="3.4"/><circle cx="18" cy="18" r="15.915" fill="none" stroke="${c}" stroke-width="3.4" stroke-linecap="round" stroke-dasharray="${Math.max(0,Math.min(1,Number(p)||0))*100} 100" transform="rotate(-90 18 18)"/></svg><b>${P(p)}</b>${esc(l)}</div>`;
const meter=(v,max,lim)=>{
  const val=Number.isFinite(Number(v))?Math.max(0,Number(v)):0;
  return`<div class="tr"><i style="width:${Math.min(100,val/max*100)}%"></i>${lim?`<u style="left:${lim/max*100}%"></u>`:''}</div>`;
};
const gl=ks=>`<div class="pg">${ks.map(k=>`<button onclick="guide(${k})">PANDUAN 0${k} · ${GT[k]}</button>`).join('')}</div>`;
const GT={1:'Data dan pembagian',2:'Akurasi dan prediksi',3:'Selisih peluang layak',4:'Kesetaraan kesalahan',5:'Mekanisme debiaser',6:'Rasio dan perbandingan'};
const nav=(b,nx)=>`<div class="nav">${b?`<button class="btn w" onclick="go(${b})">← Kembali</button>`:'<span></span>'}${nx}</div>`;
const nxt=(s,t)=>`<button class="btn d" onclick="go(${s})">${t} →</button>`;
const CV=`<svg viewBox="0 0 260 150" width="260" style="display:block;margin:0 auto"><circle cx="130" cy="14" r="9" fill="#d9f760"/><rect x="126" y="14" width="8" height="112" fill="#d9f760"/><rect x="62" y="124" width="136" height="8" rx="4" fill="#d9f760"/><rect x="30" y="38" width="200" height="6" rx="3" fill="#fff"/><path d="M26 52h26l-13-44z" fill="#3358ff"/><path d="M208 52h26l-13-44z" fill="#f06a00"/><ellipse cx="39" cy="66" rx="26" ry="15" fill="#3358ff"/><ellipse cx="221" cy="66" rx="26" ry="15" fill="#f06a00"/></svg>`;

/* ===== langkah ===== */
const V={
1(){
  const fn=S.file?`<div class="fchip">${esc(S.file.name)} (${f(S.file.size/1024,1)} KB)</div>`:'';
  return`<h1>Periksa keadilan AI zakat</h1><p class="sub">Unggah dataset calon penerima (CSV atau Excel) untuk menjalankan audit dan mitigasi bias di backend.</p>
<div class="g2"><div class="col">
<div class="drop ${S.file?'ok':''}" id="dz" onclick="$('#fi').click()"><svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 16V4M7 9l5-5 5 5M4 20h16"/></svg><b>${S.file?'Ganti file dataset':'Pilih CSV / Excel (.xlsx) atau seret ke sini'}</b><span>Format yang didukung: .csv (pemisah koma/titik koma) atau .xlsx.</span>${fn}</div>
<input type="file" id="fi" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden>
<div class="card"><h3>Konfigurasi Audit &amp; Debiaser</h3><p class="s">Sistem menjalankan Reweighing &amp; Exponentiated Gradient secara terpisah pada data uji yang sama.</p>
<div class="cfg">
  <div class="fld"><label for="sel-sens">Atribut Sensitif (S)</label><select id="sel-sens">
    <option value="lokasi" ${S.sensitive_col==='lokasi'?'selected':''}>lokasi (atau wilayah)</option>
    <option value="pekerjaan" ${S.sensitive_col==='pekerjaan'?'selected':''}>pekerjaan</option>
    <option value="kondisi_rumah" ${S.sensitive_col==='kondisi_rumah'?'selected':''}>kondisi_rumah</option>
  </select></div>
  <div class="fld"><label for="sel-cons">Batasan Keadilan (Exp. Gradient)</label><select id="sel-cons">
    <option value="demographic_parity" ${S.constraint_type==='demographic_parity'?'selected':''}>Demographic Parity (bound=0.01)</option>
    <option value="equalized_odds" ${S.constraint_type==='equalized_odds'?'selected':''}>Equalized Odds (bound=0.01)</option>
  </select></div>
</div>
<p class="s" style="margin:12px 0 0">Ambang audit standar: <code>DP Diff &le; 0,10</code>, <code>EO Diff &le; 0,10</code>, dan <code>Disparate Impact &ge; 0,80</code>.</p>
</div>
${S.err?`<div class="err">${esc(S.err)}</div>`:''}
<div class="card"><h3>Kolom Wajib Dataset</h3><table><tr><th>penghasilan</th><th>jumlah_tanggungan</th><th>pekerjaan</th><th>kondisi_rumah</th><th>lokasi</th><th>layak</th></tr>
<tr><td>1500000</td><td>4</td><td>Buruh Harian</td><td>Tidak Layak</td><td>Desa</td><td>1 / Layak</td></tr></table>
<p class="s" style="margin:12px 0 0">Alias kolom yang otomatis dikenali: <code>penghasilan_bulanan_rp</code>, <code>tanggungan</code>, <code>wilayah</code>, dan <code>status_kelayakan_mustahik</code>.</p></div></div>
<div class="dark">${CV}<div class="m" style="display:flex;justify-content:space-between;padding:6px 20px"><span>Kelompok Acuan</span><span>Kelompok Dipantau</span></div>
<h3 style="font:700 16px var(--mono);text-align:center;margin:10px 0 6px">Audit &amp; Mitigasi Bias Berbasis Backend</h3><p class="m" style="text-align:center">Seluruh pelatihan, evaluasi metrik keadilan, dan dua eksperimen debiasing dijalankan oleh server Python FastAPI.</p>
${[['Dua Jalur Debiasing Terpisah','Reweighing (Pre-processing) & Exponentiated Gradient (In-processing)'],['Audit Metrik Lengkap','Demographic Parity, Equalized Odds & Disparate Impact (min/max)'],['Simulasi Individu Langsung','Bandingkan keputusan Baseline, Reweighing & Exp. Gradient']].map(a=>`<div class="chk"><i>✓</i><div><b>${a[0]}</b><small>${a[1]}</small></div></div>`).join('')}</div></div>
<div style="text-align:center;margin-top:30px"><button class="btn p" ${(!S.file||S.loading)?'disabled':''} onclick="runAnalysis()">${S.loading?'Menjalankan audit & dua debiaser...':'Mulai analisis →'}</button></div>`;
},
2(){
  const R=S.R,ds=R.dataset_summary,tp=(ds.train_rows/ds.total_rows)*100;
  const groups=getOrderedGroups(R);
  const groupText=groups.map(g=>`${esc(g)}: ${N(ds.group_counts[g])}`).join(' · ');
  return`<h1>Data berhasil diolah server</h1><p class="sub">Dataset <code>${esc(ds.filename)}</code> telah dibersihkan dan dibagi oleh backend menjadi data latih dan data uji.</p>
<div class="g4">${[['Baris digunakan',N(ds.total_rows)],['Baris dikeluarkan',N(ds.dropped_rows)],['Fitur model',ds.features.length],['Kelompok ('+esc(ds.sensitive_attribute)+')',groups.length+' kategori']].map(a=>`<div class="card"><div class="lbl">${a[0]}</div><div class="stat">${a[1]}</div></div>`).join('')}</div>
<div class="g2" style="margin-top:16px"><div class="card"><h3>Peran kolom &amp; sebaran kelompok</h3><p class="s">${groupText}</p><table>
<tr><td><span class="tag t1">Keputusan</span><br><small class="lbl">Target kelayakan</small></td><td><code>layak</code></td></tr>
<tr><td><span class="tag t2">Atribut Sensitif</span><br><small class="lbl">Kolom pengelompokan</small></td><td><code>${esc(ds.sensitive_attribute)}</code></td></tr>
<tr><td><span class="tag t3">Kelompok Utama</span><br><small class="lbl">Distribusi terbanyak</small></td><td><code>${esc(ds.reference_group)}</code> vs <code>${esc(ds.monitored_group)}</code></td></tr></table></div>
<div class="card"><h3>Fitur untuk prediksi</h3><p class="s">${ds.numeric_features.length} numerik (<code>StandardScaler</code>) &amp; ${ds.categorical_features.length} kategorikal (<code>OneHotEncoder</code>).</p><div class="feat">${ds.features.map(x=>`<div>${esc(x.replace(/_/g,' '))}<small>${esc(x)}</small></div>`).join('')}</div>
<b style="font:600 14px var(--sans);display:block;margin-top:16px">Pembagian data (stratified)</b><div class="split"><i style="width:${tp}%;background:#1b3d2f"></i><i style="flex:1;background:var(--lime)"></i></div>
<div style="display:flex;justify-content:space-between;font:400 13px var(--mono)"><span>● Latih · ${N(ds.train_rows)} (${f(tp,0)}%)</span><span>● Uji · ${N(ds.test_rows)} (${f(100-tp,0)}%)</span></div></div></div>
${gl([1])}${nav(1,nxt(3,'Lanjut: Prediksi'))}`;
},
3(){
  const R=S.R,ds=R.dataset_summary,b=R.before_mitigation;
  return`<h1>Prediksi kelayakan baseline</h1><p class="sub">Model awal (Logistic Regression) dilatih di backend dari label historis, lalu diuji pada data uji terpisah.</p>
<div class="card"><div class="pipe">${[['Data Valid',N(ds.total_rows)+' baris'],['Preprocessing','Scaler & OneHot'],['Pelatihan',N(ds.train_rows)+' baris'],['Pengujian',N(ds.test_rows)+' baris']].map((a,i)=>(i?'<hr>':'')+`<div><div class="n">0${i+1}</div><b>${a[0]}</b><small>${a[1]}</small></div>`).join('')}</div></div>
<div class="g3" style="margin-top:16px"><div class="card"><div class="lbl">Model Baseline</div><h3 style="font-size:20px;margin-top:14px">Logistic Regression</h3><p class="s" style="margin-top:8px"><code>max_iter=1000</code>, <code>random_state=42</code></p></div>
<div class="card dns">${donut(b.accuracy,'#157a62','Akurasi prediksi')}</div><div class="card dns">${donut(b.positive_rate,'#3358ff','Diprediksi layak')}</div></div>
<div class="note" style="margin-top:16px">Akurasi tinggi belum tentu adil. Bias pada label historis akan ikut dipelajari oleh model baseline sebelum proses debiasing.</div>
${gl([2])}${nav(2,nxt(4,'Lanjut: Audit'))}`;
},
4(){
  const R=S.R,ds=R.dataset_summary,b=R.before_mitigation,groups=getOrderedGroups(R);
  const bad=b.is_biased,ref=ds.reference_group,mon=ds.monitored_group;
  const rRef=b.group_metrics[ref]?.selection_rate??0,rMon=b.group_metrics[mon]?.selection_rate??0;
  return`<h1>Audit bias antarkelompok</h1><p class="sub">Evaluasi Fairlearn pada prediksi model baseline untuk atribut sensitif <code>${esc(ds.sensitive_attribute)}</code>.</p>
<div class="g2"><div class="card"><h3>Persentase prediksi layak per kelompok</h3><div class="dns" style="margin:14px 0">${groups.map((g,i)=>donut(b.group_metrics[g].selection_rate,groupColor(g,i,R),g)).join('')}</div>
<span class="badge ${bad?'b1':'b2'}">${bad?'Terindikasi Bias (Perlu Mitigasi)':'Dalam Batas Audit'}</span>
<p class="lbl" style="margin-top:14px">Kelompok <b>${esc(mon)}</b> ${rMon<rRef?'lebih jarang':'lebih sering'} diprediksi layak dibanding <b>${esc(ref)}</b> (${P(rMon)} vs ${P(rRef)}).</p></div>
<div class="card"><h3>Ukuran keadilan (Fairlearn)</h3><p class="s" style="font-family:var(--mono)">Ambang audit: DP &le; 0,10 · EO &le; 0,10 · DI &ge; 0,80.</p>
<div class="mr"><span>Demographic Parity Diff</span><b>${f(b.demographic_parity_diff,4)} / maks. ${f(TH.dp,2)}</b></div>${meter(b.demographic_parity_diff,.25,TH.dp)}
<div class="mr"><span>Equalized Odds Diff</span><b>${f(b.equalized_odds_diff,4)} / maks. ${f(TH.eo,2)}</b></div>${meter(b.equalized_odds_diff,.25,TH.eo)}
<div class="mr"><span>Disparate Impact Ratio (min ÷ max)</span><b>${f(getDI(b),4)} / min. ${f(TH.di,2)}</b></div>${meter(getDI(b),1,TH.di)}
<div class="note ${bad?'bad':''}" style="margin-top:18px">${bad?'Metrik melampaui ambang batas. Lanjutkan ke Langkah 5 untuk melihat hasil dua eksperimen debiasing terpisah.':'Seluruh metrik dalam batas toleransi, namun hasil dua percobaan debiasing tetap dapat ditinjau di langkah berikutnya.'}</div></div></div>
${gl([3,4])}${nav(3,nxt(5,'Lanjut: Mitigasi'))}`;
},
5(){
  const R=S.R,ds=R.dataset_summary,md=R.mitigation_details;
  const rows=md.reweighing.weights;
  const groups=md.reweighing.groups;
  const getW=(g,lbl)=>rows.find(x=>x.group===g&&x.label===lbl)?.weight??1;
  const diA=getDI(R.before_mitigation),diRW=getDI(R.after_reweighing),diEG=getDI(R.after_eg);
  return`<h1>Mitigasi bias: dua eksperimen terpisah</h1><p class="sub">Sesuai rancangan sistem, Reweighing (pre-processing) dan Exponentiated Gradient (in-processing) diuji secara terpisah pada data uji yang sama.</p>
<div class="g2">
  <div class="card"><h3>1. Jalur Reweighing (Pre-processing)</h3><p class="s">Bobot sampel dihitung pada ${N(md.reweighing.n_train)} data latih lalu dilatih ke <code>LogisticRegression(sample_weight=...)</code>.</p>
    <div class="w2" style="margin-top:14px"><span>Kelompok</span><span>Tidak layak (0)</span><span>Layak (1)</span>
    ${groups.map(g=>{const w0=getW(g,0),w1=getW(g,1);return`<span>${esc(g)}</span><div class="c ${w0>1?'h':''}">${f(w0,3)}</div><div class="c ${w1>1?'h':''}">${f(w1,3)}</div>`}).join('')}
    </div>
    <p class="lbl" style="margin-top:16px">Disparate Impact: <b>${f(diA,3)} → ${f(diRW,3)}</b> · DP Diff: <b>${f(R.after_reweighing.demographic_parity_diff,4)}</b></p>
  </div>
  <div class="card"><h3>2. Jalur Exponentiated Gradient (In-processing)</h3><p class="s">Optimasi kendala keadilan langsung saat fitting menggunakan <code>fairlearn.reductions</code>.</p>
    <table>
      <tr><td>Estimator Dasar</td><td><code>LogisticRegression</code></td></tr>
      <tr><td>Fairness Constraint</td><td><code>${esc(CONSTRAINT_LABEL[ds.constraint_type]||ds.constraint_type)}</code></td></tr>
      <tr><td>Toleransi Selisih</td><td><code>difference_bound=0.01</code>, <code>eps=0.005</code></td></tr>
      <tr><td>Prediktor Aktif</td><td><b>${N(md.eg_active_predictors??0)}</b> estimator terbobot</td></tr>
    </table>
    <p class="lbl" style="margin-top:16px">Disparate Impact: <b>${f(diA,3)} → ${f(diEG,3)}</b> · DP Diff: <b>${f(R.after_eg.demographic_parity_diff,4)}</b></p>
  </div>
</div>
${gl([5,6])}${nav(4,nxt(6,'Lanjut: Bandingkan'))}`;
},
6(){
  const R=S.R,ds=R.dataset_summary,a=R.before_mitigation,rw=R.after_reweighing,eg=R.after_eg,n=R.without_sensitive;
  const diA=getDI(a),diRW=getDI(rw),diEG=getDI(eg),diN=getDI(n);
  const groups=getOrderedGroups(R);
  const rec=ds.recommended_method;
  const row=(l,v)=>{
    const num=Number(v);
    const st=!Number.isFinite(num)?'':num>=0.80?'background:#dcf3ea;color:var(--grn)':'background:#fde4e0;color:var(--red)';
    return`<div class="rr"><div>${esc(l)}</div><div>${meter(Number.isFinite(num)?Math.min(num,1):0,1,TH.di)}</div><em style="${st}">${f(num,3)}</em></div>`;
  };
  const cats=ds.categories||{};
  const simRes=S.sim;
  const si=S.simInput||{
    penghasilan:1500000,
    jumlah_tanggungan:4,
    pekerjaan:(cats.pekerjaan||[])[0]||'',
    kondisi_rumah:(cats.kondisi_rumah||[])[0]||'',
    lokasi:ds.monitored_group
  };
  return`<h1>Perbandingan hasil eksperimen</h1><p class="sub">Evaluasi berdampingan antara Model Awal, Reweighing, dan Exponentiated Gradient pada data uji yang identik.</p>

<div class="card" style="margin-bottom:16px">
  <h3>Tabel Perbandingan Metrik Fairness &amp; Performa</h3>
  <p class="s">Rekomendasi sistem berdasarkan perbaikan fairness dan toleransi performa: <span class="badge ${rec==='baseline'?'b3':'b2'}">${esc(METHOD_LABEL[rec]||rec)}</span></p>
  <table>
    <tr>
      <th>Model / Metode</th>
      <th>Akurasi</th>
      <th>DP Diff (&le;0,10)</th>
      <th>EO Diff (&le;0,10)</th>
      <th>Disparate Impact (&ge;0,80)</th>
      <th>Status Audit</th>
    </tr>
    <tr>
      <td><b>Model Awal (Baseline)</b></td>
      <td>${P(a.accuracy)}</td>
      <td>${f(a.demographic_parity_diff,4)}</td>
      <td>${f(a.equalized_odds_diff,4)}</td>
      <td>${f(diA,4)}</td>
      <td><span class="badge ${a.is_biased?'b1':'b2'}">${a.is_biased?'Bias':'Adil'}</span></td>
    </tr>
    <tr>
      <td><b>Reweighing (Pre-processing)</b></td>
      <td>${P(rw.accuracy)}</td>
      <td>${f(rw.demographic_parity_diff,4)}</td>
      <td>${f(rw.equalized_odds_diff,4)}</td>
      <td>${f(diRW,4)}</td>
      <td><span class="badge ${rw.is_biased?'b1':'b2'}">${rw.is_biased?'Bias':'Adil'}</span></td>
    </tr>
    <tr>
      <td><b>Exponentiated Gradient (In-processing)</b></td>
      <td>${P(eg.accuracy)}</td>
      <td>${f(eg.demographic_parity_diff,4)}</td>
      <td>${f(eg.equalized_odds_diff,4)}</td>
      <td>${f(diEG,4)}</td>
      <td><span class="badge ${eg.is_biased?'b1':'b2'}">${eg.is_biased?'Bias':'Adil'}</span></td>
    </tr>
  </table>
</div>

<div class="g3" style="margin-top:16px">
  <div class="card"><h3>1. Model Awal</h3><div class="dns">${groups.map((g,i)=>donut(a.group_metrics[g].selection_rate,groupColor(g,i,R),g)).join('')}</div></div>
  <div class="card"><h3>2. Setelah Reweighing</h3><div class="dns">${groups.map((g,i)=>donut(rw.group_metrics[g].selection_rate,groupColor(g,i,R),g)).join('')}</div></div>
  <div class="card"><h3>3. Setelah Exp. Gradient</h3><div class="dns">${groups.map((g,i)=>donut(eg.group_metrics[g].selection_rate,groupColor(g,i,R),g)).join('')}</div></div>
</div>

<div class="g2" style="margin-top:16px">
  <div class="card"><h3>Disparate Impact Ratio (min ÷ max)</h3>${row('Model awal',diA)}${row('Reweighing',diRW)}${row('Exp. Gradient',diEG)}${row('Tanpa '+ds.sensitive_attribute,diN)}<p class="lbl">Ambang minimum audit &ge; 0,80 (ideal mendekati 1,00).</p></div>
  <div class="lime"><span class="lbl" style="color:#33423a">Kesimpulan &amp; Amanah Amil</span><h3>Menghapus atribut sensitif belum tentu menghilangkan bias.</h3><p style="font-size:14px;line-height:1.6;margin:0">Rasio ${f(diN,3)} pada model tanpa kolom <code>${esc(ds.sensitive_attribute)}</code> menunjukkan kesenjangan dapat bertahan melalui fitur proksi. Hasil aplikasi ini merupakan alat bantu audit dan tidak menggantikan verifikasi akhir amil zakat.</p></div>
</div>

<div class="card" style="margin-top:16px"><h3>Simulasi Prediksi Individu (<code>/api/predict-single</code>)</h3><p class="s">Uji satu profil mustahik sekaligus pada Model Baseline, Reweighing, dan Exponentiated Gradient.</p>
<form id="sim-form">
<div class="sim-grid">
  <div class="fld"><label for="sim-inc">Penghasilan</label><input id="sim-inc" type="number" step="any" min="0" required value="${esc(si.penghasilan)}"></div>
  <div class="fld"><label for="sim-dep">Jumlah Tanggungan</label><input id="sim-dep" type="number" step="1" min="0" required value="${esc(si.jumlah_tanggungan)}"></div>
  <div class="fld"><label for="sim-job">Pekerjaan</label><select id="sim-job">${(cats.pekerjaan||[]).map(v=>`<option value="${esc(v)}" ${v===si.pekerjaan?'selected':''}>${esc(v)}</option>`).join('')}</select></div>
  <div class="fld"><label for="sim-home">Kondisi Rumah</label><select id="sim-home">${(cats.kondisi_rumah||[]).map(v=>`<option value="${esc(v)}" ${v===si.kondisi_rumah?'selected':''}>${esc(v)}</option>`).join('')}</select></div>
  <div class="fld"><label for="sim-loc">Lokasi</label><select id="sim-loc">${(cats.lokasi||[]).map(v=>`<option value="${esc(v)}" ${v===si.lokasi?'selected':''}>${esc(v)}</option>`).join('')}</select></div>
</div>
<div style="margin-top:14px;display:flex;gap:12px;align-items:center;flex-wrap:wrap"><button class="btn d" type="submit" ${S.simLoading?'disabled':''}>${S.simLoading?'Memprediksi...':'Simulasikan Keputusan'}</button>${S.simErr?`<span class="err" style="margin:0">${esc(S.simErr)}</span>`:''}</div>
</form>
${simRes?`<div class="sim-res">
  <div><div class="lbl">1. Model Baseline</div><div style="margin-top:6px"><span class="badge ${simRes.prediction_before_mitigation==='Layak'?'b2':'b1'}">${esc(simRes.prediction_before_mitigation)}</span></div><div class="lbl" style="margin-top:6px">Probabilitas layak: ${P(simRes.probability_before_mitigation)}</div></div>
  <div><div class="lbl">2. Reweighing</div><div style="margin-top:6px"><span class="badge ${simRes.prediction_after_reweighing==='Layak'?'b2':'b1'}">${esc(simRes.prediction_after_reweighing)}</span></div><div class="lbl" style="margin-top:6px">Probabilitas layak: ${P(simRes.probability_after_reweighing)}</div></div>
  <div><div class="lbl">3. Exponentiated Gradient</div><div style="margin-top:6px"><span class="badge ${simRes.prediction_after_eg==='Layak'?'b2':'b1'}">${esc(simRes.prediction_after_eg)}</span></div><div class="lbl" style="margin-top:6px">Probabilitas layak: ${P(simRes.probability_after_eg)}</div></div>
</div>`:''}
</div>
${gl([2,3,4,5,6])}${nav(5,`<button class="btn d" onclick="reset()">Analisis data lain</button>`)}`;
}
};

/* ===== panduan ===== */
const bx=(t,h,c='')=>`<div class="bx ${c}"><div class="k">${t.toUpperCase()}</div>${h}</div>`;
function guide(k){
  const R=S.R,ds=R.dataset_summary,a=R.before_mitigation,rwM=R.after_reweighing,egM=R.after_eg;
  const ref=ds.reference_group,mon=ds.monitored_group;
  const rA_ref=a.group_metrics[ref]?.selection_rate??0,rA_mon=a.group_metrics[mon]?.selection_rate??0;
  const tprA_ref=a.group_metrics[ref]?.tpr??0,tprA_mon=a.group_metrics[mon]?.tpr??0;
  const fprA_ref=a.group_metrics[ref]?.fpr??0,fprA_mon=a.group_metrics[mon]?.fpr??0;
  const rw=R.mitigation_details.reweighing;
  const getRow=(g,l)=>rw.weights.find(x=>x.group===g&&x.label===l);
  const rwMon1=getRow(mon,1),rwRef1=getRow(ref,1),rwMon0=getRow(mon,0),rwRef0=getRow(ref,0);
  const diA=getDI(a),diRW=getDI(rwM),diEG=getDI(egM);
  const trainPct=Math.round((ds.train_rows/ds.total_rows)*100);
  const testPct=100-trainPct;

  const D={
  1:['Dari file ke data siap latih','Satu baris mewakili satu calon penerima. Backend membagi data secara stratified menjadi data latih dan data uji.',
   `Data latih = ${trainPct}% × N\nData uji   = ${testPct}% × N\nN = jumlah baris valid setelah pembersihan`,
   [bx('Hitung dengan angka di layar',`1. Baris digunakan: ${N(ds.raw_rows)} − ${N(ds.dropped_rows)} = ${N(ds.total_rows)}.<br>2. Data latih: ${N(ds.train_rows)} baris (${trainPct}%).<br>3. Data uji: ${N(ds.test_rows)} baris (${testPct}%).<br>4. ${esc(ref)} + ${esc(mon)}: ${N(ds.group_counts[ref])} + ${N(ds.group_counts[mon])} baris.`),
    bx('Arti kolom',`<code>${esc(ds.sensitive_attribute)}</code>: atribut sensitif.<br><code>layak</code>: 1 = layak, 0 = tidak layak menurut label simulasi.`),
    bx('Catatan persiapan data',`Pemisahan dilakukan sebelum normalisasi (`+'`train_test_split(..., test_size=0.25, random_state=42, stratify=y)`'+`). Fitur numerik memakai StandardScaler dan fitur kategorikal memakai OneHotEncoder pada data latih.`,'g')]],
  2:['Apa arti akurasi '+P(a.accuracy)+'?','Akurasi menilai kecocokan prediksi model baseline dengan label acuan pada data uji.',
   'Akurasi = (prediksi benar ÷ N uji) × 100%\nPrediksi layak = (jumlah prediksi 1 ÷ N uji) × 100%',
   [bx('Hitung dengan angka di layar',`${N(a.correct_count)} benar dari ${N(a.total_count)}: ${N(a.correct_count)} ÷ ${N(a.total_count)} × 100% = ${P(a.accuracy)}.<br>Prediksi layak pada data uji: ${P(a.positive_rate)}.`),
    bx('Model baseline','Pipeline Scikit-Learn: ColumnTransformer (StandardScaler + OneHotEncoder) diikuti LogisticRegression(max_iter=1000, random_state=42).'),
    bx('Batas interpretasi','Akurasi tinggi tidak otomatis berarti adil: model baseline dapat meniru ketimpangan dari data historis.','g')]],
  3:['Seberapa jauh peluangnya berbeda?','Demographic Parity Difference (Fairlearn) mengukur selisih terbesar persentase prediksi layak antarkelompok.',
   'r kelompok = prediksi layak ÷ total kelompok\nDP difference = maks(r) − min(r)',
   [bx('Hitung dengan angka di layar',`Model Awal (${esc(ref)} vs ${esc(mon)}): ${P(rA_ref)} vs ${P(rA_mon)} → DP = ${f(a.demographic_parity_diff,4)}.<br>Setelah Reweighing: DP = ${f(rwM.demographic_parity_diff,4)}.<br>Setelah Exponentiated Gradient: DP = ${f(egM.demographic_parity_diff,4)}.`),
    bx('Cara membaca','0 berarti tingkat seleksi sama antarkelompok. Semakin dekat ke 0, semakin kecil kesenjangannya.'),
    bx('Catatan penting','Ambang 0,10 merupakan batas toleransi audit yang ditetapkan dalam rancangan pengujian sistem ini.','g')]],
  4:['Apakah pola kesalahannya setara?','Equalized Odds Difference (Fairlearn) membandingkan selisih TPR dan FPR antarkelompok.',
   'TPR = TP ÷ (TP + FN)\nFPR = FP ÷ (FP + TN)\nEO = maks(selisih TPR, selisih FPR)',
   [bx('Hitung dengan data Anda (model awal)',`${esc(ref)}: TPR ${f(tprA_ref,3)}, FPR ${f(fprA_ref,3)}.<br>${esc(mon)}: TPR ${f(tprA_mon,3)}, FPR ${f(fprA_mon,3)}.<br>Model Awal EO = ${f(a.equalized_odds_diff,4)} · Reweighing EO = ${f(rwM.equalized_odds_diff,4)} · Exp. Gradient EO = ${f(egM.equalized_odds_diff,4)}.`),
    bx('Arti simbol','TP: label 1, prediksi 1. FN: label 1, prediksi 0. FP: label 0, prediksi 1. TN: label 0, prediksi 0.'),
    bx('Perlu diperhatikan','Equalized Odds memastikan baik calon yang memang layak maupun yang tidak layak diperlakukan setara antarkelompok.','g')]],
  5:['Bagaimana Reweighing & Exponentiated Gradient bekerja?','Kedua metode dijalankan secara terpisah pada data latih dan diuji pada data uji yang identik.',
   'Reweighing: w(s,y) = (P(S=s) × P(Y=y)) ÷ P(S=s, Y=y)\nExp. Gradient: min error(h) s.t. constraint <= 0.01',
   [rwMon1 && rwRef1
     ? bx('Bobot Reweighing pada data latih Anda',`${esc(mon)}–Layak = ${f(rwMon1.weight,3)} · ${esc(ref)}–Layak = ${f(rwRef1.weight,3)}<br>${esc(mon)}–Tidak layak = ${f(rwMon0?.weight,3)} · ${esc(ref)}–Tidak layak = ${f(rwRef0?.weight,3)}`)
     : bx('Bobot Reweighing','Dihitung proporsional berdasarkan frekuensi kelompok dan label pada data latih.'),
    bx('Ringkasan Exponentiated Gradient',`Estimator dasar: LogisticRegression(max_iter=1000, random_state=42).<br>Batasan: ${esc(CONSTRAINT_LABEL[ds.constraint_type]||ds.constraint_type)} (difference_bound=0.01, eps=0.005).<br>Jumlah prediktor aktif terbobot: ${N(R.mitigation_details.eg_active_predictors??0)}.`),
    bx('Data yang digunakan','Seluruh proses debiasing hanya menggunakan data latih (`X_train`, `y_train`, `s_train`), tidak menyentuh data uji (`X_test`).','g')]],
  6:['Apa arti Disparate Impact Ratio?','Sesuai rancangan sistem, Disparate Impact membagi selection rate kelompok terendah dengan selection rate kelompok tertinggi.',
   'DIR = min(selection_rate) ÷ max(selection_rate)\nRasio ideal = 1,00 (ambang audit >= 0,80)',
   [bx('Hitung dengan angka di layar',`Model Awal: ${P(a.min_selection_rate)} ÷ ${P(a.max_selection_rate)} = ${f(diA,3)}.<br>Reweighing: ${P(rwM.min_selection_rate)} ÷ ${P(rwM.max_selection_rate)} = ${f(diRW,3)}.<br>Exponentiated Gradient: ${P(egM.min_selection_rate)} ÷ ${P(egM.max_selection_rate)} = ${f(diEG,3)}.`),
    bx('Cara membaca','Nilai berkisar antara 0,00 sampai 1,00. Semakin mendekati 1,00 berarti perbedaan tingkat kelulusan antarkelompok semakin kecil.'),
    bx('Catatan presisi','Rasio dihitung di backend Python dari probabilitas seleksi penuh sebelum dibulatkan untuk tampilan.','g')]]
  }[k];
  $('#gd').innerHTML=`<div class="k">PANDUAN 0${k}</div><h2>${D[0]}</h2><p style="color:var(--mut);margin:0">${D[1]}</p><pre>${D[2]}</pre>${D[3].join('')}<button class="btn w" onclick="$('#dlg').close()">← Kembali ke ringkasan analisis</button>`;
  $('#dlg').showModal();
}

/* ===== kontrol ===== */
async function runAnalysis(){
  if(!S.file){S.err='Pilih file dataset (.csv atau .xlsx) terlebih dahulu.';render();return}
  S.err='';S.loading=true;S.sim=null;S.simInput=null;S.simErr='';render();
  try{
    const fd=new FormData();
    fd.append('file',S.file);
    fd.append('sensitive_col',S.sensitive_col);
    fd.append('constraint_type',S.constraint_type);
    const res=await fetch(`${API_BASE}/api/audit-mitigate`,{method:'POST',body:fd});
    const data=await res.json().catch(()=>({}));
    if(!res.ok)throw new Error(data.detail||`Server mengembalikan error (${res.status}).`);
    S.R=data;S.loading=false;S.reach=Math.max(S.reach,2);go(2);
  }catch(e){
    S.loading=false;
    S.err=e?.message||'Gagal terhubung ke backend FastAPI. Pastikan server berjalan.';
    render();
  }
}

async function runSinglePrediction(ev){
  ev.preventDefault();
  const payload={
    penghasilan:parseFloat($('#sim-inc').value),
    jumlah_tanggungan:parseInt($('#sim-dep').value,10),
    pekerjaan:$('#sim-job').value,
    kondisi_rumah:$('#sim-home').value,
    lokasi:$('#sim-loc').value
  };
  S.simInput=payload;
  S.simErr='';S.simLoading=true;render();
  try{
    const res=await fetch(`${API_BASE}/api/predict-single`,{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify(payload)
    });
    const data=await res.json().catch(()=>({}));
    if(!res.ok)throw new Error(data.detail||`Gagal melakukan prediksi (${res.status}).`);
    S.sim=data;S.simLoading=false;render();
  }catch(e){
    S.simLoading=false;
    S.simErr=e?.message||'Gagal menghubungi endpoint /api/predict-single.';
    render();
  }
}

function pickFile(file){
  if(!file)return;
  const name=file.name.toLowerCase();
  if(!name.endsWith('.csv')&&!name.endsWith('.xlsx')){
    S.err='Format file tidak didukung. Gunakan file .csv atau .xlsx.';render();return;
  }
  S.file=file;S.err='';render();
}

function go(s){S.step=s;S.reach=Math.max(S.reach,s);render();scrollTo(0,0)}
function reset(){
  S={...S,step:1,reach:1,file:null,R:null,sim:null,simInput:null,simErr:'',err:'',loading:false};
  render();
}

function render(){
  $('#nav').innerHTML=STEPS.map((t,i)=>{const n=i+1,c=n===S.step?'on':n<S.step?'done':'';
    return`<button class="${c}" ${n>1&&!S.R?'disabled':''} onclick="go(${n})">${n<S.step?'✓ ':'0'+n+' '}${t}</button>`}).join('');
  $('#ls').textContent=`LANGKAH ${S.step} DARI 6`;$('#prog').style.width=(S.step/6*100)+'%';
  $('#app').innerHTML=V[S.step]();
  if(S.step===1){
    const dz=$('#dz'),fi=$('#fi');
    fi.onchange=()=>pickFile(fi.files[0]);
    dz.ondragover=e=>{e.preventDefault();dz.classList.add('hv')};
    dz.ondragleave=()=>dz.classList.remove('hv');
    dz.ondrop=e=>{e.preventDefault();dz.classList.remove('hv');pickFile(e.dataTransfer.files[0])};
    $('#sel-sens').onchange=e=>{S.sensitive_col=e.target.value};
    $('#sel-cons').onchange=e=>{S.constraint_type=e.target.value};
  }
  if(S.step===6){
    const form=$('#sim-form');
    if(form)form.onsubmit=runSinglePrediction;
  }
}
render();