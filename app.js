'use strict';
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const LS={get:k=>{try{return localStorage.getItem(k)}catch(e){return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}},del:k=>{try{localStorage.removeItem(k)}catch(e){}}};
const SCOPE='https://www.googleapis.com/auth/drive.readonly';
const IDLE_MS=10*60*1000;
const TEST=location.hash==='#test';
let token='',tokenClient=null,DB=null,user=null,fileId=LS.get('fileId')||'',lastAct=Date.now(),calcC=null,state={q:'',zero:false,tab:'stok',lv:0,sel:[null,null,null]},acct=LS.get('acct')||'',forceSel=false,deferred=null;
const fold=s=>String(s||'').replace(/İ/g,'i').replace(/I/g,'i').replace(/ı/g,'i').toLocaleLowerCase('tr').replace(/ş/g,'s').replace(/ğ/g,'g').replace(/ü/g,'u').replace(/ö/g,'o').replace(/ç/g,'c');
const M=cm=>(cm/100).toLocaleString('tr-TR',{minimumFractionDigits:2,maximumFractionDigits:2});
const day=s=>s?String(s).slice(0,10).split('-').reverse().join('.'):'';
const main=(h,fix)=>{const m=$('#main');m.className=fix?'fix':'';m.innerHTML=h;m.scrollTop=0};
const toast=t=>{const e=document.createElement('div');e.textContent=t;e.style.cssText='position:fixed;bottom:20px;left:50%;transform:translateX(-50%);background:#172b4d;color:#fff;padding:10px 16px;border-radius:10px;z-index:50';document.body.appendChild(e);setTimeout(()=>e.remove(),2500)};
document.addEventListener('click',()=>lastAct=Date.now(),true);document.addEventListener('keydown',()=>lastAct=Date.now(),true);
setInterval(()=>{if(DB&&Date.now()-lastAct>IDLE_MS)lock('10 dakika işlem yapılmadığı için kilitlendi.')},15000);
function lock(msg){DB=null;user=null;calcC=null;state.sel=[null,null,null];state.lv=0;state.q='';$('#sheet').style.display='none';stopCam();setBar(false);login(msg)}
function setBar(on){$('#out').hidden=!on;$('#refresh').hidden=!on}

/* ---- Google / Drive ---- */
function needClientId(){return !window.AYAR||!AYAR.clientId||AYAR.clientId.startsWith('BURAYA')}
function waitGsi(){return new Promise((ok,no)=>{let n=0;const f=()=>{if(window.google&&google.accounts&&google.accounts.oauth2)ok();else if(++n>100)no(Error('Google giriş kütüphanesi yüklenemedi. İnternet bağlantınızı kontrol edin.'));else setTimeout(f,100)};f()})}
function loadGsi(){if(document.getElementById('gsi'))return;const s=document.createElement('script');s.id='gsi';s.src='https://accounts.google.com/gsi/client';s.async=true;document.head.appendChild(s)}
async function getToken(){
 await waitGsi();
 return new Promise((ok,no)=>{
  if(!tokenClient)tokenClient=google.accounts.oauth2.initTokenClient({client_id:AYAR.clientId,scope:SCOPE,callback:()=>{}});
  tokenClient.callback=r=>{if(r.error)no(Error(r.error_description||r.error));else{token=r.access_token;ok(token)}};
  tokenClient.error_callback=e=>no(Error(e.message||e.type||'Google girişi tamamlanamadı'));
  const o=(acct&&!forceSel)?{prompt:'',hint:acct}:{prompt:'select_account'};
  tokenClient.requestAccessToken(o)})}
async function drive(path,params,asText,retry=true){
 const u=new URL('https://www.googleapis.com/drive/v3/'+path);for(const k in params||{})u.searchParams.set(k,params[k]);
 const r=await fetch(u,{headers:{Authorization:'Bearer '+token}});
 if(r.status===401&&retry){await getToken();return drive(path,params,asText,false)}
 if(!r.ok)throw Error('Drive hatası ('+r.status+'). Google hesabınızın dosyaya erişimi olduğundan emin olun.');
 return asText?r.text():r.json()}
async function findFiles(){
 const r=await drive('files',{q:"name='veri.json' and trashed=false",fields:'files(id,name,modifiedTime,parents)',pageSize:'20',orderBy:'modifiedTime desc'});
 for(const f of r.files){try{const p=await drive('files/'+f.parents[0],{fields:'name'});f.folder=p.name}catch(e){f.folder='?'}}
 return r.files}
async function loadData(){
 if(TEST&&window.__testData){DB=window.__testData;calcC=null;return}
 const txt=await drive('files/'+fileId,{alt:'media'},true);
 DB=JSON.parse(txt);calcC=null}
function pick(id){fileId=id;LS.set('fileId',id)}

/* ---- yükleme (kur) ---- */
const isStandalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const isIOS=()=>/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferred=e;const b=$('#inst');if(b)b.hidden=false});
window.addEventListener('appinstalled',()=>{deferred=null;const b=$('#inst');if(b)b.hidden=true;toast('Uygulama yüklendi')});
async function install(){
 if(deferred){deferred.prompt();try{await deferred.userChoice}catch(e){}deferred=null;return}
 if(isIOS())sheet(`<h2>iPhone / iPad'e yükle</h2><p>1. Bu sayfayı <b>Safari</b> ile açın (diğer tarayıcılarda seçenek çıkmayabilir).</p><p>2. Alttaki <b>Paylaş</b> düğmesine (kare ve yukarı ok) basın.</p><p>3. Listeyi kaydırıp <b>Ana Ekrana Ekle</b>'ye, sonra <b>Ekle</b>'ye basın.</p>`);
 else sheet(`<h2>Telefona yükle</h2><p>1. Tarayıcının sağ üstündeki <b>⋮</b> menüsüne basın.</p><p>2. <b>Uygulamayı yükle</b> veya <b>Ana ekrana ekle</b> seçeneğine basın.</p><p class="mut">Seçenek görünmüyorsa Chrome'u güncelleyin ve sayfayı bir kez kapatıp yeniden açın.</p>`)}

/* ---- program girişi (önce bu açılır) ---- */
let fails=0,blockUntil=0;
function login(msg){
 setBar(false);
 const hasAcct=!!acct&&!forceSel;
 main(`<div class="box"><h2>Giriş</h2><p class="mut">Programdaki kullanıcı adı ve şifrenizle girin.</p><p class="err" id="e">${esc(msg||'')}</p>
 <form id="lf"><input name="n" placeholder="Kullanıcı adı" autocomplete="username" autocapitalize="none"><input name="p" type="password" placeholder="Şifre" autocomplete="current-password"><button class="p" id="lb">Giriş yap</button></form>
 ${needClientId()?'<p class="err">Kurulum eksik: ayar.js dosyasında Google istemci kimliği yazılmamış.</p>':''}
 ${TEST?'<p><input type="file" id="tf"></p>':''}</div>
 ${isStandalone()?'':'<button class="s" id="inst" style="width:100%;margin-bottom:12px" '+(deferred||isIOS()?'':'')+'>📲 Uygulamayı yükle</button>'}
 <div class="box mut" style="font-size:13px">${hasAcct?'Google hesabı: <b>'+esc(acct)+'</b> (kayıtlı)':'Google hesabı henüz seçilmedi; ilk girişte hesap seçme ekranı açılır.'}${DB&&DB.savedAt?'<br>Veri: '+esc(DB.savedAt):''}
 <br>Verilerin bulunduğu Google hesabı bu değilse: <a href="#" id="chg">Başka Google hesabıyla gir</a></div>`);
 if(!needClientId()&&!TEST)loadGsi();
 const ib=$('#inst');if(ib)ib.onclick=install;
 $('#lf').onsubmit=async e=>{e.preventDefault();const n=e.target.n.value.trim(),p=e.target.p.value;
  if(!n||!p){$('#e').textContent='Kullanıcı adı ve şifre yazın.';return}
  if(Date.now()<blockUntil){$('#e').textContent='Çok fazla hatalı deneme. '+Math.ceil((blockUntil-Date.now())/1000)+' saniye bekleyin.';return}
  $('#lb').disabled=true;$('#e').textContent='';
  try{
   if(!DB){$('#lb').textContent='Bağlanılıyor...';await connect(n,p);return}
   await enter(n,p)}
  catch(x){const b=$('#lb');if(b){b.disabled=false;b.textContent='Giriş yap'}const er=$('#e');if(er)er.textContent=x.message}
  const b=$('#lb');if(b)b.disabled=false};
 $('#chg').onclick=e=>{e.preventDefault();acct='';LS.del('acct');LS.del('fileId');fileId='';forceSel=true;token='';DB=null;login('Giriş yaptığınızda Google hesap seçimi açılacak.')};
 if(TEST)$('#tf').onchange=async e=>{window.__testData=JSON.parse(await e.target.files[0].text());DB=window.__testData;toast('Veri yüklendi')}}
async function connect(n,p){
 if(!(TEST&&window.__testData)){
  await getToken();
  if(!acct||forceSel){try{const a=await drive('about',{fields:'user(emailAddress)'});acct=a.user.emailAddress;LS.set('acct',acct)}catch(e){}forceSel=false}
  if(!fileId){
   const fs=await findFiles();
   if(!fs.length)throw Error('Drive hesabınızda veri.json dosyası bulunamadı. Programın veri klasörünün bu Google hesabındaki Drive\'da olduğundan emin olun.');
   if(fs.length>1){main(`<div class="box"><h2>Veri dosyasını seçin</h2>${fs.map(f=>`<div class="row" data-f="${esc(f.id)}"><div class="t"><b>${esc(f.folder)}</b><small>Son değişiklik: ${esc(day(f.modifiedTime))} ${esc(String(f.modifiedTime).slice(11,16))}</small></div></div>`).join('')}</div>`);
    document.querySelectorAll('[data-f]').forEach(r=>r.onclick=async()=>{pick(r.dataset.f);try{await loadData();await enter(n,p)}catch(x){login(x.message)}});return}
   pick(fs[0].id)}}
 await loadData();await enter(n,p)}
async function enter(n,p){
 const u=(DB.users||[]).find(x=>x.name.toLowerCase()===n.toLowerCase());
 let ok=false;if(u&&!u.disabled)ok=await checkPw(p,u);
 if(!ok){if(++fails>=5){blockUntil=Date.now()+30000;fails=0}login((u&&u.disabled)?'Bu kullanıcı kapatılmış.':'Kullanıcı adı veya şifre hatalı.');return}
 fails=0;user=u;lastAct=Date.now();home()}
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
const LV=['Ürün','Renk','Parti','Top'];
function home(){
 setBar(true);$('#refresh').onclick=refresh;
 $('#out').onclick=()=>{lock('Çıkış yapıldı.');try{window.close()}catch(e){}};
 const s=DB.settings||{};if(s.logo)$('#logo').src=s.logo;
 build()}
async function refresh(){
 if(!DB)return;
 if(TEST&&window.__testData){toast('Test verisi');return}
 try{toast('Yenileniyor...');await loadData();toast('Güncellendi');update()}catch(x){toast(x.message)}}
function pendingProds(){
 const got={};for(const d of DB.docs||[])if(!d.cancelled&&d.type==='alim'&&d.prod)for(const i of d.prodLines||[])(got[d.prod]||(got[d.prod]=new Set())).add(i);
 return{got,list:(DB.prods||[]).filter(p=>p.sent)}}
function build(){
 const t=state.tab;
 const tabs=`<div class="tabs"><button data-t="stok" class="${t==='stok'?'on':''}">Stok</button><button data-t="uretim" class="${t==='uretim'?'on':''}">Üretimde</button></div>`;
 if(t==='stok'){
  main(`<div id="top">${tabs}<div class="bar"><input id="q" type="search" inputmode="search" enterkeyhint="search" autocomplete="off" placeholder="Ara: kod, ad, renk, parti, barkod" value="${esc(state.q)}"><button class="s" id="cam1" title="Barkod oku">📷</button></div>
   <p class="mut" style="margin:0 0 6px"><label><input type="checkbox" id="zero" style="width:auto;margin:0 6px 0 0" ${state.zero?'checked':''}>Stoğu olmayanları da göster</label></p>
   <div id="sum" class="mut" style="margin-bottom:6px"></div><div class="lv" id="lv"></div><div class="chips" id="chips"></div></div>
   <div id="list"><div id="ptr">↓ Yenilemek için çekin</div><div id="rows"></div></div>`,true);
  const q=$('#q');q.oninput=()=>{state.q=q.value;clearTimeout(window.__t);window.__t=setTimeout(update,200)};
  $('#cam1').onclick=()=>scan(code=>onScan(code));
  $('#zero').onchange=e=>{state.zero=e.target.checked;update()};
  pull($('#list'));update()}
 else{main(`${tabs}<div id="list2">${uretimHtml()}</div>`);}
 document.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{state.tab=b.dataset.t;build()})}
function pull(el){
 let y0=null,dy=0;const p=$('#ptr');
 el.addEventListener('touchstart',e=>{y0=el.scrollTop<=0?e.touches[0].clientY:null;dy=0},{passive:true});
 el.addEventListener('touchmove',e=>{if(y0==null)return;dy=e.touches[0].clientY-y0;if(dy>0&&el.scrollTop<=0){p.style.height=Math.min(dy/2,50)+'px';p.textContent=dy>90?'Bırakın, yenilensin':'↓ Yenilemek için çekin'}else if(dy<=0){p.style.height='0'}},{passive:true});
 el.addEventListener('touchend',()=>{p.style.height='0';if(y0!=null&&dy>90)refresh();y0=null;dy=0})}
const keyOf=(r,l)=>l===0?r.code+'\u0001'+r.name:l===1?r.code+'\u0001'+r.name+'\u0001'+r.color+'\u0001'+r.group:r.code+'\u0001'+r.name+'\u0001'+r.color+'\u0001'+r.group+'\u0001'+r.lot;
function matches(){
 const c=calc(),words=fold(state.q).split(/\s+/).filter(Boolean),out=[];
 for(const g of c.groups)for(const r of g.rolls){
  const s=c.stock[r.id]||0;if(!state.zero&&s<=0)continue;
  if(words.length){if(!r._h)r._h=fold([r.code,r.name,r.color,r.group,r.lot,r.quality,effBc(r),r.id].join(' '));if(!words.every(w=>r._h.includes(w)))continue}
  out.push({r,s,res:Math.min(c.res[r.id]||0,Math.max(s,0)),k:[keyOf(r,0),keyOf(r,1),keyOf(r,2)]})}
 return out}
function upstream(items,lv){return items.filter(x=>{for(let i=0;i<lv&&i<3;i++)if(state.sel[i]&&x.k[i]!==state.sel[i])return false;return true})}
function update(){
 if(!DB||state.tab!=='stok'||!$('#rows'))return;
 const all=matches(),lv=state.lv;
 // özet (seçimlerin tümü uygulanmış)
 const fin=upstream(all,3).filter(x=>true);
 const cnt=l=>new Set(upstream(all,l).map(x=>l<3?x.k[l]:x.r.id)).size;
 const lots=new Set(fin.map(x=>x.k[2])),tm=fin.reduce((t,x)=>t+x.s,0),tr=fin.filter(x=>x.s>0).length;
 $('#sum').innerHTML=`<b>${lots.size} parti</b> · ${tr} top · <b>${M(tm)} m</b>${DB.savedAt?' <span style="float:right">Veri: '+esc(String(DB.savedAt).slice(0,16))+'</span>':''}`;
 $('#lv').innerHTML=LV.map((n,i)=>`<button data-l="${i}" class="${i===lv?'on':''}">${n}<small>${cnt(i)}</small></button>`).join('');
 document.querySelectorAll('[data-l]').forEach(b=>b.onclick=()=>{state.lv=+b.dataset.l;update();$('#list').scrollTop=0});
 const names=i=>{const x=all.find(z=>z.k[i]===state.sel[i]);if(!x)return state.sel[i].split('\u0001').slice(i===0?0:i+1).join(' ');const r=x.r;return i===0?r.code+' '+r.name:i===1?'Renk '+r.color+(r.group?' '+r.group:''):'Parti '+r.lot};
 $('#chips').innerHTML=state.sel.map((s,i)=>s?`<span data-c="${i}">${esc(names(i))} ✕</span>`:'').join('');
 document.querySelectorAll('[data-c]').forEach(c=>c.onclick=()=>{const i=+c.dataset.c;for(let j=i;j<3;j++)state.sel[j]=null;if(state.lv>i)state.lv=i;update()});
 // satırlar
 const base=upstream(all,lv);
 let html='';
 if(lv<3){
  const gs=new Map();
  for(const x of base){const k=x.k[lv];let g=gs.get(k);if(!g){g={x,m:0,res:0,renk:new Set(),lot:new Set(),top:0};gs.set(k,g)}g.m+=x.s;g.res+=x.res;g.renk.add(x.k[1]);g.lot.add(x.k[2]);if(x.s>0)g.top++}
  const arr=[...gs.entries()].sort((a,b)=>String(a[0]).localeCompare(String(b[0]),'tr',{numeric:true}));
  window.__rows=arr;
  html=arr.map(([k,g],i)=>{const r=g.x.r;
   const t=lv===0?esc(r.code)+' '+esc(r.name):lv===1?'Renk '+esc(r.color||'-')+' '+esc(r.group):'Parti '+esc(r.lot||'-');
   const sm=lv===0?`${g.renk.size} renk · ${g.lot.size} parti · ${g.top} top`:lv===1?`${esc(r.code)} ${esc(r.name)} · ${g.lot.size} parti · ${g.top} top`:`${esc(r.code)} ${esc(r.name)} · Renk ${esc(r.color||'-')} ${esc(r.group)} · ${g.top} top`;
   return`<div class="row ${g.res?'res':''} ${g.m<=0?'zero':''} ${state.sel[lv]===k?'sel':''}" data-g="${i}"><div class="t"><b>${t}</b><small>${sm}</small></div><div class="m">${M(g.m)} m<small>${g.res?'ayrılan '+M(g.res)+' m':''}</small></div></div>`}).join('')}
 else{
  const arr=base.sort((a,b)=>a.k[2].localeCompare(b.k[2],'tr',{numeric:true})||a.r.id-b.r.id).slice(0,300);
  window.__rows=arr;
  html=arr.map((x,i)=>`<div class="row ${x.res?'res':''} ${x.s<=0?'zero':''}" data-g="${i}"><div class="t"><b>Top ${x.r.id} · ${esc(effBc(x.r))}</b><small>${esc(x.r.code)} ${esc(x.r.name)} · Renk ${esc(x.r.color||'-')} · Parti ${esc(x.r.lot||'-')}${x.r.quality?' · '+esc(x.r.quality):''}</small></div><div class="m">${M(x.s)} m<small>${x.res?'ayrılan '+M(x.res)+' m':''}</small></div></div>`).join('');
  if(base.length>300)html+='<p class="mut">İlk 300 top gösteriliyor, aramayı daraltın.</p>'}
 $('#rows').innerHTML=html||'<p class="mut">Sonuç yok.</p>';
 document.querySelectorAll('[data-g]').forEach(el=>el.onclick=()=>{
  const i=+el.dataset.g;
  if(lv<3){const x=window.__rows[i][1].x;for(let j=0;j<=lv;j++)state.sel[j]=x.k[j];state.lv=lv+1;update();$('#list').scrollTop=0}
  else{const x=window.__rows[i],g=makeG(x.r);detail(g,x.r)}})}
function makeG(r){const c=calc();const rs=DB.rolls.filter(z=>keyOf(z,2)===keyOf(r,2));return{code:r.code,name:r.name,color:r.color,group:r.group,lot:r.lot,rolls:rs,m:rs.reduce((t,z)=>t+(c.stock[z.id]||0),0),res:rs.reduce((t,z)=>t+Math.min(c.res[z.id]||0,Math.max(c.stock[z.id]||0,0)),0)}}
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



/* ---- kapanış / kilit ---- */
let hiddenAt=0;
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){hiddenAt=Date.now()}
 else if(DB&&hiddenAt&&Date.now()-hiddenAt>15000&&!stream){hiddenAt=0;lock('Uygulamadan çıkıldığı için oturum kapatıldı.')}
 else hiddenAt=0});
window.addEventListener('pagehide',()=>{if(!stream){DB=null;user=null}});
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
login();
