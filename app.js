'use strict';
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const LS={get:k=>{try{return localStorage.getItem(k)}catch(e){return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}},del:k=>{try{localStorage.removeItem(k)}catch(e){}}};
const SCOPE='https://www.googleapis.com/auth/drive.readonly';
const IDLE_MS=10*60*1000;
const TEST=location.hash==='#test';
let token='',tokenClient=null,DB=null,user=null,fileId=LS.get('fileId')||'',lastAct=Date.now(),calcC=null,state={q:'',zero:false,tab:'stok'};
const fold=s=>String(s||'').replace(/İ/g,'i').replace(/I/g,'i').replace(/ı/g,'i').toLocaleLowerCase('tr').replace(/ş/g,'s').replace(/ğ/g,'g').replace(/ü/g,'u').replace(/ö/g,'o').replace(/ç/g,'c');
const M=cm=>(cm/100).toLocaleString('tr-TR',{minimumFractionDigits:2,maximumFractionDigits:2});
const day=s=>s?String(s).slice(0,10).split('-').reverse().join('.'):'';
const main=h=>{$('#main').innerHTML=h};
const toast=t=>{const e=document.createElement('div');e.textContent=t;e.style.cssText='position:fixed;bottom:20px;left:50%;transform:translateX(-50%);background:#172b4d;color:#fff;padding:10px 16px;border-radius:10px;z-index:50';document.body.appendChild(e);setTimeout(()=>e.remove(),2500)};
document.addEventListener('click',()=>lastAct=Date.now(),true);document.addEventListener('keydown',()=>lastAct=Date.now(),true);
setInterval(()=>{if(DB&&Date.now()-lastAct>IDLE_MS)lock('10 dakika işlem yapılmadığı için kilitlendi.')},15000);
function lock(msg){DB=null;user=null;calcC=null;$('#sheet').style.display='none';stopCam();setBar(false);login(msg)}
function setBar(on){$('#out').hidden=!on;$('#refresh').hidden=!on}

/* ---- Google / Drive ---- */
function needClientId(){return !window.AYAR||!AYAR.clientId||AYAR.clientId.startsWith('BURAYA')}
function waitGsi(){return new Promise((ok,no)=>{let n=0;const t=setInterval(()=>{if(window.google&&google.accounts&&google.accounts.oauth2){clearInterval(t);ok()}else if(++n>100){clearInterval(t);no(Error('Google giriş kütüphanesi yüklenemedi. İnternet bağlantınızı kontrol edin.'))}},100)})}
function loadGsi(){if(document.getElementById('gsi'))return;const s=document.createElement('script');s.id='gsi';s.src='https://accounts.google.com/gsi/client';s.async=true;document.head.appendChild(s)}
async function getToken(interactive){
 await waitGsi();
 return new Promise((ok,no)=>{
  if(!tokenClient)tokenClient=google.accounts.oauth2.initTokenClient({client_id:AYAR.clientId,scope:SCOPE,callback:()=>{}});
  tokenClient.callback=r=>{if(r.error)no(Error(r.error_description||r.error));else{token=r.access_token;ok(token)}};
  tokenClient.error_callback=e=>no(Error(e.message||e.type||'Google girişi tamamlanamadı'));
  tokenClient.requestAccessToken({prompt:interactive?'select_account':''})})}
async function drive(path,params,asText,retry=true){
 const u=new URL('https://www.googleapis.com/drive/v3/'+path);for(const k in params||{})u.searchParams.set(k,params[k]);
 const r=await fetch(u,{headers:{Authorization:'Bearer '+token}});
 if(r.status===401&&retry){await getToken(false);return drive(path,params,asText,false)}
 if(!r.ok)throw Error('Drive hatası ('+r.status+'). Google hesabınızın dosyaya erişimi olduğundan emin olun.');
 return asText?r.text():r.json()}
async function findFiles(){
 const r=await drive('files',{q:"name='veri.json' and trashed=false",fields:'files(id,name,modifiedTime,parents,owners(displayName))',pageSize:'20',orderBy:'modifiedTime desc'});
 for(const f of r.files){try{const p=await drive('files/'+f.parents[0],{fields:'name'});f.folder=p.name}catch(e){f.folder='?'}}
 return r.files}
async function loadData(){
 if(TEST&&window.__testData){DB=window.__testData;return}
 const txt=await drive('files/'+fileId,{alt:'media'},true);
 DB=JSON.parse(txt);calcC=null}

/* ---- açılış ---- */
function connectScreen(msg){
 setBar(false);
 main(`<div class="box"><h2>Stok</h2><p class="mut">Stok verilerini görmek için önce Google hesabınızla bağlanın (verilerin saklandığı Google Drive hesabı), sonra program kullanıcı adı ve şifrenizle girin.</p>
 ${needClientId()?'<p class="err">Kurulum eksik: ayar.js dosyasında Google istemci kimliği yazılmamış.</p>':''}
 <p class="err" id="e">${esc(msg||'')}</p><button class="p" id="go" ${needClientId()?'disabled':''}>Google ile bağlan</button>
 ${TEST?'<p><input type="file" id="tf"></p>':''}</div>`);
 if(!needClientId())loadGsi();
 $('#go').onclick=async()=>{$('#e').textContent='';try{await getToken(true);await afterToken()}catch(x){$('#e').textContent=x.message}};
 if(TEST)$('#tf').onchange=async e=>{window.__testData=JSON.parse(await e.target.files[0].text());DB=window.__testData;login()}}
async function afterToken(){
 main('<div class="box">Dosya aranıyor...</div>');
 if(!fileId){
  const fs=await findFiles();
  if(!fs.length)throw Error('Drive hesabınızda veri.json dosyası bulunamadı. Programın veri klasörünün bu Google hesabındaki Drive\'da olduğundan emin olun.');
  if(fs.length===1)pick(fs[0].id);
  else{main(`<div class="box"><h2>Veri dosyasını seçin</h2>${fs.map(f=>`<div class="row" data-f="${esc(f.id)}"><div class="t"><b>${esc(f.folder)}</b><small>Son değişiklik: ${esc(day(f.modifiedTime))} ${esc(String(f.modifiedTime).slice(11,16))}</small></div></div>`).join('')}</div>`);
   document.querySelectorAll('[data-f]').forEach(r=>r.onclick=async()=>{pick(r.dataset.f);await afterToken()});return}}
 await loadData();login()}
function pick(id){fileId=id;LS.set('fileId',id)}
async function begin(){
 if(TEST&&window.__testData){login();return}
 if(token&&fileId){try{await afterToken();return}catch(x){token=''}}
 connectScreen()}

/* ---- program girişi ---- */
let fails=0,blockUntil=0;
function login(msg){
 setBar(false);
 main(`<div class="box"><h2>Giriş</h2><p class="mut">Programdaki kullanıcı adı ve şifrenizle girin.</p><p class="err" id="e">${esc(msg||'')}</p>
 <form id="lf"><input name="n" placeholder="Kullanıcı adı" autocomplete="username" autocapitalize="none"><input name="p" type="password" placeholder="Şifre" autocomplete="current-password"><button class="p">Giriş yap</button></form>
 <p class="mut" style="margin-top:12px">Veri: ${esc(DB.savedAt||'')} ${DB.savedBy?'('+esc(DB.savedBy)+')':''}</p>
 ${TEST?'':'<p><a href="#" id="chg" class="mut">Başka veri dosyası seç</a></p>'}</div>`);
 $('#lf').onsubmit=async e=>{e.preventDefault();const n=e.target.n.value.trim(),p=e.target.p.value;
  if(Date.now()<blockUntil){$('#e').textContent='Çok fazla hatalı deneme. '+Math.ceil((blockUntil-Date.now())/1000)+' saniye bekleyin.';return}
  const u=(DB.users||[]).find(x=>x.name.toLowerCase()===n.toLowerCase());
  let ok=false;if(u&&!u.disabled)ok=await checkPw(p,u);
  if(!ok){if(++fails>=5){blockUntil=Date.now()+30000;fails=0}$('#e').textContent=(u&&u.disabled)?'Bu kullanıcı kapatılmış.':'Kullanıcı adı veya şifre hatalı.';return}
  fails=0;user=u;lastAct=Date.now();home()};
 const c=$('#chg');if(c)c.onclick=e=>{e.preventDefault();LS.del('fileId');fileId='';DB=null;begin()}}
async function checkPw(pw,u){
 try{const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveBits']);
  const b=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new TextEncoder().encode(u.salt),iterations:210000},k,256);
  const h=[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
  return h===u.hash}catch(e){return false}}

/* ---- hesaplar ---- */
function calc(){
 if(calcC)return calcC;
 const stock={},res={};
 for(const d of DB.docs||[]){if(d.cancelled)continue;
  const sg=(d.type==='alim'||d.type==='satisiade'||d.type==='sayim')?1:(d.type==='alimiade'||d.type==='satis')?-1:0;
  if(!sg)continue;for(const l of d.lines)stock[l.roll]=(stock[l.roll]||0)+sg*l.cm}
 for(const o of DB.orders||[]){if(o.cancelled)continue;for(const l of o.lines)res[l.roll]=(res[l.roll]||0)+l.cm}
 const src={};for(const d of DB.docs||[])if(!d.cancelled&&d.type==='alim')for(const l of d.lines)if(!src[l.roll])src[l.roll]={name:d.partyName,date:d.date};
 const groups=new Map(),byBc=new Map();
 for(const r of DB.rolls||[]){
  const bc=effBc(r);byBc.set(normBc(bc),r);
  const s=stock[r.id]||0;
  const k=[r.code,r.name,r.color,r.group,r.lot].join('\u0001');
  let g=groups.get(k);if(!g){g={code:r.code,name:r.name,color:r.color,group:r.group,lot:r.lot,rolls:[],m:0,res:0,hay:''};groups.set(k,g)}
  g.rolls.push(r);g.m+=s;g.res+=Math.min(res[r.id]||0,Math.max(s,0));
  g.hay+=' '+fold([r.code,r.name,r.color,r.group,r.lot,r.quality,bc].join(' '))}
 return calcC={stock,res,src,groups:[...groups.values()],byBc}}
function effBc(r){return r.barcode||('D'+String(r.id).padStart(12,'0'))}
function normBc(s){s=String(s||'').trim().toUpperCase();return s.replace(/^K0{3,}([1-9][0-9]*)$/,'$1')}

/* ---- ana ekran ---- */
function home(){
 setBar(true);$('#refresh').onclick=refresh;$('#out').onclick=()=>{DB=null;user=null;calcC=null;connectOrLogin()};
 const s=DB.settings||{};if(s.logo)$('#logo').src=s.logo;
 render()}
function connectOrLogin(){setBar(false);begin()}
async function refresh(){
 if(TEST&&window.__testData){toast('Test verisi');return}
 try{toast('Yenileniyor...');await loadData();toast('Güncellendi');render()}catch(x){toast(x.message)}}
function pendingProds(){
 const got={};for(const d of DB.docs||[])if(!d.cancelled&&d.type==='alim'&&d.prod)for(const i of d.prodLines||[])(got[d.prod]||(got[d.prod]=new Set())).add(i);
 return{got,list:(DB.prods||[]).filter(p=>p.sent)}}
function render(){
 const c=calc(),words=fold(state.q).split(/\s+/).filter(Boolean);
 let rows=c.groups.filter(g=>(state.zero||g.m>0)&&words.every(w=>g.hay.includes(w)));
 rows.sort((a,b)=>String(a.code).localeCompare(String(b.code),'tr',{numeric:true})||String(a.color).localeCompare(String(b.color),'tr',{numeric:true}));
 const tm=rows.reduce((t,g)=>t+g.m,0),tr=rows.reduce((t,g)=>t+g.rolls.filter(r=>(c.stock[r.id]||0)>0).length,0);
 const dt=DB.savedAt?`Veri: ${esc(DB.savedAt)}`:'';
 main(`<div class="tabs"><button data-t="stok" class="${state.tab==='stok'?'on':''}">Stok</button><button data-t="uretim" class="${state.tab==='uretim'?'on':''}">Üretimde</button></div>${state.tab==='stok'?stokHtml(rows,tm,tr,dt):uretimHtml()}`);
 document.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{state.tab=b.dataset.t;render()});
 if(state.tab==='stok'){
  const q=$('#q');q.oninput=()=>{state.q=q.value;clearTimeout(window.__t);window.__t=setTimeout(()=>{render();const n=$('#q');n.focus();n.setSelectionRange(n.value.length,n.value.length)},250)};
  $('#cam1').onclick=()=>scan(code=>onScan(code));
  $('#zero').onchange=e=>{state.zero=e.target.checked;render()};
  document.querySelectorAll('[data-g]').forEach(r=>r.onclick=()=>detail(rows[+r.dataset.g]))}}
function stokHtml(rows,tm,tr,dt){
 return`<div class="bar"><input id="q" type="search" placeholder="Ara: kod, ad, renk, parti, barkod" value="${esc(state.q)}"><button class="s" id="cam1" title="Barkod oku">📷</button></div>
 <p class="mut"><label><input type="checkbox" id="zero" style="width:auto;margin:0 6px 0 0" ${state.zero?'checked':''}>Stoğu olmayanları da göster</label></p>
 <p class="mut">${rows.length} kalem · ${tr} top · <b>${M(tm)} m</b><br>${dt}</p>
 ${rows.slice(0,200).map((g,i)=>`<div class="row ${g.res?'res':''} ${g.m<=0?'zero':''}" data-g="${i}"><div class="t"><b>${esc(g.code)} ${esc(g.name)}</b><small>Renk ${esc(g.color||'-')} ${esc(g.group)} · Parti ${esc(g.lot||'-')}</small></div><div class="m">${M(g.m)} m<small>${g.res?'ayrılan '+M(g.res)+' m':''}</small></div></div>`).join('')}
 ${rows.length>200?`<p class="mut">İlk 200 kalem gösteriliyor, aramayı daraltın.</p>`:''}${rows.length?'':'<p class="mut">Sonuç yok.</p>'}`}
function uretimHtml(){
 const{got,list}=pendingProds();
 const open=list.filter(p=>!p.lines.every((_,i)=>got[p.id]&&got[p.id].has(i))).sort((a,b)=>(a.termin||'9999').localeCompare(b.termin||'9999'));
 if(!open.length)return'<div class="box">Üretimde bekleyen ürün yok.</div>';
 return open.map(p=>`<div class="box"><b>${esc(p.no)}</b> · ${p.kind==='renk'?'Renk':'Üretim'} formu · gönderim ${esc(day(p.sent))}<br><span class="${p.termin&&p.termin<new Date().toISOString().slice(0,10)?'err':''}">Termin: <b>${p.termin?esc(day(p.termin)):'—'}</b></span>${p.note?`<br><span class="mut">${esc(p.note)}</span>`:''}
 ${p.lines.map((l,i)=>{const ok=got[p.id]&&got[p.id].has(i);return`<p style="${ok?'text-decoration:line-through;color:#8a94a6':''}">${esc(l.code)} ${esc(l.name)}${l.color?' / '+esc(l.color)+' '+esc(l.group):''} — <b>${l.meters.toLocaleString('tr-TR')} m</b>${ok?' ✓ geldi':''}</p>`}).join('')}</div>`).join('')}
function sheet(h){$('#sbody').innerHTML=h+'<p><button class="p" id="sx">Kapat</button></p>';$('#sheet').style.display='flex';$('#sx').onclick=()=>$('#sheet').style.display='none';$('#sheet').onclick=e=>{if(e.target.id==='sheet')$('#sheet').style.display='none'}}
function detail(g,hi){
 const c=calc(),{got,list}=pendingProds();
 const pend=[];for(const p of list)p.lines.forEach((l,i)=>{if(got[p.id]&&got[p.id].has(i))return;
  if(g.rolls.some(r=>String(r.code).toLowerCase()===String(l.code).toLowerCase()&&(p.kind==='uretim'||!l.color||String(l.color).toLowerCase()===String(r.color).toLowerCase())))pend.push({p,l})});
 const rs=[...g.rolls].sort((a,b)=>a.id-b.id);
 sheet(`<h2>${esc(g.code)} ${esc(g.name)}</h2><p class="mut">Renk ${esc(g.color||'-')} ${esc(g.group)} · Parti ${esc(g.lot||'-')}<br>${rs.filter(r=>(c.stock[r.id]||0)>0).length} top · <b>${M(g.m)} m</b>${g.res?' · ayrılan '+M(g.res)+' m':''}</p>
 ${pend.length?`<div class="box" style="background:#fff6c9"><b>Üretimde</b>${pend.map(({p,l})=>`<p>${esc(p.no)} · ${l.meters.toLocaleString('tr-TR')} m · termin <b>${p.termin?esc(day(p.termin)):'—'}</b>${p.note?'<br><span class="mut">'+esc(p.note)+'</span>':''}</p>`).join('')}</div>`:''}
 <table><tr><th>Top</th><th>Barkod</th><th>Kalite</th><th class="r">Metre</th><th class="r">Ayrılan</th></tr>
 ${rs.map(r=>`<tr style="${hi&&hi.id===r.id?'background:#d6f5df;font-weight:700':''}${(c.stock[r.id]||0)<=0?';opacity:.5':''}"><td>${r.id}</td><td>${esc(effBc(r))}</td><td>${esc(r.quality)}</td><td class="r">${M(c.stock[r.id]||0)}</td><td class="r">${M(Math.min(c.res[r.id]||0,Math.max(c.stock[r.id]||0,0)))}</td></tr>`).join('')}</table>`)}
function onScan(code){
 const c=calc(),r=c.byBc.get(normBc(code));
 if(!r){sheet(`<h2>Bulunamadı</h2><p>Okunan barkod: <b>${esc(code)}</b></p><p class="mut">Bu barkod stok kayıtlarında yok.</p>`);return}
 const g=c.groups.find(g=>g.rolls.includes(r));const s=c.stock[r.id]||0,sr=c.src[r.id];
 detail(g,r);
 $('#sbody').insertAdjacentHTML('afterbegin',`<div class="box" style="background:#d6f5df"><b>Okunan: ${esc(code)}</b><br>Top ${r.id} · ${s>0?'<b>'+M(s)+' m</b> stokta':'<b class="err">stokta yok (0 m)</b>'}${sr?'<br><span class="mut">Alındığı yer: '+esc(sr.name||'')+' '+esc(day(sr.date))+'</span>':''}</div>`)}

/* ---- kamera ---- */
let stream=null,camTimer=0,detector=null,cand=null;
function stopCam(){clearInterval(camTimer);camTimer=0;if(stream){stream.getTracks().forEach(t=>t.stop());stream=null}$('#cam').style.display='none'}
$('#camx').onclick=stopCam;
async function scan(cb){
 const st=$('#camst');
 if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){toast('Kamera için güvenli (https) bağlantı gerekir.');return}
 try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}},audio:false})}
 catch(e){toast('Kamera açılamadı: izin verilmemiş olabilir.');return}
 const v=$('#vid');v.srcObject=stream;$('#cam').style.display='flex';st.textContent='Barkodu çerçeveye getirin';
 try{await v.play()}catch(e){}
 if(!detector&&'BarcodeDetector' in window){try{const f=await BarcodeDetector.getSupportedFormats();const want=['code_128','ean_13','ean_8','code_39','itf','upc_a','qr_code'].filter(x=>f.includes(x));if(want.length)detector=new BarcodeDetector({formats:want})}catch(e){}}
 cand=null;const cv=document.createElement('canvas'),cx=cv.getContext('2d',{willReadFrequently:true});let busy=false;
 camTimer=setInterval(async()=>{
  if(busy||!v.videoWidth)return;busy=true;
  try{let code=null;
   if(detector){try{const r=await detector.detect(v);if(r.length)code=r[0].rawValue}catch(e){}}
   if(!code){const w=Math.min(v.videoWidth,1280),h=Math.round(v.videoHeight*w/v.videoWidth);cv.width=w;cv.height=h;cx.drawImage(v,0,0,w,h);
    const c2=decode128Image(cx.getImageData(0,0,w,h).data,w,h);
    if(c2&&c2===cand){code=c2}else cand=c2||cand&&null} // yanlış okumayı önlemek için aynı değer iki kez okunmalı
   if(code){if(navigator.vibrate)navigator.vibrate(60);stopCam();cb(code)}}
  finally{busy=false}},150)}

if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
begin();
